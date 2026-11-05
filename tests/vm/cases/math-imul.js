// Math.imul multiplies the low 32 bits of each operand, wraps and sign-extends: it never overflows.
console.log(Math.imul(0x7fffffff, 2), Math.imul(-1, 8), Math.imul(-5, -12), Math.imul(0xffffffff, 5));
console.log(Math.imul(0x80000000, -1), Math.imul(2147483648.5, 2), Math.imul(3, 4), Math.imul(NaN, 2));
