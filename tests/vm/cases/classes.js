// Classes, prototypes, getters and setters, static members, super, instanceof and method calls.
class Animal {
    static count = 0;
    #secret = 1;
    constructor(name) { this.name = name; Animal.count++; }
    speak() { return `${this.name} makes a sound`; }
    get upper() { return this.name.toUpperCase(); }
    set upper(v) { this.name = v.toLowerCase(); }
    static create(n) { return new this(n); }
    toString() { return `Animal(${this.name})`; }
}
class Dog extends Animal {
    constructor(name, breed) { super(name); this.breed = breed; }
    speak() { return super.speak() + " (woof)"; }
}
const d = new Dog("Rex", "lab");
console.log(d.speak(), d.upper, d instanceof Dog, d instanceof Animal, Animal.count, d);
d.upper = "MAX";
console.log(d.name, `${d}`, String(d), Dog.create("Pup") instanceof Dog, Animal.count, Object.getPrototypeOf(d) === Dog.prototype);
console.log(typeof Dog, Dog.name, d.constructor.name, Dog);
function Point(x, y) { this.x = x; this.y = y; }
Point.prototype.norm = function () { return Math.sqrt(this.x * this.x + this.y * this.y); };
const p = new Point(3, 4);
console.log(p.norm(), p, p.hasOwnProperty("x"), p.hasOwnProperty("norm"), "norm" in p);
const proto = { greet() { return "hi " + this.who; } };
const child = Object.create(proto);
child.who = "child";
console.log(child.greet(), Object.getPrototypeOf(child) === proto);
const counter = { n: 0, inc() { this.n++; return this; } };
console.log(counter.inc().inc().n);
const bound = counter.inc.bind({ n: 10 });
console.log(bound().n, Math.max.apply(null, [1, 9, 3]), Array.prototype.slice.call([1, 2, 3], 1));
class Shape { area() { return 0; } describe() { return `${this.constructor.name} with area ${this.area()}`; } }
class Square extends Shape { constructor(s) { super(); this.s = s; } area() { return this.s * this.s; } }
class Circle extends Shape { constructor(r) { super(); this.r = r; } area() { return Math.round(Math.PI * this.r * this.r); } }
for (const s of [new Square(3), new Circle(2), new Shape()]) { console.log(s.describe()); }
class Temp { static #k = 3; static get k() { return Temp.#k; } }
console.log(Temp.k);
const obj = { get v() { return 42; }, set v(x) { this._v = x; } };
obj.v = 5;
console.log(obj.v, obj._v, obj);
class E2 extends Error { constructor(m) { super(m); this.name = "E2"; } }
try { throw new E2("custom"); } catch (e) { console.log(e.name, e.message, e instanceof E2, e instanceof Error, String(e)); }
console.log("done");

// Static blocks run in order with static fields, with this the class; `#x in o` tests for a private name.
class Registry {
    static items = [];
    static first = Registry.items.push("field");
    static { Registry.items.push(`block ${this.name}`); var local = 1; Registry.local = local; }
    static second = Registry.items.push("after");
    static { this.count = this.items.length; }
    #secret = 1;
    static has(o) { return #secret in o; }
}
console.log(Registry.items.join(), Registry.count, Registry.local, Registry.has(new Registry()), Registry.has({}));
