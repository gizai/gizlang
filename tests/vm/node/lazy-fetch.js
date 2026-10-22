// fetch to a server of the same program, Node's lib started at the first fetch (undici's AbortSignal listeners call a
// computed super method).
const { createServer } = require("node:http");
const srv = createServer((req, res) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({path: req.url})); });
srv.listen(0, async () => {
  const r = await fetch(`http://127.0.0.1:${srv.address().port}/hi?x=1`);
  console.log(r.status, r.headers.get("content-type"), await r.json());
  srv.close();
});
