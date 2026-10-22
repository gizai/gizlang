// The shared arrays of Node's bindings have the element types Node gives them: BigInt stats are BigInt64, plain stats
// Float64 (an inode past 2^24 kept exactly), TextEncoder's encodeInto counts Uint32 (past 2048 kept exactly).
// And createRequire resolves a package through the modules binding (package.json reads).
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const big = fs.lstatSync('/', { bigint: true });
const plain = fs.lstatSync('/');
console.log(typeof big.mode, big.isDirectory(), Number(big.ino) === plain.ino, BigInt(plain.size) === big.size);
console.log(fs.realpathSync('/'));
const text = 'x'.repeat(3000);
const out = new Uint8Array(4000);
console.log(JSON.stringify(new TextEncoder().encodeInto(text, out)));
const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'gizvm-'));
fs.mkdirSync(path.join(dir, 'node_modules', 'pkg'), { recursive: true });
fs.writeFileSync(path.join(dir, 'node_modules', 'pkg', 'package.json'), '{"name":"pkg","main":"lib.js","exports":{".":"./lib.js"}}');
fs.writeFileSync(path.join(dir, 'node_modules', 'pkg', 'lib.js'), 'module.exports = "pkg loaded";');
fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"app","type":"commonjs"}');
console.log(createRequire(path.join(dir, 'main.js'))('pkg'));
fs.rmSync(dir, { recursive: true });
