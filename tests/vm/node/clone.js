// structuredClone and v8.serialize: the values, their sharing and cycles, and what refuses.
const show = (v) => console.log(require('util').inspect(v, { depth: 6, showHidden: false }));
const shared = { s: 1 };
const o = { a: 1, b: 'two', c: [1, , 3], d: new Date(86400000), e: /x+/gi, f: new Map([[1, { z: 2 }], ['k', shared]]), g: new Set([1, 'a', shared]), h: 12345678901234567890n, i: -0, j: NaN, k: undefined, l: null, m: 'héllo ✓ 𝒳', n: shared };
o.self = o;
const c = structuredClone(o);
show(c);
console.log(c.self === c, c.n === c.f.get('k'), c.n === [...c.g][2], c !== o, Object.is(c.i, -0));
const buf = new Uint8Array([1, 2, 3, 4]).buffer;
const moved = structuredClone({ buf, view: new Uint16Array(buf, 2, 1) }, { transfer: [buf] });
console.log(buf.byteLength, moved.buf.byteLength, moved.view.constructor.name, moved.view.byteOffset, moved.view[0]);
const err = structuredClone(Object.assign(new RangeError('bad', { cause: 'why' }), { extra: 1 }));
console.log(err instanceof RangeError, err.message, err.cause, err.extra, typeof err.stack);
for (const bad of [Symbol('s'), new WeakMap(), new Promise(() => {})]) {
  try { structuredClone(bad); console.log('cloned?'); } catch (e) { console.log(e.name, e.message); }
}
const v8 = require('v8');
const bytes = v8.serialize({ x: [1, 2, { y: 'z' }], d: new Date(0), m: new Map([[1, 2]]), b: Buffer.from('hi') });
console.log(bytes.length, v8.deserialize(bytes));
console.log(v8.deserialize(v8.serialize('ünï'.repeat(3))), v8.deserialize(v8.serialize(2 ** 40)), v8.deserialize(v8.serialize([1.5, -7])));
