// A name a parameter pattern binds, captured by a closure.
function a({ p }) { return function () { return p; }; }
function b(x, { q = 5, r: [s, t = 2] } = { r: [] }) { let c = 0; return () => [x, q, s, t, ++c]; }
function c([u, { v }]) { return () => u + v; }
console.log(a({ p: 3 })());
console.log(b(1)(), b(1, { q: 6, r: [7] })());
console.log(c([1, { v: 2 }])());
