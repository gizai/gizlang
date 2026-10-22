// util.getSystemErrorName reads the uv binding's error table: it must live through collections.
const util = require('util');
const names = [];
for (let round = 0; round < 3; round++) {
  let junk = [];
  for (let i = 0; i < 200000; i++) junk.push({ i, s: 'x' + i });
  junk = null;
  if (globalThis.gc) globalThis.gc();
  names.push(util.getSystemErrorName(-104), util.getSystemErrorName(-2));
}
console.log(names.join(' '), util.getSystemErrorMap().get(-111)[0]);
