// The standard library's smaller parts: String, Array, Number and Math additions, Set algebra, Map.groupBy, the URI
// functions, escape, and the Error statics and classes.
"use strict";
console.log(String.fromCodePoint(72, 0x1F600, 105), String.fromCodePoint().length);
try { String.fromCodePoint(-1); } catch (e) { console.log(e.name, e.message); }
try { String.fromCodePoint(1.5); } catch (e) { console.log(e.name, e.message); }
console.log("ab".isWellFormed(), "a\uD800".isWellFormed(), "a\uD800b".toWellFormed() === "a�b", "\u{1F600}".isWellFormed());
console.log("x".anchor("a\"b"), "x".big(), "x".bold(), "x".fontcolor("red"), "x".link("u"), "x".sub(), "x".sup());
console.log("  a ".trimLeft() + "|", "  a ".trimRight() + "|", String.prototype.trimLeft === String.prototype.trimStart);

const a = [1, 2, 3, 4, 5];
console.log(a.slice().copyWithin(0, 3).join(), a.slice().copyWithin(1, 0, 2).join(), a.slice().copyWithin(-2, 0).join());
console.log(a.toSpliced(1, 2).join(), a.toSpliced(1, 0, "x", "y").join(), a.toSpliced(-1).join(), a.toSpliced().join(), a.join());
console.log(a.with(0, 9).join(), a.with(-1, 9).join(), a.join());
try { a.with(5, 0); } catch (e) { console.log(e.name, e.message); }

console.log((123.456).toExponential(), (123.456).toExponential(2), (0).toExponential(), (0).toExponential(1), (-1e21).toExponential());
console.log((1.5).toExponential(0), (0.00015).toExponential(), (255).toExponential(3), NaN.toExponential(), (1 / 0).toExponential());
try { (1).toExponential(101); } catch (e) { console.log(e.name, e.message); }
console.log(Math.asinh(1), Math.acosh(2), Math.atanh(0.5), Math.f16round(1.337), Math.f16round(65520), Math.f16round(5e-8));

const A = new Set([1, 2, 3]);
const B = new Set([3, 4]);
console.log([...A.union(B)], [...A.intersection(B)], [...A.difference(B)], [...A.symmetricDifference(B)]);
console.log(A.isSubsetOf(new Set([1, 2, 3, 4])), A.isSupersetOf(new Set([1])), A.isDisjointFrom(new Set([9])), A.isDisjointFrom(B));
console.log([...new Set([5, 6]).union(new Map([[7, 1]]))], [...A.intersection(new Set([3, 2, 9, 1, 0]))]);
console.log([...A.entries()].join(" | "), [...A.keys()].join(), [...A.values()].join());
try { A.union([1]); } catch (e) { console.log(e.name, e.message); }
try { A.union({ size: -1, has() {}, keys() {} }); } catch (e) { console.log(e.name, e.message); }

const groups = Map.groupBy([1, 2, 3, 4, 5], (x) => (x % 2 ? "odd" : "even"));
console.log(groups, [...groups.keys()], groups.get("odd").join());
console.log(Object.groupBy("abca", (c) => c));

const uri = "http://x.org/a b?q=é&r=😀#h";
console.log(encodeURI(uri), encodeURIComponent(uri));
console.log(decodeURI("%41%20%3B%2F%C3%A9"), decodeURIComponent("%41%20%3B%2F%C3%A9%F0%9F%98%80"));
for (const bad of ["%", "%zz", "%C3", "%C3%28", "%ED%A0%80", "%F8%80%80%80%80"]) {
    try { decodeURIComponent(bad); console.log("ok", bad); } catch (e) { console.log(e.name, e.message, e instanceof URIError); }
}
try { encodeURIComponent("\uD800"); } catch (e) { console.log(e.name, e.message); }
console.log(escape("a b+c/é€😀"), unescape("%u20AC%E9%41%zz%u12"), unescape(escape("é😀€")) === "é😀€");

const err = new Error("boom", { cause: "why" });
console.log(Object.keys(err).length, Object.getOwnPropertyNames(err).sort().join(), err.cause, err.stack.split("\n")[0]);
console.log(Error.isError(err), Error.isError({ name: "Error" }), Error.isError(new TypeError()), typeof Error.stackTraceLimit);
const target = { name: "T", message: "m" };
Error.captureStackTrace(target);
console.log(target.stack.split("\n")[0], Object.keys(target).join());
const agg = new AggregateError([new Error("a"), 2], "many", { cause: 1 });
console.log(agg.name, agg.message, agg.errors.length, agg.cause, agg instanceof Error, Object.keys(agg).length);
console.log(EvalError("e") instanceof EvalError, URIError("u").name, RangeError("r").message, new EvalError("x").toString());
console.log(Object.getPrototypeOf(EvalError) === Error, EvalError.prototype.name, new URIError("q") instanceof Error);

// Array methods are generic over array-likes: strings, objects with a length, and their changes are written back.
const like = { 0: 'a', 1: 'b', 3: 'd', length: 4 };
console.log(Array.prototype.map.call('abc', (c) => c + c), Array.prototype.slice.call(like, 1), Array.prototype.join.call(like, '-'));
console.log(Array.prototype.indexOf.call('hello', 'l'), Array.prototype.filter.call(like, () => true), Array.prototype.includes.call(like, 'd'));
const pushed = { length: 1, 0: 'x' };
console.log(Array.prototype.push.call(pushed, 'y', 'z'), pushed);
Array.prototype.reverse.call(pushed);
console.log(pushed, Array.prototype.pop.call(pushed), pushed);
