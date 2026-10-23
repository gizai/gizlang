// JSON.stringify writes ints, floats and strings exactly, escaping only what JSON needs.
const vals = [0, -0, 7, -7, 42, -123456, 2 ** 47 - 1, -(2 ** 47), 2 ** 53, 1.5, -0.25, 1e21, NaN, Infinity];
console.log(JSON.stringify(vals));
console.log(JSON.stringify({ a: "plain text here", b: "quote \" and \\ slash", c: "tab\tnew\nline", d: "héllo wörld", e: "" }));
const rows = [];
for (let i = 0; i < 2000; i++) rows.push({ id: i - 1000, name: "item" + i, ok: i % 2 === 0 });
const s = JSON.stringify(rows);
console.log(s.length, s.slice(0, 80), JSON.parse(s)[1500].id);
