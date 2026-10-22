// Binary data: ArrayBuffer and SharedArrayBuffer, the typed arrays (elements, conversion, methods, iteration,
// subclasses), DataView and Atomics.
"use strict";
const b = new ArrayBuffer(8);
console.log(b.byteLength, b.resizable, b.maxByteLength, b.detached, Object.prototype.toString.call(b));
const u8 = new Uint8Array(b);
u8[0] = 1;
u8[1] = 258;
u8[2] = -1;
u8[3] = 3.7;
u8[9] = 5;
console.log(u8.length, u8[0], u8[1], u8[2], u8[3], u8[9], 9 in u8, 1 in u8, "1.5" in u8, u8["-0"]);
console.log(Object.keys(u8).join(), JSON.stringify(u8), Array.isArray(u8), Array.from(u8).join());
const i16 = new Int16Array(b, 2, 2);
console.log(i16.length, i16.byteOffset, i16.byteLength, i16[0], i16[1], i16.buffer === b);
console.log(new Uint8ClampedArray([300, -5, 1.5, 2.5, NaN]).join());
console.log(new Int8Array([127, 128, 255, -129]).join(), new Uint16Array([65536, -1]).join());
console.log(new Int32Array([2 ** 31, -(2 ** 31) - 1]).join(), new Uint32Array([-1]).join());
console.log(new Float32Array([1.1, 0.1])[0], new Float64Array([0.1])[0], new Float32Array([2 ** 128])[0]);
console.log(new BigInt64Array([1n, -1n, 2n ** 63n]).join(), new BigUint64Array([-1n]).join());
console.log(Float16Array.of(1, 1.0009765625, 65520, 0.00006103515625, 5.960464477539063e-8).join());

// Construction from lengths, arrays, iterables, typed arrays and array-likes.
console.log(new Float64Array(3).join(), Int8Array.from([1, 2, 3], (x) => x * 2).join(), Uint8Array.of(7, 8).join());
console.log(new Uint8Array(new Set([4, 5])).join(), new Uint16Array({ length: 2, 0: 9, 1: "10" }).join());
console.log(new Float32Array(new Uint8Array([1, 2])).join(), new Uint8Array(new Float64Array([1.9, -1])).join());
try { new Uint8Array(-1); } catch (e) { console.log(e.name, e.message); }
try { new Int16Array(new ArrayBuffer(3)); } catch (e) { console.log(e.name, e.message); }
try { new Int32Array(new ArrayBuffer(8), 2); } catch (e) { console.log(e.name, e.message); }
try { new BigInt64Array([1]); } catch (e) { console.log(e.name); }
try { Uint8Array(2); } catch (e) { console.log(e.name, e.message); }

// Methods.
const a = new Int32Array([5, 1, 4, 2, 3]);
console.log(a.indexOf(4), a.includes(2), a.lastIndexOf(9), a.at(-1), a.join("-"), a.toString());
console.log(a.map((x) => x * 10).join(), a.filter((x) => x % 2).join(), a.reduce((s, x) => s + x, 0));
console.log(a.find((x) => x > 3), a.findIndex((x) => x > 3), a.findLast((x) => x < 3), a.findLastIndex((x) => x > 9));
console.log(a.some((x) => x > 4), a.every((x) => x > 0), a.slice(1, 3).join(), a.subarray(1, 3).join());
const sorted = a.toSorted();
console.log(sorted.join(), a.join(), a.toReversed().join(), a.with(0, 9).join());
a.sort((x, y) => y - x);
console.log(a.join(), a.reverse().join(), a.fill(0, 3).join(), a.copyWithin(0, 1, 3).join());
const sub = a.subarray(1, 4);
sub[0] = 77;
console.log(a.join(), sub.length, sub.byteOffset);
const t = new Uint8Array(6);
t.set([1, 2], 1);
t.set(new Uint8Array([9, 8]), 4);
console.log(t.join(), [...t.keys()].join(), [...t.entries()].slice(0, 2).join(" "), [...t.values()].length);
try { t.set([1, 2, 3], 5); } catch (e) { console.log(e.name, e.message); }
console.log(new Float64Array([3, NaN, -0, 0, -Infinity, 1]).sort().join(), new Float64Array([NaN]).includes(NaN));
let seen = 0;
for (const x of new Uint8Array([1, 2, 3])) { seen += x; }
console.log(seen, Object.prototype.toString.call(t), t[Symbol.toStringTag], new Uint8Array(2).constructor.name);
console.log(Uint8Array.BYTES_PER_ELEMENT, Float64Array.prototype.BYTES_PER_ELEMENT, Object.getPrototypeOf(Int8Array).name);
console.log(t instanceof Uint8Array, t instanceof Int8Array, Object.getPrototypeOf(Uint8Array.prototype) === Object.getPrototypeOf(Int8Array.prototype));

