// new of derived classes and their super(...) calls, compiled: chains of three, new.target, a parent that changes,
// fields, a constructor that returns another object, a missing super(), and a throw inside the base.
class Shape { constructor(n) { this.n = n; this.kind = new.target.name; } area() { return 0; } }
class Rect extends Shape { constructor(w, h) { super("rect"); this.w = w; this.h = h; } area() { return this.w * this.h; } }
class Square extends Rect { constructor(s) { super(s, s); } }
class Tagged extends Square { tag = "t"; constructor(s) { super(s); this.extra = this.tag + s; } }
class Other extends Shape { constructor() { super("other"); return { other: true }; } }
class Missing extends Shape { constructor(x) { if (x > 0) { super("m"); } } }
class Picky extends Shape { constructor(n) { if (n === 7) { throw new Error("no " + n); } super("p" + n); } }
let total = 0;
let kinds = new Set();
for (let i = 0; i < 3000; i++) {
    const s = i % 4 === 0 ? new Rect(i % 10, 2) : i % 4 === 1 ? new Square(i % 5) : i % 4 === 2 ? new Tagged(i % 3) : new Shape("s");
    total += s.area() + s.n.length;
    kinds.add(s.kind + ":" + Object.keys(s).join(","));
}
console.log(total, [...kinds].sort().join(" "));
console.log(JSON.stringify(new Other()), new Square(3) instanceof Rect, Object.getPrototypeOf(new Tagged(1)) === Tagged.prototype);
let errors = [];
for (let i = 0; i < 2000; i++) {
    try { new Missing(i % 500 === 0 ? 0 : 1); } catch (e) { errors.push(e.constructor.name); }
    try { new Picky(i % 1000 === 7 ? 7 : 1); } catch (e) { errors.push(e.message); }
}
console.log(errors.length, [...new Set(errors)].join(","));
// A class made again with another parent each round: the super call follows the parent it has.
let sum = 0;
for (let r = 0; r < 4; r++) {
    const Base = r % 2 === 0 ? class { constructor(v) { this.v = v; } } : class { constructor(v) { this.v = v * 10; } };
    class Child extends Base { constructor(v) { super(v + 1); this.r = r; } }
    for (let i = 0; i < 1500; i++) { const c = new Child(i); sum += c.v + c.r; }
}
console.log(sum);
