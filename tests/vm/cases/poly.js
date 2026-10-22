// Polymorphic sites: a base class's method on instances of several subclasses, overridden methods, properties at one
// place and at different places, a write that adds a property, and sites that see more than four classes.
class Base {
  constructor(v) { this.v = v; this.n = 0; }
  bump(k) { this.n = this.n + k; return this.n; }
  kind() { return 0; }
}
class A extends Base { kind() { return 1; } }
class B extends Base {
  constructor(v) { super(v); this.extra = v * 2; }
  kind() { return 2 + this.extra; }
}
class C extends Base {}
class D extends A { kind() { return this.v % 3; } }
class E extends Base { kind() { return 5; } }

function run(objs, rounds) {
  let total = 0;
  for (let r = 0; r < rounds; r++) {
    for (const o of objs) { total = total + o.bump(1) + o.kind() + o.v; }
  }
  return total;
}

const objs = [new A(1), new B(2), new C(3), new D(4)];
console.log(run(objs, 3000));
console.log(run([...objs, new E(5), new Base(6)], 3000));
console.log(objs.map((o) => o.n));

function fill(o, k) { o.x = k; o.y = k + 1; return o.x + o.y; }
let s = 0;
for (let i = 0; i < 6000; i++) { s += fill(i % 3 ? {} : objs[i % 4], i); }
console.log(s);
console.log(run(objs, 100));
const shapes = [{ a: 1 }, { b: 2, a: 3 }, { c: 4, b: 5, a: 6 }, { d: 7, a: 8 }, { e: 9, a: 10 }];
let t = 0;
for (let i = 0; i < 5000; i++) { t += shapes[i % (i < 2500 ? 2 : 5)].a; }
console.log(t);
