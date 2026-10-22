let total = 0;
for (let r = 0; r < 40; r++) {
  const m = new Map(); const s = new Set();
  for (let i = 0; i < 20000; i++) { const k = "k" + (i % 5000); m.set(k, (m.get(k) || 0) + i); s.add(i % 3000); }
  const arr = [...m.values()].map(v => v * 2).filter(v => v % 3 !== 0).sort((a, b) => b - a);
  total += arr.reduce((a, b) => a + b, 0) % 1000003 + s.size + arr.length;
  const o = {}; for (let i = 0; i < 2000; i++) o["p" + i] = i; total += Object.keys(o).length;
}
console.log(total);
