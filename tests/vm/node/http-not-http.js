// A peer that is no HTTP server: its first bytes fail the response at once (HPE_INVALID_CONSTANT), as llhttp fails them.
const net = require('net');
const http = require('http');
const server = net.createServer((socket) => {
  socket.on('end', () => socket.end());
  socket.resume();
  socket.write(Buffer.from('foo\r\n'));
});
server.listen(0, () => {
  const req = http.get({ port: server.address().port, headers: { Connection: 'Upgrade', Upgrade: 'websocket' } });
  req.on('error', (err) => {
    console.log('error', err.code);
    req.destroy();
    req.on('close', () => { console.log('req close'); server.close(() => console.log('server closed')); });
  });
  req.on('close', () => console.log('close event'));
});
