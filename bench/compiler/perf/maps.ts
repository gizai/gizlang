const ints = new Map(); for (let i = 0; i < 1000000; i++) ints.set(i * 7, i);
let hits = 0; for (let i = 0; i < 2000000; i++) if (ints.has(i)) hits++;
const words = new Map(); for (let i = 0; i < 300000; i++) words.set("w" + (i % 100000), i);
let sum = 0; for (let i = 0; i < 100000; i++) sum += words.get("w" + i) ?? 0;
console.log(hits + sum + words.size);
