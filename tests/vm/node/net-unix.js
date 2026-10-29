// A server and a client on a Unix socket path (pipe_wrap bind, listen and connect), and an http server on one.
const net = require('net');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');

const at = path.join(os.tmpdir(), `vm-net-unix-${process.pid}.sock`);
const server = net.createServer((socket) => {
  socket.on('data', (d) => socket.end(`echo ${d}`));
});
server.listen(at, () => {
  console.log('address is the path', server.address() === at);
  const client = net.connect(at, () => client.write('hi'));
  let got = '';
  client.on('data', (d) => { got += d; });
  client.on('end', () => {
    console.log('client got', got);
    server.close(() => {
      console.log('socket file removed', !fs.existsSync(at));
      web();
    });
  });
});

function web() {
  const web = http.createServer((req, res) => res.end(`hello ${req.url}`));
  web.listen(at, () => {
    http.get({ socketPath: at, path: '/x' }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        console.log('http', res.statusCode, body);
        web.close(() => console.log('closed'));
      });
    });
  });
}
