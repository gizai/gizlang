// The shapes of the built-in objects that Node's primordials and the libraries read: iterator prototypes, tags,
// species, generator function prototypes, Function.prototype.
const show = (...a) => console.log(...a);
const AIP = Object.getPrototypeOf([][Symbol.iterator]());
const SIP = Object.getPrototypeOf(""[Symbol.iterator]());
const IP = Object.getPrototypeOf(AIP);
show(Reflect.ownKeys(AIP), Reflect.ownKeys(SIP), Object.getPrototypeOf(SIP) === IP, typeof IP[Symbol.iterator]);
show(Object.prototype.toString.call([][Symbol.iterator]()), Object.prototype.toString.call(""[Symbol.iterator]()));
show(Object.prototype.toString.call(new Map().entries()), Object.prototype.toString.call(new Set().values()));
show(Object.prototype.toString.call(new Map()), Object.prototype.toString.call(new Set()), Object.prototype.toString.call(Math));
show(Object.prototype.toString.call(JSON), Object.prototype.toString.call(Symbol()), Object.prototype.toString.call(1n));
show(Object.prototype.toString.call(function* () {}()), Object.prototype.toString.call(async function () {}));
show(Map[Symbol.species] === Map, Set[Symbol.species] === Set, Array[Symbol.species] === Array, RegExp[Symbol.species] === RegExp);
const GFP = Object.getPrototypeOf(function* () {});
const AFP = Object.getPrototypeOf(async function () {});
const AGFP = Object.getPrototypeOf(async function* () {});
show(GFP !== Function.prototype, AFP !== Function.prototype, AGFP !== Function.prototype, Object.getPrototypeOf(GFP) === Function.prototype);
show(GFP[Symbol.toStringTag], AFP[Symbol.toStringTag], AGFP[Symbol.toStringTag]);
show(Object.getPrototypeOf(GFP.prototype) === IP, typeof GFP.constructor, typeof AFP.constructor, typeof AGFP.constructor);
const AIPP = Object.getPrototypeOf(AGFP.prototype);
show(typeof AIPP[Symbol.asyncIterator], Object.getPrototypeOf(Object.getPrototypeOf(async function* () {}.prototype)) === AIPP);
show(Function.prototype.length, Function.prototype.name === "", Array.prototype.length, String.prototype.length);
show(typeof Function.prototype[Symbol.hasInstance], typeof Array.prototype[Symbol.unscopables], Object.getPrototypeOf(Array.prototype[Symbol.unscopables]));
class Even { static [Symbol.hasInstance](n) { return n % 2 === 0; } }
show(2 instanceof Even, 3 instanceof Even, [] instanceof Array, Function.prototype[Symbol.hasInstance].call(Array, []));
show([].map.length, [].push.length, new Map().get.length, "".slice.length, Math.max.length, Promise.all.length, parseInt.length);
show(Math.max.name, [].map.name, (function foo(a, b) {}).length, (() => {}).name, (class K {}).name);
show(String.prototype[Symbol.iterator].call("ab").next(), [...String.prototype[Symbol.iterator].call("")]);
const f = new (Object.getPrototypeOf(function* () {}).constructor)("a", "yield a; yield a * 2");
show([...f(4)], new (Object.getPrototypeOf(async function () {}).constructor)("return 7")() instanceof Promise);
