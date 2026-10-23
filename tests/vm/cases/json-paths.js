// JSON.parse and JSON.stringify on the plain-object and in-place text paths, and the cases they leave.
const text = ' { "a" : 1, "b\\u0041": [-0, 0, -12, 12345678901234, 123456789012345, 1.5, 1e3, -2E-2],'
  + ' "c": "x\\ny\\"z\\u00e9\\ud83d\\ude00", "__proto__": {"k": null}, "2": true, "10": false, "": "" } ';
const o = JSON.parse(text);
console.log(Object.keys(o), Object.is(o.bA[0], -0), o.bA.slice(1), o.c, Object.getPrototypeOf(o) === Object.prototype);
console.log(JSON.stringify(o));
console.log(JSON.stringify(JSON.parse('[1,2,{"x":"\\u2028"}]')), JSON.parse('"plain é"'), JSON.parse(' 7 '));
for (const bad of ['{"a":1,}', '[1 2]', '{"a" 1}', '"open', 'tru', '-', '{"a":1} x', '']) {
  try { JSON.parse(bad); console.log("ok?", bad); } catch (e) { console.log(e.name); }
}
// Objects the fast stringify path does not take, or must notice changing.
const getter = { a: 1, get b() { this.c = 3; return 2; }, d: 4 };
const hidden = Object.defineProperty({ a: 1 }, "h", { value: 2, enumerable: false });
const sym = { [Symbol("s")]: 1, a: undefined, f() {}, n: NaN, i: Infinity, z: 0 };
class P { constructor() { this.x = 1; } get y() { return 2; } }
const bare = Object.create(null); bare.q = [1, { r: "s" }];
const changing = { a: { toJSON() { delete changing.b; changing.e = 5; return "A"; } }, b: 1, c: 2 };
const withJson = { toJSON() { return { t: 1 }; } };
const idx = { b: 1, 1: "one", 0: "zero", a: 2 };
console.log(JSON.stringify([getter, hidden, sym, new P(), bare, changing, withJson, idx]));
console.log(JSON.stringify({ deep: { x: [1, "2", { y: null }] }, date: new Date(0) }, null, 2));
let s = 0;
for (let r = 0; r < 300; r++) {
  const back = JSON.parse(JSON.stringify({ id: r, name: "n" + r, tags: ["a", String(r % 3)], p: r * 0.5, ok: r % 2 === 0 }));
  s += back.id + back.name.length + back.tags.length + back.p + (back.ok ? 1 : 0);
}
console.log(s);
