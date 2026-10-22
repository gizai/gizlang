function make(n) { const out = []; for (let i = 0; i < n; i++) out.push({ id: i, name: "item" + i, tags: ["a", "b", String(i % 7)], price: i * 1.25, ok: i % 3 === 0, nested: { x: i, y: [i, i + 1] } }); return out; }
const data = make(2000); let total = 0;
for (let r = 0; r < 60; r++) { const s = JSON.stringify(data); const back = JSON.parse(s); total += s.length + back.length + back[r].nested.y[1]; }
console.log(total);
