// A package.json "imports" map with an exact key and a pattern key ("#lib/*"): Node's resolver lists the keys, so a key
// that starts with "#" must be a plain key of the parsed object.
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imports-'));
fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'p', imports: { '#conf': './conf.js', '#lib/*': './lib/*.js' } }));
fs.mkdirSync(path.join(dir, 'lib'));
fs.writeFileSync(path.join(dir, 'conf.js'), 'module.exports = "conf";');
fs.writeFileSync(path.join(dir, 'lib', 'a.js'), 'module.exports = "lib a";');
fs.writeFileSync(path.join(dir, 'main.js'), 'module.exports = [require("#conf"), require("#lib/a")];');
console.log(require(path.join(dir, 'main.js')));
fs.rmSync(dir, { recursive: true });
