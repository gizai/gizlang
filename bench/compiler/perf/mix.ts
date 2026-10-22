// JavaScript has no fast u64: a 32-bit xorshift does the same amount of work.
let y = 2463534242 >>> 0, s = 0;
for (let i = 0; i < 300000000; i++) { y ^= y << 13; y >>>= 0; y ^= y >>> 17; y ^= y << 5; y >>>= 0; s = (s + (y & 1023)) >>> 0; }
console.log(s);
