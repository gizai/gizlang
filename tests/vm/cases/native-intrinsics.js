// Frequent natives called from compiled code with no frame (builtins.giz nativeFast): the plain cases, and the cases
// that fall back to the native (other receivers, objects as arguments, out of range, non-ASCII, errors).
const words = ["Content-Type", "x-Powered-By", "ÉTÉ", "abc", ""];
const arg = { toString() { return "b"; } };
function run(s, i) {
  return [
    s.toLowerCase(), s.toUpperCase(), s.charCodeAt(i), s.charCodeAt(), s.charAt(i), s.indexOf("t"), s.indexOf(arg),
    s.indexOf("e", i), s.includes("-"), s.startsWith("Co"), s.endsWith("e", i + 3), s.slice(i), s.slice(-3, -1),
    s.slice(1, 99), Array.isArray(s), Array.isArray([s]), Array.isArray(new Proxy([], {}))
  ].join("|");
}
let last = [];
for (let r = 0; r < 2000; r++) for (let k = 0; k < words.length; k++) { const v = run(words[k], r % 4); if (r === 1999) last.push(v); }
console.log(last.join("\n"));
// Another receiver, an emoji, and a null receiver through call.
function other(f, x) { return f.call(x, 1); }
let got = [];
for (let r = 0; r < 2000; r++) {
  got = [other(String.prototype.charCodeAt, "a😀"), other(String.prototype.slice, 12345), "😀".charCodeAt(0),
         "Hi".toLowerCase.call("HI")];
}
console.log(got.join(" "));
function bad(x) { return x.toLowerCase(); }
for (let r = 0; r < 2000; r++) bad("A");
try { String.prototype.toLowerCase.call(null); } catch (e) { console.log(e.constructor.name); }
try { bad(null); } catch (e) { console.log(e.constructor.name); }
// Reflect.apply and RegExp.prototype.test from compiled code: arrays, array-likes, this, errors; a byte-set pattern,
// another pattern, a non-string argument and a non-RegExp receiver.
function sum(a, b, c) { return (this && this.base || 0) + a + (b | 0) + (c | 0); }
const re1 = /^[a-z]+$/;
const re2 = /(a)(b)?/;
let applied = [];
for (let r = 0; r < 2000; r++) {
  applied = [Reflect.apply(sum, null, [1, 2, 3]), Reflect.apply(sum, { base: 10 }, { length: 2, 0: 1, 1: 5 }),
    Reflect.apply(Math.max, undefined, [r, 7]), re1.test("abc"), re1.test("ab1"), re2.test("xab"), re1.test(12),
    RegExp.prototype.test.call(re2, "b")];
}
console.log(applied.join(" "));
try { Reflect.apply(1, null, []); } catch (e) { console.log(e.constructor.name); }
try { RegExp.prototype.test.call({}, "a"); } catch (e) { console.log(e.constructor.name); }
// apply takes an array-like (length and indices), not an iterable; a hole is undefined.
console.log(Math.max.apply(null, { length: 2, 0: 3, 1: 9 }), Math.max.apply(null, new Set([5])),
  Reflect.apply((...a) => a.length + ":" + a[1], null, [1, , 3]), Reflect.apply(Math.min, null, { length: "2", 0: 4, 1: 2 }));
