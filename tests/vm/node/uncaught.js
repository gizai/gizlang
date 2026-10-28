// An error thrown in the main module, a tick, a timer, an immediate or a socket callback goes to 'uncaughtException',
// and the loop goes on: the timer after the one that threw runs in the same turn, before the immediate.
const net = require('net');
const next = {
  main() { process.nextTick(() => { throw new Error('tick'); }); },
  tick() {
    setTimeout(() => { throw new Error('timer'); }, 1);
    setTimeout(() => console.log('timer after'), 1);
  },
  timer() { setImmediate(() => { throw new Error('immediate'); }); },
  immediate() {
    const server = net.createServer((socket) => socket.end('hi'));
    server.listen(0, () => {
      const client = net.connect(server.address().port);
      client.on('data', () => {
        client.destroy();
        server.close();
        throw new Error('data');
      });
    });
  },
  data() {},
};
process.on('uncaughtException', (e) => {
  console.log('caught', e.message);
  next[e.message]();
});
process.on('exit', (code) => console.log('exit', code));
throw new Error('main');
