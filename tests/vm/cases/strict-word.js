// === and !== against undefined, null, booleans and objects, and typeof against a literal, compare words in compiled
// code; numbers, strings and BigInts still compare by value.
const obj = {};
const values = [undefined, null, true, false, 0, -0, NaN, 1.5, "a", "a".repeat(1), obj, {}, 10n, () => 1, Symbol.iterator];
function test(v) {
  return [v === undefined, v !== null, v === true, v === false, v === obj, typeof v === "string", typeof v !== "object",
    typeof v === "function", v === 0, v === "a", v === 10n].map(Number).join("");
}
let out = [];
for (let r = 0; r < 3000; r++) for (const v of values) { const t = test(v); if (r === 2999) out.push(t); }
console.log(out.join(" "));
// An unboxed int constant (a char code) on either side.
function bom(s) { const c = s.charCodeAt(0); return c === 0xFEFF || 0xFEFF === c; }
let boms = 0;
for (let r = 0; r < 3000; r++) if (bom(r % 2 ? "﻿x" : "x")) boms++;
console.log("bom", boms);
