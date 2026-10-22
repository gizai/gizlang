// A data property redefined as an accessor (and back) after reads: each read site sees the new kind, in the
// interpreter and in compiled code.
const own = { w: 1 };
let sum = 0;
for (let r = 0; r < 3000; r++) {
  if (r === 1500) { Object.defineProperty(own, 'w', { get() { return 5; }, configurable: true }); }
  sum += own.w;
}
function rd(o) { return o.w; }
const other = { w: 2 };
for (let r = 0; r < 3000; r++) rd(other);
Object.defineProperty(other, 'w', { get() { return 7; }, configurable: true });
const before = rd(other);
Object.defineProperty(other, 'w', { value: 9, writable: true });
const viaSetter = { x: 1 };
for (let r = 0; r < 3000; r++) rd(viaSetter);
viaSetter.__defineGetter__('w', () => 11);
console.log(sum, before, rd(other), rd(viaSetter), rd({ w: 3 }));
