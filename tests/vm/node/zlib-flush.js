// A flushed inflate stream gives all of its input at once, and an error in its last bytes before the end (ws reads
// each permessage-deflate message so, and expects Z_DATA_ERROR for a bad one).
const zlib = require('zlib');
const message = zlib.deflateRawSync('hello hello hello', { flush: zlib.constants.Z_SYNC_FLUSH });
const inflate = zlib.createInflateRaw();
const chunks = [];
inflate.on('data', (d) => chunks.push(d));
inflate.write(message);
inflate.flush(() => {
  console.log(Buffer.concat(chunks).toString());
  const bad = zlib.createInflateRaw();
  bad.on('error', (e) => console.log(e.code, e.errno, e.message));
  bad.write(Buffer.from([0x22, 0xfa, 0xec, 0x78, 0x00, 0x00, 0xff, 0xff]));
  bad.flush(() => console.log('flushed'));
});
