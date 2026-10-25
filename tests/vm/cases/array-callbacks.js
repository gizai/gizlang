// Array methods with a callback, called often enough for the JIT to inline their JavaScript forms with the callback:
// holes, an array that grows or shrinks during the loop, captured variables, a callback that is not a function,
// thisArg and reduce without an initial value (which the natives run), and a receiver that is not an array.
function run(a) {
    let seen = 0;
    a.forEach(x => { seen += x; });
    const m = a.map((x, i) => x * i);
    const f = a.filter(x => x % 2 === 0);
    const s = a.some(x => x > 7), e = a.every(x => x >= 0);
    const fi = a.find(x => x > 2), fx = a.findIndex(x => x > 2);
    const r = a.reduce((p, x) => p + x, 10);
    const rr = a.reduceRight((p, x, i) => p + x * i, "");
    return [seen, m.join(), f.join(), s, e, fi, fx, r, rr].join(" ");
}
let out = "";
for (let k = 0; k < 300; k++) { out = run([1, 2, 3, 4, 5, 6]); }
console.log(out);
const receiver = { 0: 1, 1: 2, 2: 3, length: 3 };
const visits = [];
Array.prototype.forEach.call(receiver, (v, i, original) => {
    visits.push(v + ":" + (original === receiver));
    if (i === 0) { receiver[1] = 9; delete receiver[2]; }
});
const reducedReceiver = { 0: 2, 1: 3, length: 2 };
const reduced = Array.prototype.reduce.call(reducedReceiver, (acc, v, i, original) => acc + v + (original === reducedReceiver ? 10 : 0), 0);
const large = Array.prototype.some.call({ length: 4294967296, 0: 7 }, x => x === 7);
console.log(visits.join(","), reduced, large);
try { Array.prototype.map.call({ length: 4294967296 }, x => x); }
catch (e) { console.log(e.name); }
const wide = { length: Number.MAX_SAFE_INTEGER };
wide[Number.MAX_SAFE_INTEGER - 1] = 11;
wide[Number.MAX_SAFE_INTEGER - 3] = 13;
const wideKeys = [];
try {
    Array.prototype.reduceRight.call(wide, (acc, v, i) => {
        wideKeys.push(v + ":" + i);
        if (v === 13) throw "done";
        return acc;
    }, 0);
} catch (e) { console.log(wideKeys.join(","), e); }
function snapshotReduce(a) {
    return a.reduce((sum, x, i) => { if (i === 0) a.push(10); return sum + x; }, 0);
}
function snapshotFind(a) {
    let count = 0;
    a.find((x, i) => { count++; if (i === 0) a.length = 0; return false; });
    return count;
}
function inheritedAfterShrink() {
    const proto = Object.create(Array.prototype);
    proto[2] = 9;
    const a = [1, 2, 3];
    Object.setPrototypeOf(a, proto);
    let seen = "";
    a.forEach((x, i) => { seen += i + ":" + x + ";"; if (i === 0) a.length = 1; });
    return seen;
}
function inheritedArray() {
    const proto = [, , 7];
    const a = [1, , ,];
    Object.setPrototypeOf(a, proto);
    return a[2] + ":" + (2 in a) + ":" + a.map(x => x).join();
}
for (let k = 0; k < 500; k++) {
    out = snapshotReduce([1, 2]) + " " + snapshotFind([1, 2, 3]) + " " + inheritedAfterShrink() + " " + inheritedArray();
}
console.log(out);
for (let k = 0; k < 300; k++) { out = run([1, , 3, , 5]); }
console.log(out, [1, , 3].map(x => x).length, 1 in [1, , 3].map(x => x));
function grow(a) { let n = 0; a.forEach(x => { if (a.length < 8) a.push(x); n++; }); return n + ":" + a.length; }
function shrink(a) { let n = 0; a.forEach(x => { a.pop(); n++; }); return n + ":" + a.length; }
for (let k = 0; k < 300; k++) { out = grow([1, 2, 3]) + " " + shrink([1, 2, 3, 4]); }
console.log(out);
function bad(a, f) { try { return a.map(f); } catch (e) { return e.constructor.name; } }
for (let k = 0; k < 300; k++) { out = bad([1], k < 299 ? (x => x) : 42); }
console.log(out);
const o = { k: 3 };
function withThis(a) { return a.map(function (x) { return x * this.k; }, o).join(); }
for (let k = 0; k < 300; k++) { out = withThis([1, 2]); }
console.log(out);
function noInit(a) { try { return a.reduce((p, x) => p * x); } catch (e) { return e.message; } }
for (let k = 0; k < 300; k++) { out = noInit([2, 3, 4]) + " " + noInit([]); }
console.log(out);
function mixed(a) { return Array.prototype.map.call(a, x => x + 1).join(); }
for (let k = 0; k < 300; k++) { out = mixed(k % 2 ? [1, 2] : { length: 2, 0: 5, 1: 6 }); }
console.log(out);
function thrower(a) { try { a.forEach(x => { if (x === 2) throw new Error("at " + x); }); } catch (e) { return e.message; } }
for (let k = 0; k < 300; k++) { out = thrower([1, 2, 3]); }
console.log(out);
// Search methods share indexed reads and never copy an array-like before coercing fromIndex.
const searchPrototype = Object.create(Array.prototype);
searchPrototype[1] = 8;
const searchValues = [2, , 2];
Object.setPrototypeOf(searchValues, searchPrototype);
console.log(searchValues.indexOf(8), searchValues.lastIndexOf(8), searchValues.includes(8), searchValues.lastIndexOf(2, 1), searchValues.lastIndexOf(2, -1.5));
const searchTrace = [];
const searchLike = { length: 3, 0: 'a', 2: 'c' };
Object.defineProperty(searchLike, '1', { get() { searchTrace.push('get'); return 'b'; } });
const searchFrom = { valueOf() { searchTrace.push('from'); delete searchLike[2]; return 1; } };
console.log(Array.prototype.indexOf.call(searchLike, 'c', searchFrom), searchTrace.join(','));
const wideSearch = { length: Number.MAX_SAFE_INTEGER };
wideSearch[Number.MAX_SAFE_INTEGER - 1] = 42;
console.log(Array.prototype.lastIndexOf.call(wideSearch, 42), Array.prototype.indexOf.call(wideSearch, 42, Number.MAX_SAFE_INTEGER - 1), Array.prototype.includes.call(wideSearch, 42, Number.MAX_SAFE_INTEGER - 1));
const neverCoerce = { valueOf() { throw new Error('unexpected coercion'); } };
console.log([].indexOf(1, neverCoerce), [].lastIndexOf(1, neverCoerce), [].includes(1, neverCoerce));
try { [1].indexOf(1, Symbol()); } catch (e) { console.log(e.name); }
