// Promises and the event loop: the order of jobs, timers and immediates; then, catch, finally, thenables and the
// combinators; async functions and await; async generators and for await; generator return() and for-of close.
"use strict";
const log = [];
const out = (...a) => log.push(a.join(" "));

// Job order: synchronous code, then the jobs in order, then the timers and immediates.
// From a timer an immediate runs before the next timer (at the top level their order is not fixed).
setTimeout(() => { setTimeout(() => out("timeout 0"), 0); setImmediate(() => out("immediate")); }, 0);
Promise.resolve(1).then((v) => out("then", v));
queueMicrotask(() => out("microtask"));
(async () => { out("async start"); await null; out("after await"); })();
out("sync");

// Chains, errors and finally.
Promise.reject(new Error("boom"))
    .catch((e) => { out("caught", e.message); return 2; })
    .finally(() => out("finally"))
    .then((v) => out("after finally", v));
new Promise((resolve, reject) => { resolve("first"); reject(new Error("ignored")); resolve("second"); })
    .then((v) => out("settled once", v));
new Promise(() => { throw new TypeError("in executor"); }).catch((e) => out(e.name, e.message));
const thenable = { then(resolve) { out("thenable called"); resolve(42); } };
Promise.resolve(thenable).then((v) => out("thenable", v));
const p = Promise.resolve(3);
out("same promise", Promise.resolve(p) === p, p instanceof Promise, Object.prototype.toString.call(p));
const cycle = new Promise((r) => queueMicrotask(() => r(cycle)));
cycle.catch((e) => out("cycle", e instanceof TypeError, e.message));

// Combinators.
Promise.all([1, Promise.resolve(2), { then: (r) => r(3) }]).then((v) => out("all", JSON.stringify(v)));
Promise.all([Promise.reject(new Error("no")), 1]).catch((e) => out("all rejected", e.message));
Promise.allSettled([1, Promise.reject(new Error("x"))]).then((v) => out("allSettled", JSON.stringify(v.map((r) => r.status))));
Promise.any([Promise.reject(1), Promise.resolve(2)]).then((v) => out("any", v));
Promise.any([Promise.reject(1)]).catch((e) => out("any rejected", e.constructor.name, e.message, JSON.stringify(e.errors)));
Promise.race([new Promise((r) => setTimeout(() => r("slow"), 20)), Promise.resolve("fast")]).then((v) => out("race", v));
const { promise, resolve } = Promise.withResolvers();
promise.then((v) => out("withResolvers", v));
resolve("resolved");
Promise.all([]).then((v) => out("all empty", v.length));

// async functions.
async function add(a, b) { const x = await a; const y = await Promise.resolve(b); return x + y; }
async function fails() { await null; throw new RangeError("late"); }
add(1, 2).then((v) => out("add", v));
fails().catch((e) => out("fails", e.name, e.message));
async function tryAwait() {
    try { await Promise.reject(new Error("awaited")); } catch (e) { return `recovered ${e.message}`; } finally { out("tryAwait finally"); }
}
tryAwait().then((v) => out(v));
class Counter { constructor() { this.n = 0; } async inc() { await null; return ++this.n; } }
const c = new Counter();
Promise.all([c.inc(), c.inc()]).then((v) => out("methods", JSON.stringify(v)));
const arrow = async (x) => x * 2;
arrow(21).then((v) => out("arrow", v));
out("async returns", Object.prototype.toString.call(add(0, 0)));

// Async generators and for await.
async function* ticks(n) { for (let i = 0; i < n; i++) { await null; yield i; } return "end"; }
(async () => {
    const seen = [];
    for await (const t of ticks(3)) { seen.push(t); }
    out("for await", seen.join(","));
    for await (const v of [Promise.resolve("a"), "b"]) { seen.push(v); }
    out("for await sync", seen.join(","));
    const g = ticks(2);
    out("next", JSON.stringify(await g.next()), JSON.stringify(await g.next()), JSON.stringify(await g.next()), JSON.stringify(await g.next()));
    const h = ticks(5);
    await h.next();
    out("return", JSON.stringify(await h.return("stop")), JSON.stringify(await h.next()));
    async function* guarded() { try { yield 1; yield 2; } finally { out("guarded finally"); } }
    for await (const v of guarded()) { if (v === 1) { break; } }
    const q = ticks(3);
    const both = await Promise.all([q.next(), q.next()]);
    out("queued", JSON.stringify(both.map((r) => r.value)));
    try { for await (const v of guarded()) { throw new Error(`thrown at ${v}`); } } catch (e) { out(e.message); }
    out(Object.prototype.toString.call(ticks(1)), typeof ticks(1)[Symbol.asyncIterator]);
})();

// Generator return() runs finally blocks; for-of closes iterators on break and throw.
function* gen() { try { yield 1; yield 2; } finally { out("gen finally"); } }
const gi = gen();
gi.next();
out("gen return", JSON.stringify(gi.return(7)), JSON.stringify(gi.next()));
function* yieldsInFinally() { try { yield 1; } finally { yield "cleanup"; } }
const yf = yieldsInFinally();
yf.next();
out("yield in finally", JSON.stringify(yf.return(9)), JSON.stringify(yf.next()));
function* caught() { try { yield 1; } catch (e) { out("must not catch"); } finally { out("caught finally"); } }
const cg = caught();
cg.next();
out("catch skipped", JSON.stringify(cg.return(5)));
const closing = { i: 0, [Symbol.iterator]() { return this; }, next() { return { value: this.i++, done: false }; },
    return() { out("closed at", this.i); return {}; } };
for (const x of closing) { if (x === 2) { break; } }
try { for (const x of closing) { throw new Error("body threw"); } } catch (e) { out(e.message); }
(function () { for (const x of closing) { return x; } })();
outer: for (const a of [1, 2]) { for (const b of gen()) { continue outer; } }
for (const x of [1, 2, 3]) { if (x === 2) { break; } }

// Timers.
const order = [];
setTimeout(() => order.push("t20"), 80);
setTimeout(() => order.push("t10"), 40);
setTimeout((a, b) => order.push(`args ${a} ${b}`), 5, "x", "y");
const cancelled = setTimeout(() => order.push("cancelled"), 1);
clearTimeout(cancelled);
let n = 0;
// The report waits for the third turn of the interval and then well past every other timer, so a slow run (a collection
// at each allocation) keeps their order.
const iv = setInterval(() => { order.push(`iv${++n}`); if (n === 3) { clearInterval(iv); setTimeout(report, 200); } }, 2);
const im = setImmediate(() => order.push("cleared immediate"));
clearImmediate(im);
// Far past the report even in a slow run: an unref timer keeps nothing alive, so it never fires.
setTimeout(() => order.push("unref never"), 60000).unref();
out("timer", typeof cancelled.ref, cancelled.hasRef(), typeof +cancelled);
function report() {
    out("order", order.filter((x) => !x.startsWith("iv")).join(","), order.filter((x) => x.startsWith("iv")).length);
    for (const line of log) { console.log(line); }
}
