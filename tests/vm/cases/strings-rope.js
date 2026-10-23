// Long concatenations are ropes: every string operation reads the same text as a flat string, and a surrogate pair
// split between two parts joins.
let s = "";
for (let i = 0; i < 3000; i++) s += String.fromCharCode(97 + (i % 26));
console.log("append", s.length, s.charCodeAt(2999), s.indexOf("xyz"), s.slice(100, 110), s.at(-1));
let p = "";
for (let i = 0; i < 500; i++) p = (i % 10) + p;
console.log("prepend", p.length, p.slice(0, 12), p.endsWith("3210"), p.lastIndexOf("98"));
const t = s + s;
console.log("equal", t === s.repeat(2), t.length, t.startsWith(s), t.toUpperCase().slice(0, 5));
const m = new Map([[s, 1]]);
const o = {};
o[t.slice(0, 3000)] = 7;
console.log("keys", m.get("".concat(s)), o[s], s in o);
const astral = "x".repeat(300) + "\uD83D";
const joined = astral + "\uDE00" + "y".repeat(300);
console.log("pair", joined.length, joined.codePointAt(300).toString(16), [...joined].length);
const json = "[" + Array.from({length: 300}, (_, i) => i).join(",").split(",").reduce((a, b) => a + "," + b) + "]";
console.log("json", JSON.parse(json).length, /(\d+),(\d+)\]$/.exec(json).slice(1).join(" "));
console.log("split", t.split("z").length, t.replace(/a/g, "").length, encodeURIComponent(s).length);
const parts = [];
for (let i = 0; i < 200; i++) parts.push(s.slice(i, i + 20));
console.log("join", parts.join("|").length, `${s}${p}`.length, s.trim().length, s.includes("zab"));
