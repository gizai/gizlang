// A page detects native classes by /\bclass\b/.test(class{}.toString()) (Polymer, youtube.com's elements).
console.log(/\bclass\b/.test(class{}.toString()), /\bclass\b/.test(class Named{}.toString()));
console.log(/\bclass\b/.test(function f(){}.toString()), typeof class{}.toString());
// A function gives its source text, comments kept: a page keeps a template in one (news.naver.com).
function multiline(f) { return /\/\*!?(?:\@preserve)?[ \t]*(?:\r\n|\n)([\s\S]*?)(?:\r\n|\n)\s*\*\//.exec(f.toString())[1]; }
console.log(multiline(function () {
/*!@preserve
<b>hi</b>
*/
}));
function later(a, b) {
    // kept
    return a + b;
}
console.log(later.toString());
const o = { m(a) { return a; }, async *gen() {}, get g() { return 1; } };
console.log(o.m.toString(), "|", o.gen.toString(), "|", Object.getOwnPropertyDescriptor(o, "g").get.toString());
console.log(async function named() {}.toString(), "|", (async (x) => x * 2).toString(), "|", (y => y).toString());
console.log(Math.max.toString());
