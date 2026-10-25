// Logical length and indexed descriptors do not force dense storage or freeze unrelated properties.
const huge = new Array(4294967295);
huge[1000000000] = 'far';
huge[2] = 'near';
huge[4294967295] = 'ordinary';
console.log(huge.length, huge[2], huge[1000000000], huge[4294967294]);
console.log(Object.keys(huge).join(','));
console.log(Reflect.ownKeys(huge).join(','));
huge.length = 3;
console.log(huge.length, huge[1000000000], huge[4294967295], Object.keys(huge).join(','));

const fixedLength = [1, 2];
Object.defineProperty(fixedLength, 'length', { writable: false });
fixedLength[0] = 3;
fixedLength.extra = 4;
console.log(fixedLength.join(','), fixedLength.extra, Object.isExtensible(fixedLength));
console.log(Reflect.set(fixedLength, '2', 5), Reflect.set(fixedLength, 'length', 2));
console.log(Reflect.defineProperty(fixedLength, 'length', { value: 2 }));
console.log(Object.getOwnPropertyDescriptor(fixedLength, '0').writable);
const lengthDescriptor = Object.getOwnPropertyDescriptor(fixedLength, 'length');
console.log(lengthDescriptor.writable, lengthDescriptor.configurable, lengthDescriptor.enumerable);

const attributed = [10, 20, 30];
let gets = 0;
Object.defineProperty(attributed, '1', { get() { gets++; return 7; }, configurable: true, enumerable: false });
console.log(attributed[1], attributed.join(','), gets, Object.keys(attributed).join(','));
console.log(JSON.stringify(attributed), gets);
console.log(Reflect.set(attributed, '1', 9));
delete attributed[1];
console.log(1 in attributed, attributed.length);
Object.defineProperty(attributed, '1', { value: 8, writable: false, configurable: false, enumerable: true });
console.log(Reflect.set(attributed, '1', 9), attributed[1]);
console.log(Reflect.defineProperty(attributed, 'length', { value: 0, writable: false }));
console.log(attributed.length, attributed[0], attributed[1], 2 in attributed);
console.log(Object.getOwnPropertyDescriptor(attributed, 'length').writable);

const sealed = Object.seal([1, 2]);
console.log(Reflect.set(sealed, '0', 3), Reflect.set(sealed, 'length', 1), sealed.length, Object.isSealed(sealed));
const prevented = Object.preventExtensions([1, 2]);
console.log(Object.isSealed(prevented), Reflect.deleteProperty(prevented, '1'), prevented.length);
const emptyPrevented = Object.preventExtensions([]);
// TestIntegrityLevel includes writable length; Node 24.14 disagrees here, while Bun and the specification agree.
console.log(Object.isSealed(emptyPrevented), Object.isFrozen(emptyPrevented));

let conversions = 0;
const converted = [1, 2, 3];
converted.length = { valueOf() { conversions++; return 1; } };
console.log(conversions, converted.length, converted[1]);
try { converted.length = 1.5; } catch (e) { console.log(e instanceof RangeError, converted.length); }
const order = [];
const indexed = [];
Object.defineProperty(indexed, '3', { get() { order.push(3); return 9; }, configurable: true });
indexed[0] = 4;
console.log(indexed.length, indexed.slice().join(','), order.join(','));
indexed.length = 0;
console.log(Object.getOwnPropertyNames(indexed).join(','));

function read(a) { return a[0] + a.length; }
const changing = [1];
for (let i = 0; i < 8; i++) read(changing);
Object.defineProperty(changing, '0', { get() { return 5; }, configurable: true });
console.log(read(changing));
changing.length = 1000000001;
changing[1000000000] = 6;
console.log(read(changing), changing.at(-1));
const farIterator = new Array(1000000000).values();
console.log(farIterator.next().value, farIterator.next().done);

console.log(Array.isArray(Array.prototype), Array.prototype.length);
class ArrayChild extends Array {}
const child = new ArrayChild(3);
child[2] = 7;
console.log(child instanceof ArrayChild, child instanceof Array, child.length, child[2]);
console.log(Object.create(Array.prototype).length);

function appendIndex(a, value) { a[a.length] = value; }
const warmed = [];
for (let i = 0; i < 8; i++) appendIndex(warmed, i);
let intercepted = 0;
Object.defineProperty(Array.prototype, '8', { set(v) { intercepted += v; }, configurable: true });
appendIndex(warmed, 2);
const indexLength = warmed.length;
warmed.push(3);
delete Array.prototype[8];
Array.prototype.length = 0;
console.log(intercepted, indexLength, warmed.length, Object.hasOwn(warmed, '8'));

// Apply captures length once, but each indexed read observes changes made by earlier getters.
const moved = [0, 1, 2];
Object.defineProperty(moved, '0', { get() {
    moved[8] = 99;
    moved[1] = 7;
    delete moved[2];
    return 4;
}, configurable: true });
console.log((function (...items) { return items.join(','); }).apply(null, moved));
