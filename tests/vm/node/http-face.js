// node:http's face (vm/node/http.giz): each exchange goes over a raw socket, and the response bytes (less the Date
// value) must be Node's own, for plain responses, writeHead forms, chunked writes, HEAD, 204, HTTP/1.0, Connection:
// close, pipelining, bodies read as streams, Express's prototype swap, events, errors and an upgrade.
const http = require('http');
const net = require('net');

const app = Object.create(http.ServerResponse.prototype);
app.hello = function () { return this.end('swapped'); };
const reqProto = Object.create(http.IncomingMessage.prototype);

const server = http.createServer((req, res) => {
  const url = req.url;
  if (url === '/plain') { res.setHeader('Content-Type', 'text/plain'); res.end('Hello World!'); }
  else if (url === '/empty') res.end();
  else if (url === '/head-obj') { res.writeHead(201, { 'X-A': '1', 'x-b': [2, 3] }); res.end('made'); }
  else if (url === '/head-arr') { res.writeHead(202, 'Fine', ['X-C', 'c', 'X-C', 'd']); res.end(); }
  else if (url === '/head-pairs') { res.writeHead(200, [['X-D', 'd'], ['X-E', 'e']]); res.end('p'); }
  else if (url === '/chunked') { res.write('ab'); res.write(Buffer.from('cde')); res.end('f'); }
  else if (url === '/length') { res.setHeader('Content-Length', '3'); res.write('a'); res.end('bc'); }
  else if (url === '/nocontent') { res.statusCode = 204; res.end(); }
  else if (url === '/close') { res.setHeader('Connection', 'close'); res.end('bye'); }
  else if (url === '/date') { res.sendDate = false; res.end('no date'); }
  else if (url === '/latin1') { res.end('caf' + String.fromCharCode(233), 'latin1'); }
  else if (url === '/utf8') { res.end('caf' + String.fromCharCode(233)); }
  else if (url === '/echo') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (d) => { body += d; });
    req.on('end', () => { res.end(req.method + ' ' + req.headers['content-length'] + ' ' + body); });
  }
  else if (url === '/late-read') {
    setTimeout(() => {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => res.end('late ' + body));
    }, 10);
  }
  else if (url === '/pipe') { res.setHeader('x-pipe', 'yes'); req.pipe(res); }
  else if (url === '/swap') {
    Object.setPrototypeOf(res, app);
    Object.setPrototypeOf(req, reqProto);
    console.log('swap', req instanceof http.IncomingMessage, res instanceof http.ServerResponse, req.method);
    res.hello();
  }
  else if (url === '/events') {
    res.on('finish', () => console.log('event finish', res.writableEnded, res.writableFinished));
    res.on('close', () => console.log('event close', res.destroyed));
    req.on('close', () => console.log('event req close'));
    res.end('events', () => console.log('event end callback'));
  }
  else if (url === '/state') {
    const before = [res.headersSent, res.writableEnded, res.finished, res.statusCode, req.complete];
    res.setHeader('x-state', 's');
    res.writeHead(200);
    let threw = '';
    try { res.setHeader('x', 'y'); } catch (e) { threw = e.code; }
    res.end('state');
    console.log('state', JSON.stringify(before), res.headersSent, res.writableEnded, threw,
                JSON.stringify(res.getHeaders()), req.httpVersion, typeof req.headers, req.rawHeaders.length);
    res.on('error', (err) => console.log('error event', err.code));
    res.write('more', (err) => console.log('write after end', err && err.code));
  }
  else if (url === '/headers') {
    res.end(JSON.stringify(req.headers) + ' ' + JSON.stringify(req.rawHeaders.map((h, i) => i % 2 ? h : h.toLowerCase())));
  }
  else res.end('?' + url);
});
server.on('upgrade', (req, socket, head) => {
  socket.write('HTTP/1.1 101 Switching Protocols' + '\r\n' + 'Upgrade: x' + '\r\n\r\n');
  socket.on('data', (d) => { socket.end('echo ' + d); });
});

