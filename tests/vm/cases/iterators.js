// Iterator helpers: the lazy methods (map, filter, take, drop, flatMap), the eager ones, Iterator.from, closing and
// the argument checks.
"use strict";
function* naturals() { let i = 0; try { while (true) { yield i++; } } finally { console.log("closed"); } }
console.log(naturals().map((x) => x * 2).filter((x) => x % 3 === 0).take(4).toArray());
console.log([1, 2, 3].values().map((x, i) => x * 10 + i).toArray(), new Set([5, 6]).values().map((x) => x + 1).toArray());
console.log(naturals().drop(3).take(2).toArray(), [1, 2, 3].values().drop(5).toArray(), [1, 2].values().take(0).toArray());
console.log([1, 2].values().flatMap((x) => [x, x * 10]).toArray(), [1, 2].values().flatMap((x) => new Set([x]).values()).toArray());
console.log([3, 4, 5].values().reduce((a, b) => a + b), [3, 4, 5].values().reduce((a, b) => a + b, 100), [].values().reduce((a, b) => a, 7));
console.log(naturals().some((x) => x > 2), naturals().every((x) => x < 3), naturals().find((x) => x === 4), [1].values().find((x) => x > 5));
const seen = [];
[10, 20].values().forEach((x, i) => seen.push(`${i}:${x}`));
console.log(seen.join(" "));
const it = naturals().map((x) => x);
console.log(it.next(), it.next(), it.return(), it.next(), it.return());
console.log(Object.prototype.toString.call(it), it[Symbol.iterator]() === it, typeof it.next);

const own = { i: 0, next() { return this.i < 3 ? { value: this.i++, done: false } : { value: undefined, done: true }; } };
const wrapped = Iterator.from(own);
console.log(wrapped.map((x) => x + 1).toArray(), Iterator.from([7, 8]).toArray(), Iterator.from("ab").toArray());
const arrIt = [1].values();
console.log(Iterator.from(arrIt) === arrIt, wrapped instanceof Iterator, arrIt instanceof Iterator);
class Counter extends Iterator { constructor() { super(); this.n = 0; } next() { return this.n < 3 ? { value: this.n++, done: false } : { done: true }; } }
console.log(new Counter().map((x) => x * x).toArray(), new Counter() instanceof Iterator);

for (const f of [() => [].values().take(-1), () => [].values().take(NaN), () => [].values().drop("x"), () => [].values().map(1),
    () => [].values().reduce((a, b) => a), () => Iterator(), () => new Iterator(), () => [1].values().flatMap(() => "ab").next(),
    () => Iterator.from(5), () => Iterator.prototype.map.call(1, (x) => x)]) {
    try { console.log(f()); } catch (e) { console.log(`${e.name}: ${e.message}`); }
}
const thrower = naturals().map(() => { throw new Error("in callback"); });
try { thrower.next(); } catch (e) { console.log(e.message); }
console.log(typeof Iterator, Iterator.name);
