// A string and an int join in one new string: the digits before or after it, a sign, a text that is not ASCII, and a
// result long enough for a rope. The loop runs long enough for compiled code, whose helper takes the same path.
function join(n) {
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = "k" + i;
    const b = i + "k";
    const c = "é😀" + -i;
    total += a.length + b.length + c.length + (a === "k" + String(i) ? 1 : 0);
  }
  return total;
}
console.log(join(20000));
console.log("x" + 0, 0 + "x", "x" + -7, -7 + "x", "" + 12345, 12345 + "", "é" + 281474976710655, "😀" + -1);
const long = "a".repeat(300);
console.log((long + 42).length, (42 + long).slice(0, 4), (long + 42).slice(-4), ("é".repeat(200) + 7).length);
