// Keyed inline caches: o[k] with one atom or symbol key reads and writes like o.k, in the interpreter and in compiled
// code, and stays right when the key, the map, the prototypes or the object's kind change.
"use strict";
const kA = Symbol("a");
const kB = Symbol("b");
function get(o, k) { return o[k]; }
function set(o, k, v) { o[k] = v; }
class Base { get [kB]() { return "getter " + this.n; } }
class Item extends Base { constructor(n) { super(); this.n = n; this[kA] = n * 2; } }
let sum = 0;
for (let i = 0; i < 20000; i++) {
  const it = new Item(i);
  sum += get(it, kA);
  set(it, kA, i);
  sum += it[kA];
  set(it, "fresh", i); // adds a key: a transition
  sum += get(it, "fresh");
}
console.log("sum", sum, get(new Item(3), kB), get(new Item(4), "n"));
// A key added to a prototype later shadows nothing of the own keys and is seen through the chain.
const proto = { base: 1 };
const objs = [];
for (let i = 0; i < 100; i++) { const o = Object.create(proto); o.own = i; objs.push(o); }
let seen = 0;
for (let r = 0; r < 300; r++) for (const o of objs) seen += get(o, "base");
proto.base = 5;
Object.defineProperty(proto, "base", { get() { return 7; } });
console.log("proto", seen, get(objs[0], "base"), get(objs[1], "own"));
// Another key at the same site; other receiver kinds.
console.log("keys", get(objs[2], "own"), get(objs[2], "nothing"), get([1, 2, 3], "length"), get("abc", "length"));
const ta = new Uint8Array(4);
console.log("typed", get(ta, "1.5"), get(ta, "Infinity"), get(ta, "length"));
// A frozen object refuses the store (strict mode throws); a proxy sees each access.
const frozen = Object.freeze({ x: 1 });
try { set(frozen, "x", 2); } catch (e) { console.log("frozen", e.constructor.name, frozen.x); }
const p = new Proxy({}, { get: (t, k) => "proxy " + String(k), set: (t, k, v) => { t[k] = v; return true; } });
console.log(get(p, "x"), get(p, kA));
const d = { gone: 1 };
for (let i = 0; i < 5000; i++) get(d, "gone");
delete d.gone;
console.log("deleted", get(d, "gone"));
