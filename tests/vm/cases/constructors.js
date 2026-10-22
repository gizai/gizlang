// Built-in methods are not constructors (new and Reflect.construct throw a TypeError, never crash); built-in
// constructors and Proxy are. hasOwnProperty sees the virtual own properties that getOwnPropertyDescriptor sees.
function isConstructor(f) {
  try { Reflect.construct(function () {}, [], f); } catch (e) { return false; }
  return true;
}
console.log([Array.prototype.map, Math.abs, String.prototype.at, Array, Map, Date, Proxy, Promise, function () {}, () => {}].map(isConstructor).join());
for (const f of [() => new Math.abs(1), () => new Array.prototype.map(x => x), () => Reflect.construct(Math.max, [])]) {
  try { f(); console.log("no error"); } catch (e) { console.log(e.constructor.name); }
}
console.log(new Array(3).length, new Map([[1, 2]]).size, typeof new Proxy({}, {}));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
console.log(has(Math.max, "name"), has(Math.max, "length"), has(function f(a) {}, "length"), has("abc", 1), has("abc", "length"), has([1, , 3], 1), has([1], "length"), Object.hasOwn([1, 2], "1"));
try { has(null, "x"); } catch (e) { console.log(e.constructor.name); }
