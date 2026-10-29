// fs.openAsBlob reads its file when the blob is read, a slice reads its span, and a read after the file changed fails
// with NotReadableError.
const fs = require('fs');
const os = require('os');
const path = require('path');

const file = path.join(os.tmpdir(), `gizlang-blob-${process.pid}.txt`);
fs.writeFileSync(file, 'hello blob '.repeat(10000));

(async () => {
  const blob = await fs.openAsBlob(file);
  console.log(blob.size, (await blob.text()).slice(0, 16));
  console.log(JSON.stringify(await blob.slice(6, 10).text()));
  const chunks = [];
  for await (const chunk of blob.stream()) chunks.push(chunk.length);
  console.log(chunks.reduce((a, b) => a + b, 0));
  console.log((await new Blob(['<', blob.slice(0, 5), '>']).text()));
  fs.writeFileSync(file, 'short');
  try {
    await blob.arrayBuffer();
    console.log('read');
  } catch (e) {
    console.log(e.name, e.message);
  }
  fs.unlinkSync(file);
})();
