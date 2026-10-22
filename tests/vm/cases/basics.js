// Numbers, strings, arrays and objects, and console.log's formats.
console.log(1 + 2, 7 / 2, 7 % 3, -7 % 3, 2 ** 10, 0.1 + 0.2, 1e21, 1 / 3, -0, 5 / 0, -5 / 0, 0 / 0);
console.log(10 >> 1, -10 >>> 28, 5 & 3, 5 | 3, 5 ^ 3, ~5, 1 << 31, 2 ** 53 + 1);
console.log("a" + 1, 1 + "a", "3" * "4", "10" / 4, true + 1, null + 1, undefined + 1, [] + [], [1, 2] + "");
console.log(typeof 1, typeof "s", typeof {}, typeof [], typeof null, typeof undefined, typeof function () {}, typeof true);
console.log(1 == "1", 1 === "1", null == undefined, null === undefined, NaN == NaN, "b" > "a", [1] == 1);
let s = "héllo wörld";
console.log(s.length, s.toUpperCase(), s.indexOf("w"), s.slice(1, 4), s.split(" "), s.charAt(1), s.charCodeAt(0));
console.log("abc".repeat(3), "x".padStart(4, "ab"), "  t  ".trim() + "|", "a-b-c".replaceAll("-", "+"), "abc".at(-1));
console.log([1, 2, 3].map(x => x * 2), [1, 2, 3, 4].filter(x => x % 2), [1, 2, 3].reduce((a, b) => a + b, 0));
console.log([3, 1, 2].sort(), [10, 9, 1].sort(), [10, 9, 1].sort((a, b) => a - b), [1, [2, [3, [4]]]].flat(2));
const a = [1, 2, 3];
a.push(4, 5);
console.log(a.length, a.pop(), a.shift(), a, a.indexOf(3), a.includes(4), a.join("-"), a.slice(-2), a.reverse());
const o = { x: 1, y: "two", z: [1, 2], nested: { deep: { deeper: { deepest: 1 } } } };
console.log(o, Object.keys(o), Object.values({ a: 1, b: 2 }), Object.entries({ a: 1 }));
o.w = undefined;
delete o.x;
console.log(o, "x" in o, "y" in o, o.missing);
console.log([undefined, null, true, 1.5, "s", [], {}], [, 1, , 2], new Array(3), [[1, [2, [3, [4]]]]]);
console.log(Array.from({ length: 3 }, (_, i) => i * i), Array.of(7, 8), Array.isArray([]), [..."abc"]);
console.log(Array.from({ length: 30 }, (_, i) => i * 1000));
console.log(Array.from({ length: 120 }, (_, i) => i));
console.log(String(123), Number("42"), Number("4x"), parseInt("ff", 16), parseInt("12px"), parseFloat("3.5e2x"), (255).toString(2));
console.log((3.14159).toFixed(2), (0.000001234).toString(), (123.456).toPrecision(4), (1e-7).toFixed(10), 1.005.toFixed(2));
console.log(Math.max(1, 5, 3), Math.min(), Math.floor(-1.5), Math.round(2.5), Math.round(-2.5), Math.abs(-3), Math.sqrt(16), Math.PI);
console.log(JSON.stringify({ a: [1, "x", null, true], b: { c: 1.5 } }), JSON.stringify([1, 2], null, 2), JSON.parse('{"k":[1,2,{"z":null}]}'));
let text = "";
for (let i = 0; i < 5; i++) { text += i; }
for (const k in { p: 1, q: 2 }) { text += k; }
for (const v of [7, 8]) { text += v; }
let n = 0;
while (n < 3) { n++; if (n === 2) { continue; } text += "w" + n; }
do { n--; } while (n > 0);
console.log(text, n);
label: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j === 1) { continue label; } if (i === 2) { break label; } console.log("ij", i, j); } }
const { x = 9, y, ...rest } = { y: 2, p: 3, q: 4 };
const [first, , third = 30, ...others] = [1, 2, undefined, 4, 5];
console.log(x, y, rest, first, third, others);
console.log(`template ${1 + 1} ${"s"} ${[1, 2]} ${{}}`, String.raw`a\nb`.length);
switch (3) { case 1: console.log("one"); break; case 3: console.log("three"); case 4: console.log("four"); break; default: console.log("dflt"); }
console.log(null ?? "d", 0 ?? "d", 0 || "d", 1 && "e", o?.nested?.deep, o?.nope?.deep, o.nope?.());
const m = new Map([[1, "a"], ["k", { v: 1 }]]);
m.set(NaN, "nan");
const st = new Set([1, 2, 2, 3]);
console.log(m, m.size, m.get("k"), m.has(NaN), st, st.has(2), [...st], [...m.keys()], new Map(), new Set());
for (const [k, v] of m) { console.log("entry", k, v); }
console.log([1, 2, 3].some(v => v > 2), [1, 2].every(v => v > 1), [5, 6].find(v => v > 5), [5, 6].findIndex(v => v > 9));
console.log("done");
