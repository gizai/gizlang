// Array methods with callbacks over records, as data code writes them: map, filter, reduce, forEach, find, some.
function run(rows) {
  let total = 0;
  for (let r = 0; r < 400; r++) {
    const priced = rows.map(o => ({ id: o.id, cost: o.qty * o.price }));
    const big = priced.filter(o => o.cost > 500);
    total += big.reduce((s, o) => s + o.cost, 0) % 100003;
    rows.forEach(o => { if (o.qty % 7 === 0) total += 1; });
    const hit = priced.find(o => o.id === r * 3);
    if (hit !== undefined && priced.some(o => o.cost === hit.cost + 1)) total += 2;
  }
  return total;
}
const rows = Array.from({ length: 5000 }, (_, i) => ({ id: i, qty: i % 97, price: (i * 31) % 50 }));
console.log(run(rows));
