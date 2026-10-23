// A property access compiled before it ran exits once; the next compile embeds it.
for (let r = 0; r < 3; r++) {
    const pts = [];
    for (let i = 0; i < 20000; i++) { pts.push({ x: i, y: i * 2 }); }
    let sum = 0;
    for (const p of pts) { sum += p.x + p.y; }
    const box = { v: 0 };
    for (let i = 0; i < 20000; i++) { box.v = box.v + 1; }
    console.log(sum, box.v);
}
// A site that never caches (a getter on a dictionary object) still runs after its one exit.
const d = {};
for (let i = 0; i < 40; i++) { d["k" + i] = i; }
delete d.k3;
let t = 0;
for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 5000; i++) { t += i; }
    for (let i = 0; i < 5000; i++) { t += d.k7; }
}
console.log(t);
