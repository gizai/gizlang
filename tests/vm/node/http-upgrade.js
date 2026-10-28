// A client upgrade: the server writes the 101 head and the first frames of the new protocol in one write. The bytes
// after the head are the 'upgrade' event's head, not a second HTTP head (a frame's NUL failed ws's tests).
const http = require('http');
const net = require('net');
const server = net.createServer((socket) => {
  socket.once('data', () => {
    socket.write(Buffer.concat([
      Buffer.from('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n'),
      Buffer.from([0x82, 0x02, 0x68, 0x69, 0x88, 0x00])
    ]));
  });
});
server.listen(0, () => {
  const request = http.get({
    port: server.address().port,
    headers: { Connection: 'Upgrade', Upgrade: 'websocket' }
  });
  request.on('upgrade', (response, socket, head) => {
    console.log(response.statusCode, [...head]);
    socket.destroy();
    server.close();
  });
  request.on('error', (error) => { console.log('error', error.message); server.close(); });
});
