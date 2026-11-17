// Bun + PostgreSQL reference for the TechEmpower DB tests: Bun.serve and Bun.SQL, as TechEmpower's
// Elysia [PostgreSQL] entry queries (find, findThenRand, bulkUpdate), without the framework.
import { SQL } from "bun";
const sql = new SQL({ url: process.env.DATABASE_URL, max: Number(process.env.POOL || "1") });
const rand = () => Math.ceil(Math.random() * 10000);
const count = (q: string | null) => Math.min(Math.max(+q! || 1, 1), 500);
const find = (id: number) => sql`SELECT id, randomnumber FROM world WHERE id = ${id}`.then((a: any) => ({ id: a[0].id, randomNumber: a[0].randomnumber }));
const json = { headers: { Server: "Bun", "Content-Type": "application/json" } };
const html = { headers: { Server: "Bun", "Content-Type": "text/html; charset=utf-8" } };
Bun.serve({
  port: Number(process.env.PORT || "8080"), reusePort: true,
  async fetch(req: Request) {
    const url = req.url; const start = url.indexOf("/", 8); const q = url.indexOf("?", start);
    const path = q < 0 ? url.slice(start) : url.slice(start, q);
    const query = q < 0 ? null : new URLSearchParams(url.slice(q)).get("queries");
    if (path === "/plaintext") return new Response("Hello, World!", { headers: { Server: "Bun" } });
    if (path === "/json") return new Response(JSON.stringify({ message: "Hello, World!" }), json);
    if (path === "/db") return new Response(JSON.stringify(await find(rand())), json);
    if (path === "/queries") { const n = count(query); const p = new Array(n); for (let i = 0; i < n; i++) p[i] = find(rand()); return new Response(JSON.stringify(await Promise.all(p)), json); }
    if (path === "/fortunes") {
      const rows: any[] = await sql`SELECT id, message FROM fortune`; const list = rows.map((r) => ({ id: r.id, message: r.message }));
      list.push({ id: 0, message: "Additional fortune added at request time." }); list.sort((a, b) => (a.message < b.message ? -1 : 1));
      let body = ""; for (const f of list) body += `<tr><td>${f.id}</td><td>${Bun.escapeHTML(f.message)}</td></tr>`;
      return new Response(`<!DOCTYPE html><html><head><title>Fortunes</title></head><body><table><tr><th>id</th><th>message</th></tr>${body}</table></body></html>`, html);
    }
    if (path === "/updates") {
      const n = count(query); const p = new Array(n); for (let i = 0; i < n; i++) p[i] = find(rand());
      const worlds: any[] = await Promise.all(p); for (const w of worlds) w.randomNumber = rand();
      const last = new Map<number, number>(); for (const w of worlds) last.set(w.id, w.randomNumber); const ids = [...last.keys()].sort((a, b) => a - b);
      // The same batched UPDATE as the Gizlang entry (Bun 1.3.6 cannot bind VALUES of arrays).
      let text = "UPDATE world SET randomnumber = CASE id"; const params: number[] = [];
      for (const id of ids) { text += " WHEN $" + (params.length + 1) + "::int THEN $" + (params.length + 2) + "::int"; params.push(id, last.get(id)!); }
      text += " END WHERE id IN (" + ids.map((_, i) => "$" + (2 * i + 1) + "::int").join(", ") + ")";
      await sql.unsafe(text, params);
      return new Response(JSON.stringify(worlds), json);
    }
    return new Response("", { status: 404 });
  },
});
