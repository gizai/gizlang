// JSON.stringify and JSON.parse: escapes, lone surrogates, values with no JSON form, toJSON, indentation.
const text = 'a"b\\c\n\t\r\b\f\u0001 é 😀 \ud800 end';
console.log(JSON.stringify(text));
console.log(JSON.stringify({ a: undefined, b: 1, c: () => 1, d: [undefined, () => 2, Symbol("s")], e: "x" }));
console.log(JSON.stringify({ first: undefined }), JSON.stringify([]), JSON.stringify({}));
console.log(JSON.stringify({ when: { toJSON() { return "now"; } }, n: [1, 2.5, -0, NaN, Infinity] }));
console.log(JSON.stringify({ a: [1, { b: 2 }], c: "d" }, null, 2));
console.log(JSON.stringify({ a: [], b: {} }, null, "--"));
const back = JSON.parse(' { "k" : [true, false, null, -1.5e3, "x\\u00e9\\ud83d\\ude00\\n"], "__proto__": 1, "s": "plain" } ');
console.log(back.k, Object.keys(back), back.s.length);
for (const bad of ['{"a":1,}', '[1 2]', '"open', 'tru', '{"a" 1}', '']) {
    try { JSON.parse(bad); console.log("parsed", bad); } catch (e) { console.log(e.name); }
}
const big = []; for (let i = 0; i < 300; i++) big.push({ id: i, name: "n" + i, v: [i, null, true] });
const s = JSON.stringify(big); console.log(s.length, JSON.parse(s)[299].name, JSON.stringify(JSON.parse(s)) === s);
