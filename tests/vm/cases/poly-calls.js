// A hot call site whose callees vary: compiled code branches on up to four kinds of function and still calls a fifth
// one, a native, a bound function and one that throws.
const fs = [x => x + 1, x => x * 2, x => x - 3, function (x) { return x ^ 5; }];
function apply(f, v) { return f(v); }
let total = 0;
for (let i = 0; i < 20000; i++) total += apply(fs[i & 3], i) & 1023;
console.log(total);
console.log(apply(x => x * 100, 7), apply(Math.abs, -9), apply(String, 12), apply(fs[1].bind(null), 21));
const compose = (...gs) => x => gs.reduceRight((v, g) => g(v), x);
const h = compose(x => x + 1, x => x * 2, x => x - 3);
let t = 0;
for (let r = 0; r < 30000; r++) t += h(r) & 1023;
console.log(t);
try {
  apply(() => { throw new Error("boom"); }, 1);
} catch (e) {
  console.log("caught", e.message);
}
