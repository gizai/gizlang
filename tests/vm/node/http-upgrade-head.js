// The bytes a client sends after an upgrade request's head, in the same write, are the 'upgrade' event's head (ws:
// "handles data passed along with the upgrade request").
const http = require('http');
const server = http.createServer();
server.on('upgrade', (req, socket, head) => {
  console.log('upgrade', req.headers.upgrade, Buffer.isBuffer(head), head.toString());
  socket.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: test\r\nConnection: Upgrade\r\n\r\n');
});
server.listen(0, '127.0.0.1', () => {
  const req = http.request({
    port: server.address().port,
    host: '127.0.0.1',
    headers: { Connection: 'Upgrade', Upgrade: 'test' }
  });
  req.on('upgrade', (res, socket) => {
    console.log('client', res.statusCode);
    socket.destroy();
    server.close();
  });
  req.write('first frame');
  req.end();
});
