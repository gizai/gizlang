// A store at an array's length appends, in compiled code too: a filter written as `out[k++] = v`. An array that takes
// no new element (preventExtensions, a read-only length, frozen) refuses it: strict code throws.
"use strict";
function keep(a) { const out = []; let k = 0; for (let i = 0; i < a.length; i++) if (a[i] % 3 !== 0) out[k++] = a[i]; return out; }
let r = [];
for (let n = 0; n < 300; n++) r = keep([1, 2, 3, 4, 5, 6, 7, n]);
console.log(r.join(), r.length);
function put(a, v) { try { a[a.length] = v; return a.length; } catch (e) { return e.constructor.name; } }
const fixed = Object.preventExtensions([1, 2]);
const short = [1, 2]; Object.defineProperty(short, "length", { writable: false });
const cold = Object.freeze([1]);
let seen = "";
for (let n = 0; n < 300; n++) seen = [put([n], 1), put(n < 299 ? [n] : fixed, 3), put(n < 299 ? [n] : short, 3), put(n < 299 ? [n] : cold, 3)].join();
console.log(seen, fixed.join(), short.join(), cold.join());