// The complete final responses at the start of TEXT (100 Continue is not one). A response with Connection: close is
// complete only when the server closes the connection.
function responses(text) {
  let count = 0;
  let at = 0;
  for (;;) {
    const end = text.indexOf('\r\n\r\n', at);
    if (end < 0) return count;
    const head = text.slice(at, end).toLowerCase();
    let body = end + 4;
    if (/^http\/1\.\d 100 /.test(head)) { at = body; continue; }
    if (/\r\nconnection: close/.test(head)) return count;
    const length = /\r\ncontent-length: (\d+)/.exec(head);
    if (/\r\ntransfer-encoding: chunked/.test(head)) {
      for (;;) {
        const line = text.indexOf('\r\n', body);
        if (line < 0) return count;
        const size = parseInt(text.slice(body, line), 16);
        if (text.length < line + 2 + size + 2) return count;
        body = line + 2 + size + 2;
        if (size === 0) break;
      }
    } else if (length) {
      body += Number(length[1]);
      if (text.length < body) return count;
    }
    count++;
    at = body;
  }
}
// Sends TEXT on a new connection; calls DONE with what came back when the server closes it, or (open) when a complete
// response to each request in TEXT came. The time limit only ends a run that hangs: a slow machine is no failure.
function exchange(port, text, done) {
  const socket = net.connect(port, '127.0.0.1', () => socket.write(text));
  const wanted = text.split(/ HTTP\/1\.[01]\r\n/).length - 1;
  let got = '';
  let ended = false;
  const finish = (how) => {
    if (ended) return;
    ended = true;
    clearTimeout(limit);
    socket.destroy();
    done(got.replace(/Date: [^\r]*\r\n/g, 'Date: X\r\n'), how);
  };
  socket.on('data', (d) => {
    got += d.toString('latin1');
    if (responses(got) >= wanted) finish('open');
  });
  socket.on('end', () => finish('closed'));
  socket.on('error', () => finish('error'));
  const limit = setTimeout(() => finish('timed out'), 20000);
}
const get = (path, extra) => 'GET ' + path + ' HTTP/1.1\r\nHost: x\r\n' + (extra || '') + '\r\n';

const cases = [
  ['reset', get('/plain') + get('/plain')],
  ['plain', get('/plain')],
  ['empty', get('/empty')],
  ['head-obj', get('/head-obj')],
  ['head-arr', get('/head-arr')],
  ['head-pairs', get('/head-pairs')],
  ['chunked', get('/chunked')],
  ['length', get('/length')],
  ['HEAD', 'HEAD /plain HTTP/1.1\r\nHost: x\r\n\r\n'],
  ['HEAD chunked', 'HEAD /chunked HTTP/1.1\r\nHost: x\r\n\r\n'],
  ['204', get('/nocontent')],
  ['close', get('/close')],
  ['client close', get('/plain', 'Connection: close\r\n')],
  ['date', get('/date')],
  ['latin1', get('/latin1')],
  ['utf8', get('/utf8')],
  ['http/1.0', 'GET /plain HTTP/1.0\r\n\r\n'],
  ['http/1.0 keep-alive', 'GET /plain HTTP/1.0\r\nConnection: keep-alive\r\n\r\n'],
  ['http/1.0 chunked', 'GET /chunked HTTP/1.0\r\n\r\n'],
  ['no host', 'GET /plain HTTP/1.1\r\n\r\n'],
  ['pipelined', get('/plain') + get('/chunked') + get('/head-obj')],
  ['post', 'POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: 5\r\n\r\nhello'],
  ['post chunked', 'POST /echo HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n3\r\nabc\r\n2\r\nde\r\n0\r\n\r\n'],
  ['late read', 'POST /late-read HTTP/1.1\r\nHost: x\r\nContent-Length: 4\r\n\r\nlate'],
  ['pipe', 'POST /pipe HTTP/1.1\r\nHost: x\r\nContent-Length: 6\r\n\r\npiped!'],
  ['unread body', 'POST /plain HTTP/1.1\r\nHost: x\r\nContent-Length: 3\r\n\r\nxyz' + get('/empty')],
  ['swap', get('/swap')],
  ['events', get('/events')],
  ['state', get('/state')],
  ['headers', get('/headers', 'X-One: 1\r\nx-one: 2\r\nCookie: a\r\nCookie: b\r\n')],
  ['expect', 'POST /echo HTTP/1.1\r\nHost: x\r\nExpect: 100-continue\r\nContent-Length: 2\r\n\r\nok'],
  ['bad expect', 'POST /echo HTTP/1.1\r\nHost: x\r\nExpect: nothing\r\nContent-Length: 2\r\n\r\nok'],
  ['bad request', 'GET /plain HTTP/1.1\r\nHost x\r\n\r\n'],
  ['upgrade', 'GET /up HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n'],
];

server.listen(0, '127.0.0.1', () => {
  const port = server.address().port;
  let i = 0;
  const next = () => {
    if (i === cases.length) {
      server.close(() => console.log('server closed'));
      return;
    }
    const [label, text] = cases[i++];
    if (label === 'reset') {
      // The client resets the connection after its request: the server must live on.
      const s = net.connect(port, '127.0.0.1', () => {
        s.write(text);
        setTimeout(() => { s.resetAndDestroy(); console.log('== reset'); setTimeout(next, 50); }, 30);
      });
      s.on('error', () => {});
      return;
    }
    exchange(port, text, (got, how) => {
      console.log('== ' + label + ' (' + how + ')');
      console.log(JSON.stringify(got));
      if (label === 'upgrade') {
        const s = net.connect(port, '127.0.0.1', () => s.write(text));
        let seen = '';
        s.on('data', (d) => {
          seen += d;
          if (seen.endsWith('\r\n\r\n')) s.write('ping');
        });
        s.on('close', () => { console.log('upgrade echo', JSON.stringify(seen.slice(seen.indexOf('\r\n\r\n') + 4))); next(); });
        return;
      }
      next();
    });
  };
  next();
});
