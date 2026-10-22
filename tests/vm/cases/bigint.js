// BigInt: literals, arithmetic, division toward zero, shifts, comparisons with numbers, conversions and errors.
const a = 2n ** 100n;
const b = -(3n ** 70n) + 12345n;
console.log(a, b, a + b, a - b, a * b, -a, typeof a);
console.log(a / 7n, a % 7n, b / 7n, b % 7n, b / -1000000007n, b % -1000000007n);
console.log(a & b, a | b, a ^ b, ~a, (1n << 200n) | 1n, -(2n ** 70n) >> 5n, 5n << -1n);
console.log(1n < 2, 2n > 1.5, 10n == 10, 10n === 10, 10n == "10", 2n ** 64n > 1e19, 0n == false, [1n, 2n].includes(2n));
console.log(BigInt(123), BigInt("0x1f"), BigInt(" -42 "), BigInt(true), BigInt.asIntN(8, 255n), BigInt.asUintN(8, -1n), BigInt.asIntN(64, 2n ** 63n));
console.log(String(2n ** 70n), (255n).toString(16), (2n ** 64n).toLocaleString(), Number(2n ** 60n), 0x1fn, 1_000_000n, `${-5n}`);
let x = 1n;
for (let i = 1n; i <= 25n; i++) { x *= i; }
console.log(x, x.toString(36), [3n, 1n, 2n].sort(), new Map([[1n, "one"]]).get(1n), new Set([1n, 1n, 2n]).size);
for (const bad of [() => 1n + 1, () => BigInt(1.5), () => BigInt("x"), () => 1n / 0n, () => +1n, () => JSON.stringify({ a: 1n }), () => 1n >>> 1n, () => new BigInt(1)]) {
    try { bad(); } catch (e) { console.log(e.name + ": " + e.message); }
}
