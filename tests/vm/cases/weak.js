// WeakMap, WeakSet, WeakRef and FinalizationRegistry: their operations on live keys, key checks and constructors.
// (The collection itself is in weak.py: JavaScript has no gc() without a flag.)
"use strict";
const k1 = {};
const k2 = function () {};
const k3 = Symbol("s");
const m = new WeakMap([[k1, 1]]);
console.log(m.get(k1), m.has(k2), m.set(k2, 2) === m, m.get(k2), m.set(k3, 3).get(k3), m.delete(k1), m.has(k1), m.delete(k1));
console.log(m.get(1), m.has("x"), m.delete(null), Object.prototype.toString.call(m), m instanceof WeakMap);
try { m.set(1, 2); } catch (e) { console.log(e.name, e.message); }
try { WeakMap(); } catch (e) { console.log(e.name, e.message); }
try { WeakMap.prototype.get.call({}, k1); } catch (e) { console.log(e.name); }
// Many keys: the table grows, deletes and keeps the live entries.
const many = new WeakMap();
const keys = [];
for (let i = 0; i < 1000; i++) { const k = { i }; keys.push(k); many.set(k, i * 2); }
for (let i = 0; i < 1000; i += 2) { many.delete(keys[i]); }
let sum = 0;
for (let i = 0; i < 1000; i++) { if (many.has(keys[i])) { sum += many.get(keys[i]); } }
console.log(sum, many.has(keys[0]), many.get(keys[999]));
// Values that are objects stay while their keys do (each round makes garbage for the collector).
const nested = new WeakMap();
let chain = {};
const head = chain;
for (let i = 0; i < 200; i++) { const next = { i, pad: new Array(50).fill(i) }; nested.set(chain, next); chain = next; }
let steps = 0;
for (let at = head; nested.has(at); at = nested.get(at)) { steps++; }
console.log(steps);

const s = new WeakSet([k1]);
console.log(s.has(k1), s.add(k2) === s, s.has(k2), s.delete(k2), s.has(k2), s.has(5), Object.prototype.toString.call(s));
try { s.add("x"); } catch (e) { console.log(e.name, e.message); }

const target = { name: "target" };
const ref = new WeakRef(target);
console.log(ref.deref() === target, ref.deref().name, Object.prototype.toString.call(ref));
try { new WeakRef(1); } catch (e) { console.log(e.name, e.message); }

const reg = new FinalizationRegistry((held) => console.log("cleanup", held));
const token = {};
console.log(reg.register(target, "held", token), reg.unregister(token), reg.unregister(token));
reg.register(k1, 1);
try { reg.register(1, 2); } catch (e) { console.log(e.name, e.message); }
try { reg.register(k1, k1); } catch (e) { console.log(e.name, e.message); }
try { new FinalizationRegistry(1); } catch (e) { console.log(e.name, e.message); }
console.log(Object.prototype.toString.call(reg), typeof FinalizationRegistry.prototype.register);
console.log(new WeakMap([[k1, 1]]), new WeakSet(), ref, reg, [new WeakMap()]);
