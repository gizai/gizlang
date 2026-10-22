// Exits in frames inlined into an entered loop (--exit-stress takes many) return to the interpreter that entered it:
// a value, a constructed object and an exception each reach the loop, and the native stack stays flat.
function opt(o) { return o.missing; }
class P { constructor(n) { this.n = n; } }
function mk(n) { return new P(n); }
function thr(n) { if (n % 7 === 3) throw new Error("t" + n); return n; }
let a = 0, c = 0, t = 0;
const o = {};
for (let i = 0; i < 200000; i++) { if (opt(o) === undefined) a++; c += mk(i).n & 1; try { t += thr(i); } catch (e) { t--; } }
console.log("deep", a, c, t, [1, 2].map(x => x * 2).join());