// Subclasses and species.
class Bytes extends Uint8Array { sum() { return this.reduce((s, x) => s + x, 0); } }
const by = new Bytes([1, 2, 3]);
console.log(by.sum(), by instanceof Bytes, by.map((x) => x + 1) instanceof Bytes, by.slice(1).sum(), by.subarray(2).sum());

// Buffers: slice, resize, transfer.
const r = new ArrayBuffer(4, { maxByteLength: 8 });
const tracking = new Uint8Array(r);
console.log(r.resizable, r.maxByteLength, tracking.length);
r.resize(6);
console.log(r.byteLength, tracking.length);
r.resize(2);
console.log(tracking.length);
try { r.resize(9); } catch (e) { console.log(e.name); }
const copy = new Uint8Array([1, 2, 3, 4]).buffer.slice(1, 3);
console.log(copy.byteLength, new Uint8Array(copy).join());
const moved = new Uint8Array([5, 6]);
const nb = moved.buffer.transfer();
console.log(moved.buffer.detached, moved.length, moved.byteLength, new Uint8Array(nb).join(), nb.byteLength);
try { moved.buffer.slice(0); } catch (e) { console.log(e.name); }
console.log(ArrayBuffer.isView(moved), ArrayBuffer.isView(nb), ArrayBuffer.isView(new DataView(nb)));
const sab = new SharedArrayBuffer(4);
console.log(sab.byteLength, Object.prototype.toString.call(sab), new Int32Array(sab).length);

// DataView.
const dv = new DataView(new ArrayBuffer(18), 2);
dv.setInt16(0, -2);
dv.setUint16(2, 0x1234, true);
dv.setFloat64(4, Math.PI);
dv.setBigInt64(4, -5n, true);
dv.setFloat32(12, 1.5);
console.log(dv.byteOffset, dv.byteLength, dv.getInt16(0), dv.getUint16(0), dv.getUint8(2), dv.getUint8(3));
console.log(dv.getBigInt64(4, true), dv.getBigUint64(4, true), dv.getFloat32(12), dv.getInt8(12));
dv.setFloat16(0, 0.5);
console.log(dv.getFloat16(0), dv.getUint16(0).toString(16));
try { dv.getInt32(14); } catch (e) { console.log(e.name, e.message); }

// Atomics.
const ia = new Int32Array(new SharedArrayBuffer(16));
console.log(Atomics.add(ia, 0, 5), Atomics.sub(ia, 0, 2), Atomics.load(ia, 0), Atomics.store(ia, 1, 7));
console.log(Atomics.exchange(ia, 1, 9), Atomics.compareExchange(ia, 1, 9, 11), Atomics.or(ia, 2, 6), Atomics.and(ia, 2, 3));
console.log(Atomics.xor(ia, 2, 1), ia.join(), Atomics.isLockFree(4), Atomics.notify(ia, 0, 1));

// Inspection.
console.log(new Uint8Array([1, 2, 3]), new Float64Array(0), new BigInt64Array([1n]));
console.log(new ArrayBuffer(3));
console.log([new Int16Array(2)], { t: new Uint8Array(1) });
console.log(new Uint8Array(30));
