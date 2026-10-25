// Closures, captured variables, recursion, arguments, default and rest parameters.
function makeCounter() { let c = 0; return { inc: () => ++c, get: () => c }; }
const c1 = makeCounter(), c2 = makeCounter();
c1.inc(); c1.inc(); c2.inc();
console.log(c1.get(), c2.get());
const fns = [];
for (let i = 0; i < 3; i++) { fns.push(() => i); }
console.log(fns.map(f => f()));
var vfns = [];
for (var j = 0; j < 3; j++) { vfns.push(() => j); }
console.log(vfns.map(f => f()));
function adder(a) { return b => c => a + b + c; }
console.log(adder(1)(2)(3));
function sum(...xs) { return xs.reduce((a, b) => a + b, 0); }
function def(a, b = a * 2, c = b + 1) { return [a, b, c]; }
function args() { return arguments.length + ":" + Array.from(arguments).join(","); }
console.log(sum(1, 2, 3), sum(...[4, 5]), def(1), def(1, 5), def(1, undefined, 0), args(7, 8, 9));
const fib = n => n < 2 ? n : fib(n - 1) + fib(n - 2);
console.log(fib(20));
function compose(...fs) { return x => fs.reduceRight((v, f) => f(v), x); }
console.log(compose(x => x + 1, x => x * 2)(5));
let shadow = "outer";
{ let shadow = "inner"; console.log(shadow); }
console.log(shadow);
const memo = (() => { const cache = new Map(); return function f(n) { if (n < 2) return n; if (cache.has(n)) return cache.get(n); const v = f(n - 1) + f(n - 2); cache.set(n, v); return v; }; })();
console.log(memo(80));
function hoisted() { return inner(); function inner() { return "hoisted"; } }
console.log(hoisted(), typeof notYet);
var notYet = 1;
const curry = f => a => b => f(a, b);
console.log(curry(Math.pow)(2)(8), [1, 2, 3].map(String), ["1", "2", "3"].map(Number));
console.log((function () { return typeof this; })(), (() => typeof this)());
console.log("done");
function capture(n) { return () => ++n; }
function invokeZero(fn) { return fn(); }
let capturedTotal = 0;
for (let i = 0; i < 2000; i++) {
    const fn = capture(i);
    capturedTotal += invokeZero(fn) + invokeZero(fn);
}
console.log(capturedTotal, invokeZero(Boolean), invokeZero(() => 9), invokeZero((x => x).bind(null, 7)));
