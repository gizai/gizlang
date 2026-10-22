function counter() { let c = 0; return { inc: (d = 1) => (c += d), get: () => c }; }
function compose(...fs) { return x => fs.reduceRight((v, f) => f(v), x); }
let total = 0;
const f = compose(x => x + 1, x => x * 2, x => x - 3);
for (let r = 0; r < 3000000; r++) { total += f(r) & 1023; }
const cs = []; for (let i = 0; i < 100000; i++) { const c = counter(); c.inc(i); c.inc(); cs.push(c); }
for (const c of cs) total += c.get();
const { a, b, ...rest } = { a: 1, b: 2, c: 3, d: 4 }; total += a + b + Object.keys(rest).length;
console.log(total);
