// Property caches under change: a prototype set on a plain object (Express does it per request), a prototype changed
// under its objects, an accessor defined on an object and on a prototype, megamorphic reads and writes, and computed keys.
// Each loop runs past the JIT's thresholds, so the interpreter, compiled code and the global cache all take part.
const A = { x: 'a', who() { return 'A' + this.n; } };
const B = { x: 'b', who() { return 'B' + this.n; } };
function read(o) { return o.x + o.who(); }
let out = [];
for (let i = 0; i < 3000; i++) {
  const o = { n: i % 3 };
  Object.setPrototypeOf(o, i % 2 ? A : B);
  const r = read(o);
  if (i < 4 || i === 2999) { out.push(r); }
}
console.log(out.join(' '));
// A prototype changed under its children: every read sees the new chain.
const P = Object.create(A);
const kids = [];
for (let i = 0; i < 8; i++) { const k = Object.create(P); k.n = i; kids.push(k); }
let s = '';
for (let r = 0; r < 2000; r++) {
  if (r === 1000) { Object.setPrototypeOf(P, B); }
  const k = kids[r & 7];
  if (r % 999 === 0 || r === 1000) { s += read(k) + ' '; }
}
console.log(s.trim());
// Accessors: on a plain object after reads of its data slot, and on a prototype after reads through it.
const C = { v: 1 };
const objs = [];
for (let i = 0; i < 6; i++) { const o = Object.create(C); objs.push(o); }
let total = 0;
for (let r = 0; r < 3000; r++) {
  if (r === 1500) { Object.defineProperty(C, 'v', { get() { return 10; }, configurable: true }); }
  total += objs[r % 6].v;
}
const own = { w: 1 };
let sum = 0;
for (let r = 0; r < 3000; r++) {
  if (r === 1500) { Object.defineProperty(own, 'w', { get() { return 5; } }); }
  sum += own.w;
}
console.log(total, sum);
// Megamorphic sites: twelve shapes read and written at one place, and computed keys.
const shapes = [];
for (let i = 0; i < 12; i++) { const o = {}; o['k' + i] = i; o.x = i; shapes.push(o); }
function getx(o) { return o.x; }
function setx(o, v) { o.x = v; }
let m = 0;
for (let r = 0; r < 6000; r++) { const o = shapes[r % 12]; setx(o, getx(o) + 1); m += o.x; }
const keys = ['k0', 'x', 'k3', 'missing'];
let c = 0;
for (let r = 0; r < 4000; r++) { const v = shapes[3][keys[r & 3]]; c += v === undefined ? 100 : v; }
console.log(m, c);
// Closures, object literals, typeof, template strings and throw in compiled and inlined code.
function make(a) {
  const add = (b) => a + b;
  const o = { a, add, get twice() { return a * 2; }, ['k' + (a & 1)]: typeof add };
  return `${o.add(1)}:${o.twice}:${o.k0 ?? o.k1}:${~a}`;
}
function guarded(i) { if (i === 2999) { throw new RangeError('at ' + i); } return i; }
let made = '';
let caught = '';
for (let i = 0; i < 3000; i++) {
  const r = make(i);
  if (i < 2 || i === 2999) { made += r + ' '; }
  try { guarded(i); } catch (e) { caught = e.name + ' ' + e.message; }
}
console.log(made.trim(), '|', caught);
