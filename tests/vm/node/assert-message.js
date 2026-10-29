// assert.ok without a message quotes the line that called it (Node's getErrorSourcePositions), and an error's own
// keys stay what V8 shows.
const assert = require('assert');
try {
  assert.ok(1 === 2);
} catch (e) {
  console.log(JSON.stringify(e.message));
}
try {
  assert(false);
} catch (e) {
  console.log(JSON.stringify(e.message));
}
const plain = {};
Error.captureStackTrace(plain);
console.log(Object.keys(new Error('x')), Object.getOwnPropertyNames(plain));
