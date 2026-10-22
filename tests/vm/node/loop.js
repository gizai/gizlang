// Node's lib on the VM: require of builtins, ticks, microtasks, immediates, timers and file reads in order.
const fs = require('fs');
const path = require('node:path');
const os = require('os');
console.log(path.join('/a', 'b', '../c'), typeof fs.readFileSync, os.EOL === '\n');
process.on('exit', (code) => console.log('exit', code));
setImmediate(() => {
  console.log('immediate');
  fs.readFile(__filename, 'utf8', (err, text) => {
    console.log('read', err, text.startsWith('// Node'));
    setTimeout(() => console.log('timer 20'), 20);
  });
});
process.nextTick(() => console.log('tick'));
Promise.resolve().then(() => console.log('micro'));
console.log('sync');
