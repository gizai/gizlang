// A module reached through a link is its real file, as Node resolves it: its requires resolve from the target's folder
// (node_modules/.bin/xo is a link to ../xo/dist/cli.js), and one file through two paths loads once.
const fs = require('fs');
const os = require('os');
const path = require('path');

// A module's __filename is its real path, and macOS's temporary folder /var is a link to /private/var.
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gizlang-link-')));
fs.mkdirSync(path.join(root, 'real'));
fs.mkdirSync(path.join(root, 'bin'));
fs.writeFileSync(path.join(root, 'real', 'helper.js'), 'module.exports = "helper";');
fs.writeFileSync(path.join(root, 'real', 'main.js'),
  'module.exports = { helper: require("./helper.js"), file: __filename, loads: (global.loads = (global.loads || 0) + 1) };');
fs.symlinkSync(path.join(root, 'real', 'main.js'), path.join(root, 'bin', 'main'));
const viaLink = require(path.join(root, 'bin', 'main'));
const direct = require(path.join(root, 'real', 'main.js'));
console.log(viaLink.helper, path.relative(root, viaLink.file), viaLink === direct, global.loads);
fs.rmSync(root, { recursive: true });
