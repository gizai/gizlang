// server.close() ends the idle keep-alive connections (ConnectionsList.idle), so its callback runs, and spares a
// connection whose request is still open.
const http = require('http');

const server = http.createServer((req, res) => {
  if (req.url === '/slow') {
    server.close(() => console.log('closed'));
    setTimeout(() => res.end('slow'), 50);
    return;
  }
  res.end('fast');
});
server.listen(0, () => {
  const port = server.address().port;
  http.get(`http://localhost:${port}/`, (res) => {
    res.setEncoding('utf8');
    let body = '';
    res.on('data', (c) => { body += c; });
    res.on('end', () => {
      console.log('first', res.headers.connection, body);
      const agent = new http.Agent({ keepAlive: true });
      http.get({ host: 'localhost', port, path: '/slow', agent }, (res2) => {
        let slow = '';
        res2.on('data', (c) => { slow += c; });
        res2.on('end', () => { console.log('slow', slow); agent.destroy(); });
      });
    });
  });
});
