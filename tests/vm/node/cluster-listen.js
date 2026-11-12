// A cluster's workers listen on one port and answer its connections: each worker is this program again, with its
// listening handle from the primary.
const cluster = require('cluster');
const http = require('http');
const port = 20000 + (Number(process.env.CLUSTER_PORT_SEED ?? process.pid) % 20000);

if (cluster.isPrimary) {
  let listening = 0;
  let served = 0;
  const workers = [cluster.fork({ CLUSTER_PORT_SEED: String(process.pid) }), cluster.fork({ CLUSTER_PORT_SEED: String(process.pid) })];
  const ask = () => http.get(`http://127.0.0.1:${port}/`, (res) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (c) => { body += c; });
    res.on('end', () => {
      if (body === 'ok') served++;
      if (served === 4) { console.log('served', served); for (const w of workers) w.kill(); }
      else ask();
    });
  });
  cluster.on('listening', () => { if (++listening === 2) { console.log('listening', listening); ask(); } });
  let gone = 0;
  cluster.on('exit', () => { if (++gone === 2) console.log('workers gone'); });
} else {
  http.createServer((req, res) => res.end('ok')).listen(port, '127.0.0.1');
}
