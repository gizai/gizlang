// Spread calls, new and super(...) in hot code, also inside inlined functions: arrays, holes, strings, generators,
// a throwing iterator, and the default derived constructor (super(...args)).
function add3(a, b, c) { return a + b + c; }
function count(...xs) { return xs.length; }
class P { constructor(x, y) { this.x = x; this.y = y; } }
class Q extends P {}
class R extends P { constructor(...a) { super(...a, 9); this.n = a.length; } }
function* gen(n) { for (let i = 0; i < n; i++) yield i; }
function viaSpread(t) { return add3(...t); }
function mixed(i, t) { return add3(i, ...t.slice(1)); }
let sum = 0;
let made = 0;
for (let i = 0; i < 5000; i++) {
    const t = [i, i % 7, 3];
    sum += viaSpread(t) + mixed(i, t) + count(...t, ...gen(i % 4)) + Math.max(...t);
    const q = new Q(...t);
    const r = new R(i);
    made += q.x + q.y + r.x + r.y + r.n + (q instanceof P ? 1 : 0);
}
console.log(sum, made);
console.log(add3(..."abc"), count(...[1, , 3]), [...[1, , 3]].map(v => v === undefined).join(","));
function* bad() { yield 1; throw new Error("stop"); }
let caught = 0;
for (let i = 0; i < 3000; i++) {
    try { add3(...(i % 1000 === 0 ? bad() : [1, 2, 3])); } catch (e) { caught += e.message === "stop" ? 1 : 0; }
}
console.log(caught);
