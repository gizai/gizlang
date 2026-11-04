// A TypeScript file writes Mut<T>.
type Box = { n: number; };
function bump(b: mut Box): void { b.n += 1; }
let box: Box = { n: 1 };
bump(box);
console.log(box.n);
