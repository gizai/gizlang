// node ssr.js svelte|solid: after `vite build` and `vite build --ssr
// src/server.*`, writes DIR/dist/ssr.html, the page with 1,000 rows rendered
// ahead of time (static, so serving it costs the server nothing) and the rows
// as JSON for the hydration that makes it interactive.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { labels } from "./labels.js";
const dir = process.argv[2];
const built = readdirSync(`${dir}/dist-ssr`).find((f) => f.startsWith("server"));
const { page } = await import(`./${dir}/dist-ssr/${built}`);
const rows = labels(1000);
const { head, body } = page(rows);
const json = JSON.stringify(rows).replace(/</g, "\\u003c");
const html = readFileSync(`${dir}/dist/index.html`, "utf8")
  .replace("</head>", `${head}</head>`)
  .replace('<div id="main"></div>', `<div id="main">${body}</div><script type="application/json" id="rows">${json}</script>`);
writeFileSync(`${dir}/dist/ssr.html`, html);
console.log(`${dir}/dist/ssr.html ${html.length} bytes`);
