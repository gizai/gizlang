const o = { a: 1, b: 2, c: 3 };
let s = 0;
for (let i = 0; i < 100000000; i++) { s = (s + o.a + o.b * i + o.c) % 1000003; }
console.log(s);
