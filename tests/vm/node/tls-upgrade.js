// TLS over a socket that was read before: a proxy that peeks the first byte and hands the socket to a TLS server (ws's
// tests), and a STARTTLS upgrade of a socket whose reader waits for the next bytes (node-postgres's SSL request).
const net = require('net');
const tls = require('tls');

const key = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgNR3JE25Bq9/4oOvY
3/IZ8nHYYuTNN3NgrsoNYBktUD+hRANCAARxtYcxlVH+KeLYH9tRAxR4mEueGYhZ
xUq8TLPOtyK3PHlRzPT0dUNy3u5cc7lupKRZU1ORSSzkWZRzZmcE+wyi
-----END PRIVATE KEY-----`;
const cert = `-----BEGIN CERTIFICATE-----
MIIByjCCAW+gAwIBAgIUGgbgMg3bIuTr5aPJcIBZ2lQDSZkwCgYIKoZIzj0EAwIw
KzESMBAGA1UEAwwJbG9jYWxob3N0MRUwEwYDVQQKDAxHaXpsYW5nIHRlc3QwIBcN
MjYxMDI5MDA1OTE2WhgPMjEyNjEwMDUwMDU5MTZaMCsxEjAQBgNVBAMMCWxvY2Fs
aG9zdDEVMBMGA1UECgwMR2l6bGFuZyB0ZXN0MFkwEwYHKoZIzj0CAQYIKoZIzj0D
AQcDQgAEcbWHMZVR/ini2B/bUQMUeJhLnhmIWcVKvEyzzrcitzx5Ucz09HVDct7u
XHO5bqSkWVNTkUks5FmUc2ZnBPsMoqNvMG0wHQYDVR0OBBYEFAQnUOJeV4i/P0PU
RBBkxxp8XlFmMB8GA1UdIwQYMBaAFAQnUOJeV4i/P0PURBBkxxp8XlFmMA8GA1Ud
EwEB/wQFMAMBAf8wGgYDVR0RBBMwEYIJbG9jYWxob3N0hwR/AAABMAoGCCqGSM49
BAMCA0kAMEYCIQCsPKMQEcblDLu1vOWPKPoEtMpRV1Jt5LraftyYy2zIPQIhAKZm
eZyXr2HrPiC3NCV15I92A/8f1XQrqagcN0v+vqxL
-----END CERTIFICATE-----`;

const secure = tls.createServer({ key, cert }, (socket) => {
  socket.once('data', (d) => { socket.end(`secure ${d} over ${socket.getProtocol()}`); });
});
const proxy = net.createServer((socket) => {
  socket.once('readable', () => {
    const first = socket.read(1);
    socket.unshift(first);
    console.log('peeked', first[0] === 22 ? 'a TLS record' : 'plain text');
    secure.emit('connection', socket);
  });
});
// A STARTTLS server: a plain line, then TLS on the same socket.
const starttls = net.createServer((socket) => {
  socket.once('data', (line) => {
    console.log('server got', String(line).trim());
    socket.write('GO\n', () => {
      const upgraded = new tls.TLSSocket(socket, { isServer: true, key, cert });
      upgraded.once('data', (d) => upgraded.end(`upgraded ${d}`));
    });
  });
});

const read = (socket) => new Promise((resolve) => {
  let text = '';
  socket.on('data', (d) => { text += d; });
  socket.on('end', () => resolve(text));
});
proxy.listen(0, () => starttls.listen(0, async () => {
  const viaProxy = tls.connect({ port: proxy.address().port, ca: cert, servername: 'localhost' }, () => viaProxy.write('ping'));
  console.log(await read(viaProxy));
  const plain = net.connect(starttls.address().port, () => plain.write('STARTTLS\n'));
  plain.once('data', (d) => {
    console.log('client got', String(d).trim());
    const upgraded = tls.connect({ socket: plain, ca: cert, servername: 'localhost' }, () => upgraded.write('pong'));
    read(upgraded).then((text) => {
      console.log(text);
      proxy.close();
      starttls.close();
    });
  });
}));
