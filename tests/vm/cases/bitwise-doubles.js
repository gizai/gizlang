// A bitwise operation on a double takes its ToInt32: the truncation modulo 2^32. The loops run long enough for compiled
// code, with doubles in and past the range of an i64, an infinity and a NaN (which leave the compiled code).
function mix(n) {
  let seed = 12345, sum = 0;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    sum = (sum + seed % 1000) | 0;
  }
  return [seed, sum];
}
console.log(mix(300000).join(" "));
const values = [0.5, -0.5, 1.9, -1.9, 2147483647.9, 2147483648, -2147483649.5, 4294967296.5, 9007199254740993,
  -9007199254740993, 1e19, -1e19, 1e20, 123456789012345680000, Infinity, -Infinity, NaN, -0];
function ops(v) { return [v | 0, v & 0xff, v ^ 1, v << 3, v >> 1, v >>> 1, ~v].join(","); }
let out = [];
for (let round = 0; round < 3000; round++) {
  for (const v of values) { const r = ops(v); if (round === 2999) out.push(r); }
}
console.log(out.join("\n"));
function shifts(n) {
  let h = 0;
  for (let i = 0; i < n; i++) { h = ((h * 31.5 + i) >>> 0) ^ ((h / 3) << 2); }
  return h;
}
console.log(shifts(200000));
