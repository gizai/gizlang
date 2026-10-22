// A map with many children (the root map of plain objects): the transition table is hashed by key and grows; the
// same key with other attributes is another child.
const objs = [];
for (let i = 0; i < 600; i++) { const o = {}; o["k" + (i % 300)] = i; o.common = i; objs.push(o); }
for (let i = 0; i < 50; i++) { const o = {}; Object.defineProperty(o, "k" + i, { value: i, enumerable: false }); objs.push(o); }
let sum = 0;
let keys = 0;
for (const o of objs) { for (const k in o) { keys++; } sum += o.common | 0; }
const a = {}; a.k7 = 1;
const b = {}; Object.defineProperty(b, "k7", { value: 2, writable: false, enumerable: true, configurable: true });
console.log(sum, keys, a.k7, b.k7, Object.keys(objs[0]).join(), Object.keys(objs[650 - 1]).length);
