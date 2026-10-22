// The object protocol: symbols, property attributes and descriptors, extensibility, Reflect, for-in over
// prototypes, bound arguments, and the attributes of classes and built-ins.
"use strict";
const s = Symbol("tag");
const t = Symbol.for("shared");
console.log(typeof s, String(s), s.toString(), s.description, Symbol().description);
console.log(Symbol.for("shared") === t, Symbol.keyFor(t), Symbol.keyFor(s), s === Symbol("tag"));
const o = { a: 1, [s]: 2 };
o[t] = 3;
console.log(o[s], o[t], Object.keys(o), Object.getOwnPropertySymbols(o).length, Reflect.ownKeys(o).length);
console.log(o, JSON.stringify(o));
try { `${s}`; } catch (e) { console.log(e instanceof TypeError, e.message); }
try { s + 1; } catch (e) { console.log(e instanceof TypeError, e.message); }

// Iteration through Symbol.iterator.
const range = { from: 1, to: 4, [Symbol.iterator]() {
    let i = this.from; const to = this.to;
    return { next: () => (i <= to ? { value: i++, done: false } : { value: undefined, done: true }) };
} };
console.log([...range], Array.from(range));
console.log(typeof [][Symbol.iterator], [][Symbol.iterator] === [].values);

// Descriptors.
const d = {};
Object.defineProperty(d, "x", { value: 7 });
Object.defineProperty(d, "y", { value: 8, enumerable: true, writable: true });
Object.defineProperty(d, "z", { get() { return this.y * 2; }, enumerable: true, configurable: true });
console.log(d.x, d.y, d.z, Object.keys(d), JSON.stringify(Object.getOwnPropertyDescriptor(d, "x")));
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(d, "y")));
const zd = Object.getOwnPropertyDescriptor(d, "z");
console.log(typeof zd.get, zd.set, zd.enumerable, zd.configurable);
try { d.x = 9; } catch (e) { console.log(e instanceof TypeError, e.message); }
try { delete d.x; } catch (e) { console.log(e instanceof TypeError, e.message); }
try { Object.defineProperty(d, "x", { value: 10 }); } catch (e) { console.log(e instanceof TypeError, e.message); }
console.log(d.x, Object.getOwnPropertyNames(d), d.propertyIsEnumerable("x"), d.propertyIsEnumerable("y"));
Object.defineProperties(d, { p: { value: 1, enumerable: true }, q: { value: 2 } });
console.log(Object.keys(d), Object.entries(Object.getOwnPropertyDescriptors({ k: 1 }).k).join(";"));

// Extensibility, seal and freeze.
const f = Object.freeze({ a: 1, b: { c: 2 } });
console.log(Object.isFrozen(f), Object.isSealed(f), Object.isExtensible(f));
try { f.a = 2; } catch (e) { console.log(e.message); }
try { f.n = 1; } catch (e) { console.log(e.message); }
f.b.c = 3;
console.log(f.a, f.n, f.b.c);
const sealed = Object.seal({ a: 1 });
sealed.a = 5;
try { delete sealed.a; } catch (e) { console.log(e.message); }
console.log(sealed.a, Object.isSealed(sealed), Object.isFrozen(sealed));
const np = Object.preventExtensions({ a: 1 });
try { np.b = 1; } catch (e) { console.log(e.message); }
delete np.a;
console.log(Object.keys(np), Object.isExtensible(np), Object.isFrozen(np));
const fa = Object.freeze([1, 2, 3]);
try { fa[0] = 9; } catch (e) { console.log(e instanceof TypeError); }
console.log(fa[0], Object.isFrozen(fa), Object.isFrozen([]), Object.isFrozen(Object.preventExtensions([])));
const inherited = Object.create(Object.freeze({ ro: 1 }));
try { inherited.ro = 2; } catch (e) { console.log(e.message); }
console.log(inherited.ro, Object.keys(inherited));

// Reflect.
class Point { constructor(x, y) { this.x = x; this.y = y; } sum() { return this.x + this.y; } }
const p = Reflect.construct(Point, [2, 3]);
console.log(p.sum(), Reflect.apply(Math.max, null, [1, 5, 2]), Reflect.has(p, "sum"), Reflect.get(p, "x"));
console.log(Reflect.set(p, "x", 10), p.x, Reflect.defineProperty(p, "k", { value: 1 }), Reflect.deleteProperty(p, "k"));
console.log(Reflect.getPrototypeOf(p) === Point.prototype, Reflect.ownKeys(p), Reflect.isExtensible(p));
console.log(Reflect.setPrototypeOf(p, null), Reflect.getPrototypeOf(p), Object.getPrototypeOf(Object.setPrototypeOf({}, Point.prototype)) === Point.prototype);

// Class members are not enumerable; static fields are.
class C { static s = 1; static m() {} get g() { return 1; } h() {} static get sg() { return 2; } }
console.log(Object.keys(C), Object.keys(C.prototype), Object.getOwnPropertyNames(C.prototype));
for (const k in new C()) { console.log("own", k); }
class Base { constructor() { this.b = 1; } }
const child = Object.create({ inheritedKey: 1, shadow: 2 });
child.own = 3;
Object.defineProperty(child, "shadow", { value: 4, enumerable: false });
const seen = [];
for (const k in child) { seen.push(k); }
console.log(seen.join(","));

// Computed accessors and methods with super.
const key = "dyn";
class K extends Base { get [key]() { return "got"; } set [key](v) { this.v = v; } [Symbol.toPrimitive](hint) { return hint; } }
const k = new K();
k.dyn = 5;
console.log(k.dyn, k.v, `${k}`, k + "", Object.keys(K.prototype));
const lit = { get [key]() { return 1; }, ["m" + 1]() { return 2; } };
console.log(lit.dyn, lit.m1(), Object.keys(lit));

// Bound functions with arguments.
function add(a, b, c) { return `${this.n}:${a + b + c}`; }
const bound = add.bind({ n: "x" }, 1, 2);
console.log(bound(3), bound.name, bound.length, add.bind(null).name);
const Pair = function (a, b) { this.a = a; this.b = b; };
const P1 = Pair.bind(null, 1);
const made = new P1(2);
console.log(made.a, made.b, made instanceof Pair);

// Built-ins are not enumerable.
console.log(Object.keys(Math).length, Object.keys(Array.prototype).length, Object.keys(globalThis).includes("Math"));
console.log(Object.getOwnPropertyDescriptor(Math, "PI").writable, Object.getOwnPropertyDescriptor(globalThis, "NaN").configurable);
console.log(Object.getOwnPropertyDescriptor([1, 2], "length").enumerable, Object.getOwnPropertyDescriptor("ab", 0).value);
console.log(Object.groupBy([1, 2, 3, 4], (x) => (x % 2 ? "odd" : "even")));
console.log({}.__proto__ === Object.prototype, Object.getOwnPropertyNames(function (a, b) {}).sort());
