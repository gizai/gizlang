// Int ranges: loop values start bounded by guards on what they hold on entry, and a sum or a remainder that stays
// small needs no checks. Each call below breaks one assumption of the code the first call made.
function sumMod(start, n, k) {
  let s = start;
  for (let i = 0; i < n; i++) { s = (s + i * k) % 1000003; }
  return s;
}
console.log(sumMod(0, 300000, 7));
console.log(sumMod(-5, 300000, 7));
console.log(sumMod(2 ** 40, 300000, 7));
console.log(sumMod(3, 300000, 100000));
console.log(sumMod(0, 300000, -7));
let down = 0;
for (let i = 0; i < 200000; i++) { down = (down - i * 13) % 999983; }
console.log(down);
let q = 2 ** 45;
for (let i = 0; i < 200000; i++) { q = Math.floor(q / 3) + (q % 7) + i; }
console.log(q);
let neg = 0;
for (let i = 0; i < 200000; i++) { neg = (neg * 3 - i) % 1000; }
console.log(neg, Object.is(neg, -0));
