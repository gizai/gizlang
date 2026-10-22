// Generators: function*, yield, yield*, next, return and throw.
function* count(n) { for (let i = 0; i < n; i++) yield i; return "done"; }
console.log([...count(3)]);
const g = count(2);
console.log(g.next(), g.next(), g.next(), g.next());

function* echo() { let got = yield "start"; while (true) got = yield got * 2; }
const e = echo();
console.log(e.next(1).value, e.next(3).value, e.next(10).value);

function* inner() { yield 1; yield 2; return "r"; }
function* outer() { const r = yield* inner(); console.log("inner returned", r); yield* [3, 4]; }
console.log(Array.from(outer()));
for (const x of count(3)) console.log("x", x);

class Tree {
    constructor(v, kids) { this.v = v; this.kids = kids; }
    *walk() { yield this.v; for (const k of this.kids) yield* k.walk(); }
}
const t = new Tree(1, [new Tree(2, []), new Tree(3, [new Tree(4, [])])]);
console.log([...t.walk()]);
const o = { *items() { yield "a"; yield "b"; } };
console.log([...o.items()]);

function* guarded() {
    try { yield 1; yield 2; } catch (err) { console.log("caught", err.message); yield 99; } finally { console.log("cleanup"); }
}
const gg = guarded();
console.log(gg.next().value);
console.log(gg.throw(new Error("boom")).value);
console.log(gg.next());

const r = count(5);
r.next();
console.log(r.return(42), r.next());
console.log(r);
const fresh = count(5);
console.log(fresh.return(7), fresh.next());
try { count(1).throw(new Error("early")); } catch (err) { console.log("thrown", err.message); }

function* fib() { let [a, b] = [0, 1]; while (true) { yield a; [a, b] = [b, a + b]; } }
const out = [];
for (const v of fib()) { if (v > 50) break; out.push(v); }
console.log(out.join(" "));

let total = 0;
for (const v of count(100000)) total += v;
console.log(total);

function* withThis() { yield this.name; }
console.log(withThis.call({ name: "bound" }).next().value);
function* args() { yield arguments.length; yield arguments[1]; }
console.log([...args(4, 5, 6)]);
