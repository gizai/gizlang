// A number divides to a fraction on every host; Math.trunc drops it.
const total: number = 5;
const parts: number = 2;
console.log(total / parts);
console.log(Math.trunc(total / parts));
console.log(`${total * parts} items`);
// A number's bit operators are 32-bit on every host.
const word: number = 1;
console.log(word << 40, (0x811c9dc5 ^ 97) >>> 0, -5 >> 1, -5 >>> 28, ~7, 6 & 3, 6 | 3);
let h: number = 0x811c9dc5;
h ^= 99;
h = Math.imul(h, 0x01000193) >>> 0;
console.log(h.toString(16));
// A let divides as a const does, and a power of integers is a number: past 2^53 a sum rounds as a double.
let count: number = 5;
console.log(count / 2);
console.log(2 ** 53 + 1);
