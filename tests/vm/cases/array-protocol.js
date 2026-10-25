// Indexed algorithms observe the original receiver in specification order.
const trace = [];
const reverseTarget = {
  length: 2,
  get 0() { trace.push('get0'); return 'a'; },
  set 0(v) { trace.push('set0:' + v); },
  get 1() { trace.push('get1'); return 'b'; },
  set 1(v) { trace.push('set1:' + v); }
};
console.log(Array.prototype.reverse.call(reverseTarget) === reverseTarget, trace.join(','));
trace.length = 0;
const copyTarget = {
  length: 3,
  get 0() { trace.push('get0'); return 4; },
  set 1(v) { trace.push('set1:' + v); },
  get 1() { trace.push('get1'); return 5; },
  set 2(v) { trace.push('set2:' + v); }
};
Array.prototype.copyWithin.call(copyTarget, 1, 0, 2);
console.log(trace.join(','));

const inherited = Object.create({ 0: 'parent', 2: 'tail' });
inherited.length = 3;
const sliced = Array.prototype.slice.call(inherited, -2.8);
console.log(sliced.length, 0 in sliced, sliced[1]);
const removed = Array.prototype.splice.call(inherited, 0, -1, 'new');
console.log(removed.length, inherited.length, inherited[0], inherited[1], inherited[3]);
const shrinking = [1, 2, 3, 4];
console.log(shrinking.splice(1, -1).length, shrinking.join(','));
console.log(shrinking.splice(1, 1, 7, 8).join(','), shrinking.join(','));
console.log(shrinking.splice(1, 3).join(','), shrinking.join(','));

const skipped = { length: 3, get 1() { throw new Error('discarded'); }, 0: 'x', 2: 'z' };
console.log(Array.prototype.toSpliced.call(skipped, 1, 1, 'y').join(','));
console.log(Array.prototype.with.call(skipped, 1, 'w').join(','));
trace.length = 0;
const descending = {
  length: 3,
  get 0() { trace.push(0); return 'a'; },
  get 1() { trace.push(1); return 'b'; },
  get 2() { trace.push(2); return 'c'; }
};
console.log(Array.prototype.toReversed.call(descending).join(','), trace.join(','));
const holes = [, 2, ,];
console.log(holes.toReversed().map(x => x === undefined ? 'u' : x).join(','));
console.log(holes.with(1, 9).map(x => x === undefined ? 'u' : x).join(','));

const fillTarget = [0, 0, 0, 0];
fillTarget.fill(7, -2.8, -0.2);
console.log(fillTarget.join(','));
let reads = 0;
try {
  Array.prototype.fill.call({ length: 2, get 0() { reads++; } }, 1, Symbol());
} catch (e) { console.log(e instanceof TypeError, reads); }
try { Array.prototype.pop.call(Object.freeze([1])); }
catch (e) { console.log(e instanceof TypeError); }
try { Array.prototype.push.call({ length: 9007199254740991 }, 1); }
catch (e) { console.log(e instanceof TypeError); }
try { Array.prototype.fill.call('abc', 'x'); }
catch (e) { console.log(e instanceof TypeError); }

let lengthReads = 0;
const iterable = { 0: 'first', get length() { lengthReads++; return this.count; }, count: 1 };
const values = Array.prototype.values.call(iterable);
console.log(lengthReads, values.next().value, lengthReads);
iterable[1] = 'second';
iterable.count = 2;
console.log(values.next().value, values.next().done);
iterable.count = 3;
console.log(values.next().done);
const keysArray = [1];
const keys = keysArray.keys();
console.log(keys.next().value);
keysArray.push(2);
console.log(keys.next().value, keys.next().done);
keysArray.push(3);
console.log(keys.next().done);
console.log(Array.prototype.entries.call({ 0: 8, length: 1 }).next().value.join(','));

const sparseSort = Object.create({ 1: 2 });
sparseSort[0] = 3;
sparseSort[3] = undefined;
sparseSort.length = 4;
Array.prototype.sort.call(sparseSort);
console.log(sparseSort[0], sparseSort[1], sparseSort[2], Object.hasOwn(sparseSort, '3'));
let undefinedCalls = 0;
console.log([undefined, 2, 1].toSorted((a, b) => {
  if (a === undefined || b === undefined) undefinedCalls++;
  return a - b;
}).join(','), undefinedCalls);
console.log(Array.prototype.toSorted.call({ 1: 2, length: 3 }).join(','));

const spread = { 0: 'a', 2: 'c', length: 3, [Symbol.isConcatSpreadable]: true };
const joined = [].concat(spread);
console.log(joined.length, joined[0], 1 in joined, joined[2]);
const retained = [1, 2];
retained[Symbol.isConcatSpreadable] = false;
console.log([].concat(retained)[0] === retained);
const noLength = { get length() { throw new Error('unused length'); } };
console.log(Array.prototype.concat.call(noLength)[0] === noLength);
console.log(Array.prototype.toString.call({ join() { return 'custom'; } }));
console.log(Array.prototype.toString.call({ join: 3 }));

let stores = 0;
const parent = { set 0(v) { stores += v; } };
const receiver = [];
Object.setPrototypeOf(receiver, parent);
Array.prototype.push.call(receiver, 2);
console.log(stores, receiver.length, Object.hasOwn(receiver, '0'));
const holeReceiver = new Array(1);
Object.setPrototypeOf(holeReceiver, parent);
for (let i = 0; i < 4; i++) holeReceiver[0] = 1;
console.log(stores, Object.hasOwn(holeReceiver, '0'));
const nested = Object.create({ 0: [1, , 3] });
nested.length = 2;
console.log(Array.prototype.flat.call(nested).join(','));
console.log([1].flatMap(() => [, 2]).join(','));
