// Compiled code: constant divisors, -0, the int48 edge, invariant loads and guards moved out of loops, exits.
function mods(n) {
    let s = 0;
    for (let i = -n; i < n; i++) { s += (i * 7919) % 1000003 + (i % 3) + (i % -7) + ((i * 31) % 65536) + (i % 1); }
    return s;
}
console.log(mods(1000), mods(5000));
function negzero(k) { return [0 * k, k * 0, -1 * 0, 0 * 5, (-k) % 1, k * -0]; }
console.log(negzero(3).map(v => Object.is(v, -0)), negzero(-3).map(v => Object.is(v, -0)));
function edge(x) { let r = []; for (let i = 0; i < 4; i++) { r.push(x + i, x * 2, -x - i); } return r; }
console.log(edge(140737488355326), edge(-140737488355327));
const o = { a: 1, b: 2, c: 3 };
function sum(n) { let s = 0; for (let i = 0; i < n; i++) { s += o.a + o.b * i + o.c; } return s; }
console.log(sum(3000));
o.b = 2.5;
console.log(sum(3000));
o.d = 4;
console.log(sum(3000));
class P { constructor(x) { this.x = x; } get() { return this.x; } }
function total(ps) { let s = 0; for (const p of ps) { s += p.get(); } return s; }
const ps = [];
for (let i = 0; i < 2000; i++) { ps.push(new P(i)); }
console.log(total(ps));
ps.push({ get() { return "!"; } });
console.log(total(ps));
function floats(n) { let x = 0.5; for (let i = 0; i < n; i++) { x = x * 1.0001 + i / 3; } return x; }
console.log(floats(3000));
function mixed(n) { let s = 0; for (let i = 0; i < n; i++) { s += i < n - 10 ? i : 0.5; } return s; }
console.log(mixed(3000));
// new: the constructor runs inlined, and an object that does not escape stays in registers; an exit makes it.
class Point { constructor(x, y) { this.x = x; this.y = y; } }
function points(n) {
    let s = 0;
    let last = null;
    for (let i = 0; i < n; i++) {
        const p = new Point(i, i < n - 5 ? i + 1 : 0.5);
        s = (s + p.x * 3 + p.y) % 1000003;
        if (i === n - 1) { last = p; }
    }
    return [s, last.x, last.y, last instanceof Point, Object.keys(last)];
}
console.log(points(3000));
function Old(a) { this.a = a; if (a > 2990) { this.b = -a; } }
function olds(n) { const keep = []; let s = 0; for (let i = 0; i < n; i++) { const q = new Old(i); s += q.a; if (q.b) { keep.push(q); } } return [s, keep.length, keep[0].b]; }
console.log(olds(3000));
Old.prototype = { hi() { return "hi " + this.a; } };
console.log(new Old(1).hi(), olds(3000)[0]);
class Empty {}
function empties(n) { let k = 0; for (let i = 0; i < n; i++) { const e = new Empty(); if (e instanceof Empty) { k++; } } return k; }
console.log(empties(3000));
function points2(n) {
    let s = 0;
    for (let i = 0; i < n; i++) {
        const p = new Point(i, i + 1);
        const t = i < n - 5 ? p.x : 0.5;
        s = (s + t * 3 + p.y) % 1000003;
    }
    return s;
}
console.log(points2(3000));
class Big { constructor(x) { this.x = x; this.y = x * x; } }
function bigs(n) { let s = 0; for (let i = 0; i < n; i++) { const b = new Big(i < n - 3 ? i : 2 ** 40 + i); s = (s + b.y % 7 + b.x % 5) % 1000003; } return s; }
console.log(bigs(3000));
// An int guard takes a double that holds an int; -0, fractions, NaN and values past int48 exit.
function rem(xs) { const out = []; for (let i = 0; i < xs.length; i++) { out.push(xs[i] % 7); } return out.slice(-7); }
const ints = [];
for (let i = 0; i < 3000; i++) { ints.push(i); }
console.log(rem(ints.concat([49 / 7 * 9, -0, 2.5, 2 ** 50, NaN, 14 / 2, -(2 ** 47)])));
// A key that objects of several maps lack reads undefined, until their prototype gains it.
class Opt {}
function opt(keys) { const o = new Opt(); for (const k of keys) { o[k] = 2; } return o; }
const opts = [opt(["a"]), opt(["b"]), opt(["c", "d"]), opt(["dot", "e"])];
function dots(n) { let s = 0; for (let i = 0; i < n; i++) { const d = opts[i % 4].dot; s += d === undefined ? 0 : d; } return s; }
console.log(dots(3000));
Opt.prototype.dot = 1;
console.log(dots(3000));
delete Opt.prototype.dot;
console.log(dots(3000));
