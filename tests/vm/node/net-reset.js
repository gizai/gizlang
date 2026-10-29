// socket.resetAndDestroy(): the peer sees a reset (ECONNRESET), not the end of the stream (ws: "does not re-emit
// net.Socket errors").
const net = require('net');

const server = net.createServer((socket) => {
  socket.on('data', () => socket.resetAndDestroy());
});
server.listen(0, () => {
  const client = net.connect(server.address().port, () => client.write('hi'));
  client.on('error', (e) => console.log('error', e.code));
  client.on('end', () => console.log('end'));
  client.on('close', (hadError) => {
    console.log('close', hadError);
    server.close();
  });
});
