// A hole of an array spreads as undefined (postgres.js makes its pool with [...Array(max)].map(...)), and
// performance.now() counts from the program's start.
console.log([...Array(3)].map(() => 1).join(), [...[1, , 3]].map((x) => typeof x).join());
console.log([...'ab', ...Array(1)].map((x) => typeof x).join(), Array.from(Array(2), (x, i) => i).join());
function f(...r) { return r.map((x) => typeof x).join(); }
console.log(f(...Array(2)), f(...[1, , 3]));
const t = performance.now();
console.log(typeof t, t >= 0 && t < 60000, performance.timeOrigin > 1.6e12);
