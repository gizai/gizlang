// A polymorphic site that left its code once and then meets maps its record has not seen: reads, keyed reads and
// writes still give the right values, own or on a prototype.
class A { constructor(v) { this.v = v; } size() { return 1; } }
class B extends A { constructor(v) { super(v); this.w = 2; } size() { return 2; } }
class C extends A { size() { return 3; } }
class D extends B { size() { return 4; } }
const kinds = [(i) => new A(i), (i) => new B(i), (i) => new C(i), (i) => ({ v: i, size() { return 5; } }),
    (i) => new D(i), (i) => ({ w: 1, v: i, size() { return 6; } })];
let total = 0;
for (let r = 0; r < kinds.length; r++) {
    // Each round brings one more form: the sites meet maps they have not seen after their code was made.
    const objs = [];
    for (let i = 0; i < 3000; i++) { objs.push(kinds[i % (r + 1)](i)); }
    let sum = 0;
    for (const o of objs) { sum += o.v + o.size() + o["v"]; o.v = o.v + 1; }
    for (const o of objs) { sum += o.v; }
    total += sum;
    console.log(r, sum);
}
console.log(total);
