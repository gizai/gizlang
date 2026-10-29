// TLS on the VM (tls_wrap over gizlang:tls): an https server with a self-signed certificate, and clients that do not
// reject it, reject it, and trust it as their ca.
const https = require('https');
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
