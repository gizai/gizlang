// TLS on the VM (tls_wrap over vok/tls): an https server with a self-signed certificate, and clients that do not
// reject it, reject it, and trust it as their ca.
const https = require('https');
const tls = require('tls');

const key = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgNR3JE25Bq9/4oOvY
3/IZ8nHYYuTNN3NgrsoNYBktUD+hRANCAARxtYcxlVH+KeLYH9tRAxR4mEueGYhZ
xUq8TLPOtyK3PHlRzPT0dUNy3u5cc7lupKRZU1ORSSzkWZRzZmcE+wyi
-----END PRIVATE KEY-----`;
const cert = `-----BEGIN CERTIFICATE-----
MIIBwTCCAWegAwIBAgIUC2sDUi7ooBiumo1P8rmuvLj4jFYwCgYIKoZIzj0EAwIw
JzESMBAGA1UEAwwJbG9jYWxob3N0MREwDwYDVQQKDAhWb2sgdGVzdDAgFw0yNjEy
MTkwNzI4MDlaGA8yMTI2MTEyNTA3MjgwOVowJzESMBAGA1UEAwwJbG9jYWxob3N0
MREwDwYDVQQKDAhWb2sgdGVzdDBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABHG1
hzGVUf4p4tgf21EDFHiYS54ZiFnFSrxMs863Irc8eVHM9PR1Q3Le7lxzuW6kpFlT
U5FJLORZlHNmZwT7DKKjbzBtMB0GA1UdDgQWBBQEJ1DiXleIvz9D1EQQZMcafF5R
ZjAfBgNVHSMEGDAWgBQEJ1DiXleIvz9D1EQQZMcafF5RZjAPBgNVHRMBAf8EBTAD
AQH/MBoGA1UdEQQTMBGCCWxvY2FsaG9zdIcEfwAAATAKBggqhkjOPQQDAgNIADBF
AiEA6jn9O4ZVNx+1Q1TrDt6TO8mB5ABPl+SKdAWe0P4O0VkCIFPr9ycilmnXDZuD
9nzTJodge1hMSRtk2QoJSqigpK6A
-----END CERTIFICATE-----
`;

const server = https.createServer({ key, cert }, (req, res) => {
  res.end(`hello ${req.url} over ${req.socket.getProtocol()}`);
});
server.listen(0, async () => {
  const port = server.address().port;
  const get = (options) => new Promise((resolve) => {
    https.get({ host: 'localhost', port, path: '/x', agent: false, ...options }, (res) => {
      const authorized = res.socket.authorized;
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve(`${res.statusCode} ${body} authorized ${authorized}`));
    }).on('error', (e) => resolve(`error ${e.code}`));
  });
  console.log(await get({ rejectUnauthorized: false }));
  console.log(await get({}));
  console.log(await get({ ca: cert }));
  console.log(await get({ host: '127.0.0.1', ca: cert }));
  const socket = tls.connect({ port, host: 'localhost', ca: cert }, () => {
    const peer = socket.getPeerCertificate();
    console.log(peer.subject.CN, peer.subject.O, peer.subjectaltname, socket.authorized, peer.raw.length > 0);
    socket.end();
    server.close(() => console.log('closed'));
  });
});
