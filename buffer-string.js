const { Readable } = require('stream');

// i want to generate big amont of data 100 000 bytes
// const data = Buffer.alloc(100_000, 'ჰ'.repeat(100_000), 'utf8');

// 1. Create the Georgian letter 'გ' (3 bytes: e1 83 92)
const letter = Buffer.from('გამარჯობა, გიორგი', 'utf8');

// 2. Simulate a "Bad Connection" (Split the bytes apart)
const chunk1 = letter.subarray(0, 5); // First 2 bytes <e1 83>
const chunk2 = letter.subarray(5);    // Last 1 byte  <92>

// make 1 byte chunks using one loop
const chunks = [];
for (let i = 0; i < letter.length; i++) {
  chunks.push(letter.subarray(i, i + 1));
}

const MAX_RESPONSE_SIZE = 10_000;

function createMockResponse() {
  const body = Readable.from(chunks);

  // BodyReadable extends Readable (from undici); BodyMixin adds helpers we
  // do not need for this simulation, so a plain Readable works.
  return {
    statusCode: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
    body,
  };
}

console.log('--- SIMULATION START ---');

// --- THE BROKEN WAY (What you had before) ---
// Converting to string TOO EARLY while streaming
async function brokenStreamRead() {
  const response = createMockResponse();

  let payload = '';
  let currentLength = 0;

  // NOTE: calling setEncoding before we read converts each chunk independently
  response.body.setEncoding('utf8');

  for await (const chunk of response.body) {
    currentLength += Buffer.byteLength(chunk);

    // mimic guard from the original snippet
    if (currentLength > MAX_RESPONSE_SIZE) {
      response.body.destroy();
      break;
    }

    // BAD: concatenating partial UTF-8 sequences
    payload += chunk;
  }

  console.log(`❌ Method 1 (String +=): ${payload}`);
}

// --- THE CORRECT WAY (The fix) ---
// Collect buffers, then convert ONCE after the stream finishes
async function fixedStreamRead() {
  const response = createMockResponse();

  const parts = [];
  let currentLength = 0;

  for await (const chunk of response.body) {
    currentLength += chunk.byteLength;

    if (currentLength > MAX_RESPONSE_SIZE) {
      response.body.destroy();
      break;
    }

    parts.push(chunk);
  }

  const combined = Buffer.concat(parts);
  const payload = combined.toString('utf8');
  console.log(`✅ Method 2 (Buffer[]): ${payload}`);
}

(async () => {
  await brokenStreamRead();
  await fixedStreamRead();
})();