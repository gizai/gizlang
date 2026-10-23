// The length and the code points of strings with non-ASCII text after runs of ASCII, made by concatenation.
const parts = ["abcdefgh", "é", "abcdefghijklmnop", "😀", "x", "ü", "12345678", "ࠀ"];
let s = "";
for (const p of parts) { s += p; console.log(s.length, [...s].length, s.codePointAt(s.length - 1)); }
const m = new Map();
for (let i = 0; i < 1000; i++) m.set("key-" + i + "-ascii-tail", i);
console.log(m.get("key-999-ascii-tail"), m.get("key-0-ascii-tail"), m.size);
