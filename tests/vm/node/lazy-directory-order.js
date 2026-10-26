// Node's scandir binding sorts names and keeps each dirent type beside its name.
const fs = require('fs');
const path = require('path');
const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'gizvm-readdir-'));
for (const name of ['zeta', '_first', 'Beta', 'alpha', 'éclair']) {
    if (name === 'Beta') fs.mkdirSync(path.join(dir, name));
    else fs.writeFileSync(path.join(dir, name), '');
}
console.log(fs.readdirSync(dir).join(','));
console.log(fs.readdirSync(dir, { encoding: 'buffer' }).map(name => name.toString()).join(','));
console.log(fs.readdirSync(dir, { withFileTypes: true }).map(entry => `${entry.name}:${entry.isDirectory()}`).join(','));
fs.readdir(dir, (error, names) => {
    if (error) throw error;
    console.log(names.join(','));
    fs.promises.readdir(dir).then(names => {
        console.log(names.join(','));
        fs.rmSync(dir, { recursive: true });
    });
});
