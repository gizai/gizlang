// new from compiled code for every kind of callee: base and derived classes, functions that return objects, natives,
// bound functions, new.target, and a callee that changes at one site.
class Base { constructor(v) { this.v = v; } }
class Derived extends Base { constructor(v) { super(v * 2); this.d = new.target === Derived; } }
function Plain(v) { this.p = v; }
function Returns(v) { return { r: v }; }
function Target() { this.t = new.target === Target; }
const Bound = Plain.bind(null, 7);
const ctors = [Base, Derived, Plain, Returns, Target, Bound, Set, Error, Array];
function make(C, v) { return C === Set ? new C([v]) : new C(v); }
function count(C) { let n = 0; for (let i = 0; i < 2000; i++) { const o = new C(i); if (o) n++; } return n; }
let out = [];
for (let r = 0; r < 300; r++) for (const C of ctors) { const o = make(C, r); if (r === 299) out.push(JSON.stringify(o) ?? String(o)); }
console.log(out.join(" "), count(Base), count(Derived));
try { make(() => 1, 0); } catch (e) { console.log(e.constructor.name); }
