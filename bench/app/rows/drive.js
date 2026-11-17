// node drive.js CHROME GIZLANG_URL WASM_URL RUNS: serves svelte/dist and
// solid/dist, starts CHROME headless with its DevTools protocol, and for each
// version (Gizlang at GIZLANG_URL, the same app with its rows in the browser
// on Wasm at WASM_URL, Svelte 5, Solid) on a desktop profile and on a
// phone profile (CPU 4x slower, 40 ms round trip) runs measure.js on the page
// and load.js on pages opened with 1,000 rows. Prints one JSON object:
// {profile: {version: {operations: {name: [dom, frame]}, load: {...}}}}.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";

const [chrome, gizlang, wasm, runsArg] = process.argv.slice(2);
const runs = +runsArg || 10;
const here = new URL(".", import.meta.url).pathname;
const script = (f) => readFileSync(join(here, f), "utf8").replace(/^\/\/.*\n/gm, "");

/** A static server for a dist folder, gzip like the Gizlang server. */
const serve = (root) => new Promise((resolve) => {
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
  const s = createServer((q, r) => {
    let p = decodeURIComponent(q.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const f = join(root, p);
    if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); r.end(); return; }
    let body = readFileSync(f);
    const h = { "content-type": types[extname(f)] || "application/octet-stream" };
    if (/gzip/.test(q.headers["accept-encoding"] || "")) { body = gzipSync(body); h["content-encoding"] = "gzip"; }
    r.writeHead(200, h); r.end(body);
  }).listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${s.address().port}`));
});

/** A DevTools protocol session on one page. */
async function open(port) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const waiting = new Map(); const events = [];
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) { const [ok, fail] = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? fail(new Error(msg.error.message)) : ok(msg.result); }
    else if (msg.method) { for (const e of events.splice(0)) e(msg); }
  });
  const send = (method, params = {}) => new Promise((ok, fail) => { waiting.set(++id, [ok, fail]); ws.send(JSON.stringify({ id, method, params })); });
  const loaded = () => new Promise((r) => { const w = (m) => { if (m.method === "Page.loadEventFired") r(); else events.push(w); }; events.push(w); });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send("Page.enable");
  return { send, loaded, evaluate, close: () => ws.close() };
}

const profiles = {
  desktop: { cpu: 1, latency: 0 },
  "phone (CPU 4x slower, 40 ms round trip)": { cpu: 4, latency: 40 },
};
const median = (v) => { v.sort((a, b) => a - b); return v[v.length >> 1]; };

const svelte = await serve(join(here, "svelte/dist"));
const solid = await serve(join(here, "solid/dist"));
const versions = {
  Gizlang: { page: `${gizlang}/`, loaded: `${gizlang}/?rows=1000` },
  "Gizlang Wasm": { page: `${wasm}/`, loaded: `${wasm}/?rows=1000` },
  "Svelte 5": { page: `${svelte}/`, loaded: `${svelte}/ssr.html` },
  Solid: { page: `${solid}/`, loaded: `${solid}/ssr.html` },
};
const profile = mkdtempSync(join(tmpdir(), "rows-chrome-"));
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
let port;
for (let i = 0; i < 100 && !port; i++) {
  await new Promise((r) => setTimeout(r, 100));
  try { port = +readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {}
}
const out = {};
try {
  for (const [name, p] of Object.entries(profiles)) {
    out[name] = {};
    for (const [version, urls] of Object.entries(versions)) {
      const page = await open(port);
      await page.send("Network.enable");
      await page.send("Network.setCacheDisabled", { cacheDisabled: false });
      await page.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
      await page.send("Network.emulateNetworkConditions", { offline: false, latency: p.latency, downloadThroughput: -1, uploadThroughput: -1 });
      const loads = [];
      for (let i = 0; i < runs + 1; i++) {
        const done = page.loaded();
        await page.send("Page.navigate", { url: urls.loaded });
        await done;
        await new Promise((r) => setTimeout(r, 300));
        const l = await page.evaluate(`(${script("load.js")})()`);
        if (l.rows !== 1000) throw new Error(`${version} showed ${l.rows} rows`);
        if (i > 0) loads.push(l);
      }
      const load = { fcp: median(loads.map((l) => l.fcp)), ready: median(loads.map((l) => l.ready)), html: loads[0].html, script: loads[0].script };
      const done = page.loaded();
      await page.send("Page.navigate", { url: urls.page });
      await done;
      const operations = await page.evaluate(`(${script("measure.js")})(${runs})`);
      out[name][version] = { operations, load };
      page.close();
    }
  }
} finally {
  browser.kill();
  await new Promise((r) => browser.on("exit", r));
  rmSync(profile, { recursive: true, force: true });
}
console.log(JSON.stringify(out));
process.exit(0);
