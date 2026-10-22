// Core modules through Node's lib: util, Buffer, crypto, zlib, events, URL, text coding, streams, child processes.
const util = require('util');
console.log(util.inspect({ a: 1, b: [1, 2, { c: 3 }], d: new Map([[1, 2]]), e: new Set([1]), f: /x/g, g: new Date(0) }, { depth: 4 }));
console.log(Buffer.from('héllo').toString('hex'), Buffer.from('aGk=', 'base64').toString());
console.log(require('crypto').createHash('sha256').update('abc').digest('hex'));
const zlib = require('zlib');
console.log(zlib.gunzipSync(zlib.gzipSync('hello zlib')).toString());
const { EventEmitter } = require('events');
const e = new EventEmitter();
e.on('x', (v) => console.log('got', v));
e.emit('x', 42);
console.log(new URL('https://a.b/c?d=1#e').searchParams.get('d'));
console.log(new TextDecoder().decode(new TextEncoder().encode('ok ✓')));
const { pipeline, Readable, Transform } = require('stream');
pipeline(
  Readable.from(['a', 'b', 'c']),
  new Transform({ transform(c, enc, cb) { cb(null, c.toString().toUpperCase()); } }),
  async function (src) { for await (const c of src) console.log('chunk', c.toString()); },
  (err) => console.log('pipeline done', err),
);
console.log(require('child_process').execSync('echo from-child').toString().trim());
