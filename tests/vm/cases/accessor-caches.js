// Reads that hit a getter or no key at all are cached, in the interpreter and in compiled code, and stay right when
// the getter, the prototype chain or the object changes.
class Req { constructor(n) { this.n = n; } get path() { return "/p" + this.n; } }
function path(r) { return r.path; }
function opt(o) { return o.missing; }
let s = 0;
for (let i = 0; i < 4000; i++) s += path(new Req(i)).length;
Object.defineProperty(Req.prototype, "path", { get() { return "new"; }, configurable: true });
console.log("getter", s, path(new Req(1)));
const base = {};
const objs = [];
for (let i = 0; i < 50; i++) { const o = Object.create(base); o.i = i; objs.push(o); }
let absent = 0;
for (let r = 0; r < 100; r++) for (const o of objs) if (opt(o) === undefined) absent++;
base.missing = "on the prototype";
const fromProto = opt(objs[3]);
objs[4].missing = "own";
console.log("absent", absent, fromProto, opt(objs[4]), opt(Object.create(null)), opt({}));
Object.prototype.missing = "everywhere";
console.log("object prototype", opt({}), opt(Object.create(null)));
delete Object.prototype.missing;
function name(f) { return f.name; }
const bound = function named() {}.bind(null);
for (let i = 0; i < 3000; i++) name(function f() {});
console.log("names", name(bound), name(() => 1), name(Math.max));
const thrower = { get boom() { throw new Error("boom " + this.k); }, k: 7 };
function boom(o) { return o.boom; }
let caught = "";
for (let i = 0; i < 2000; i++) { try { boom(thrower); } catch (e) { caught = e.message; } }
console.log("throws", caught);
// An index key read as a name ({0: x} = entry) reads the element, never a cache of the map.
const pairs = Object.entries({ a: 1, b: 2 });
const seenPairs = [];
for (let r = 0; r < 2000; r++) for (const { 0: k, 1: v } of pairs) if (r === 1999) seenPairs.push(k + v);
console.log("index keys", seenPairs.join(), (() => { const { 0: z } = []; return z; })());
// String methods read through the strings' shared map; a method added to String.prototype later is seen.
function lower(s) { return s.toLowerCase(); }
function shout(s) { return s.shout; }
let low = "";
for (let i = 0; i < 3000; i++) { low = lower("AbC" + (i % 3)); shout("x"); }
String.prototype.shout = "added";
console.log("strings", low, shout("y"), "abc".length, "abc"[1], shout("z") === "added");
// A string's length through the cache: ASCII, other text and astral characters (two UTF-16 units each), and an array
// at the same site.
function len(s) { return s.length; }
const texts = ["abc", "", "été", "a😀b", [1, 2, 3, 4], "x".repeat(40)];
let lens = [];
for (let r = 0; r < 3000; r++) { lens = texts.map(len); }
console.log("lengths", lens.join());
// A class's static getter after the class makes its members not enumerable (ws: `PerMessageDeflate.extensionName`).
class Deflate { static get extensionName() { return "permessage-deflate"; } }
function extensionOf() { return Deflate.extensionName; }
let ext = "";
for (let i = 0; i < 3000; i++) { ext = extensionOf(); }
console.log("static getter", ext);
