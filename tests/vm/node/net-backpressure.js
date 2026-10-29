'use strict';
// A peer that reads nothing fills the socket buffer: then writes wait in the stream (writableLength) instead of
// blocking the loop, and they all arrive, with the end after them, once the peer reads.
const net = require('net');

let sent = 0;
let received = 0;
let left = 2;
function done() {
  left -= 1;
  if (left === 0) { console.log('received all', received === sent); server.close(); }
}
const server = net.createServer((socket) => {
  socket.pause();
  socket.on('data', (data) => { received += data.length; });
  socket.on('end', done);
  setTimeout(() => socket.resume(), 50);
});
server.listen(0, '127.0.0.1', () => {
  const client = net.connect(server.address().port, '127.0.0.1', () => {
    let n = 0;
    while (client.writableLength === 0 && n < 100000) {
      client.write(Buffer.alloc(1024));
      sent += 1024;
      n += 1;
    }
    console.log('queued', client.writableLength > 0, n < 100000);
    client.end(done);
  });
});
