// A callback passed down through an inlined native loop inlines four frames deep; an exit there rebuilds each frame.
function compose(...fs) { return x => fs.reduceRight((v, f) => f(v), x); }
const f = compose(x => x + 1, x => x * 2, x => x - 3);
let total = 0;
for (let r = 0; r < 200000; r++) { total += f(r) & 1023; }
console.log(total);
// The innermost function then sees a string: its guard exits from the deepest frame.
console.log(f("7"), f(1.5));
const g = compose(a => a.reduce((s, y) => s + y, 0), a => a.map(y => y + 1), x => [x, x]);
let sum = 0;
for (let r = 0; r < 100000; r++) { sum += g(r); }
console.log(sum, JSON.stringify(g("a")));
