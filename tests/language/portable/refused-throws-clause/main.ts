// A TypeScript file writes Throws<T, E>: Node reads no throws clause.
function f(n: i64): i64 throws string { if (n < 0) { throw "negative"; } return n; }
console.log(f(1));
