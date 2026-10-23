// Compiled appends store in place while the storage has room and grow it through the runtime when full.
function evens(n) { const out = []; let k = 0; for (let i = 0; i < n; i++) { if (i % 2 === 0) out[k++] = i; } return out; }
let s = 0;
for (let r = 0; r < 300; r++) { const a = evens(1000 + r); s += a.length + a[a.length - 1]; }
console.log(s);
const lit = []; for (let i = 0; i < 20000; i++) { const p = [i, i + 1, i + 2]; lit.push(p[2]); }
console.log(lit.length, lit[19999]);
// A non-extensible array takes no new element: the compiled store exits, and strict code throws.
const fixed = Object.preventExtensions([1, 2]);
function put(a, v) { "use strict"; a[a.length] = v; return a.length; }
for (let i = 0; i < 5000; i++) { put([], i); }
try { put(fixed, 3); } catch (e) { console.log(e.constructor.name); }
console.log(fixed.length);
