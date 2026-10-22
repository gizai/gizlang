// Node's net and http over the VM's network bindings (vm/node/net.giz): a TCP server that echoes, a client of it, an HTTP
// server that two pipelined requests in one write reach, and http.get against it.
const net = require('net');
const http = require('http');

let count = 0;
const web = http.createServer((req, res) => {
  count += 1;
  res.setHeader('x-count', String(count));
  res.end(req.method + ' ' + req.url);
});

function pipelined(port, done) {
  const socket = net.connect(port, '127.0.0.1', () => {
    const request = (path) => 'GET ' + path + ' HTTP/1.1\r\nHost: x\r\n\r\n';
    socket.write(request('/one') + request('/two').slice(0, 10));
    setTimeout(() => socket.write(request('/two').slice(10)), 20);
  });
  let text = '';
  socket.on('data', (chunk) => {
    text += chunk;
    if (text.split('HTTP/1.1 200 OK').length === 3 && text.endsWith('GET /two')) { socket.end(); }
  });
  socket.on('close', () => {
    console.log('pipelined', text.split('HTTP/1.1 200 OK').length - 1, text.match(/GET \/(one|two)/g).join(' | '));
    done();
  });
}

function fetched(port, done) {
  http.get({ port: port, host: '127.0.0.1', path: '/three' }, (res) => {
    let body = '';
    res.on('data', (chunk) => { body += chunk; });
    res.on('end', () => {
      console.log('get', res.statusCode, res.headers['x-count'], body);
      done();
    });
  });
}

const echo = net.createServer((socket) => {
  socket.on('data', (data) => socket.write(data.toString().toUpperCase()));
  socket.on('end', () => socket.end());
});
echo.listen(0, '127.0.0.1', () => {
  const client = net.connect(echo.address().port, '127.0.0.1', () => {
    client.write('hello ');
    client.write('world');
  });
  let got = '';
  client.on('data', (data) => {
    got += data;
    if (got.length === 11) { client.end(); }
  });
  client.on('close', () => {
    console.log('echo', got);
    echo.close();
    web.listen(0, '127.0.0.1', () => {
      const port = web.address().port;
      pipelined(port, () => fetched(port, () => { web.close(); console.log('done', count); }));
    });
  });
});
