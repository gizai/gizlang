// Compiled calls of simple functions with fewer arguments than parameters (undefined) or more (dropped): inlined,
// entered through the frame, polymorphic, and with an exit inside the callee.
function two(a, b) { return [a, b === undefined ? "u" : b]; }
function three(a, b, c) { return (a | 0) + (b === undefined ? 100 : b) + (c === undefined ? 1000 : c); }
function big(a, b) { let s = 0; for (let i = 0; i < 3; i++) s += (a | 0) + (b | 0); return s; }
function exits(a, b) { return b === undefined ? "none" : typeof b === "number" ? b + 1 : b + "!"; }
const obj = { m(a, b) { return this.k + (a | 0) + (b === undefined ? "-" : b); }, k: "k" };
let out = [];
for (let r = 0; r < 3000; r++) {
  const v = [two(r), two(r, 1, 2, 3), three(), three(1), three(1, 2), three(1, 2, 3, 4), big(r % 3), big(1, 2, 3),
    obj.m(), obj.m(1), obj.m(1, 2, 3), [1, 2].map((x) => three(x)).join()];
  if (r === 2999) out.push(JSON.stringify(v));
}
for (let r = 0; r < 3000; r++) { const v = [exits(1), exits(1, 2), exits(1, r < 2990 ? 3 : "s", 9)]; if (r >= 2988) out.push(v.join()); }
const fs = [two, (a, b) => [b, a], function (a) { return [a, arguments.length]; }];
for (let r = 0; r < 3000; r++) { const f = fs[r % 3]; const v = f(r); if (r >= 2997) out.push(JSON.stringify(v)); }
console.log(out.join("\n"));
// Defaults and patterns in the parameters keep a function simple in JavaScript.
function def(a, b = a * 2, { c } = { c: "c" }) { return [a, b, c].join(); }
let ds = [];
for (let r = 0; r < 3000; r++) { const v = [def(1), def(1, 5), def(1, undefined, { c: r }), def()]; if (r === 2999) ds = v; }
console.log(ds.join(" "));
