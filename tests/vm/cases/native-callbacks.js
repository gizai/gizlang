// Callbacks a native calls (map, reduce, sort, replace, Array.from): argument counts against parameter counts,
// defaults, this, a throw, and recursion through them, once the callback is compiled.
function run(round) {
    const xs = [3, 1, 2];
    const out = [];
    out.push(xs.map((x) => x * 2).join());
    out.push(xs.map((x, i, a) => `${x}${i}${a.length}`).join());
    out.push(xs.map((x, i, a, extra) => String(extra)).join());
    out.push(xs.map((x, y = 7) => x + y).join());
    out.push(xs.reduce((acc, x) => acc + x, 0));
    out.push(xs.reduceRight((acc, x, i) => acc + x * i, ""));
    out.push([...xs].sort((a, b) => b - a).join());
    out.push("a1b2".replace(/\d/g, (d) => d * 3));
    out.push(Array.from({ length: 3 }, (_, i) => i * i).join());
    out.push(xs.filter(function () { return this.keep; }, { keep: true }).length);
    out.push(xs.map(function () { return typeof this; }).join());
    try { xs.forEach((x) => { if (x === 1) { throw new Error(`stop ${round}`); } }); } catch (e) { out.push(e.message); }
    return out.join(" | ");
}
for (let r = 0; r < 300; r++) { const line = run(r); if (r === 0 || r === 299) { console.log(line); } }
function depth(n) { return n === 0 ? 0 : [n].map((k) => depth(k - 1) + 1)[0]; }
console.log(depth(200));
try { (function down() { [0].forEach(down); })(); } catch (e) { console.log(e.name); }
