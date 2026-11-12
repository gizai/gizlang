// A store of a key that a prototype holds: a data property is shadowed (and the store is cached), an accessor or a
// read-only property takes the store, and a prototype that changes later is seen.
function Base() {}
Base.prototype.status = 200;
function set(o, v) { o.status = v; return o; }
let out = [];
for (let i = 0; i < 40; i++) { const o = set(new Base(), i); if (i === 39) { out.push(o.status, Object.keys(o).join(), Base.prototype.status); } }
let seen = 0;
Object.defineProperty(Base.prototype, "status", { set(v) { seen = v; }, get() { return -1; }, configurable: true });
const a = set(new Base(), 7);
out.push(seen, a.status, Object.keys(a).length);
Object.defineProperty(Base.prototype, "status", { value: 5, writable: false, configurable: true });
const b = set(new Base(), 9);
out.push(b.status, Object.keys(b).length);
// Many out-of-line properties: the adds that find no room keep their order and values.
function fill(o) { o.a = 1; o.b = 2; o.c = 3; o.d = 4; o.e = 5; o.f = 6; o.g = 7; o.h = 8; o.i = 9; o.j = 10; o.k = 11; o.l = 12; return o; }
let sum = 0; let keys = "";
for (let i = 0; i < 40; i++) { const o = fill(Object.create(Base.prototype)); sum += o.l + o.e; keys = Object.keys(o).join(""); }
out.push(sum, keys);
console.log(out.join(" "));
