// A stack frame names the column of its call or its throw, as V8 does: in a minified file every frame is on one line.
function columns(stack) { return stack.split("\n").filter((l) => l.includes("stack-columns")).slice(0, 3).map((l) => /:(\d+):(\d+)\)?$/.exec(l).slice(1).join(":")).join(" "); }
function thrower() { return new Error("x"); }
function caller() {   return thrower(); }
const o = { m() { return caller(); }, deep: { n() { return o.m(); } } };
console.log(columns(caller().stack));
console.log(columns(o.deep.n().stack));
// One long line: the frames differ only in their columns.
function a() { return new Error("a"); } function b() { return a(); } function c() { return b(); } console.log(columns(c().stack));
try { const u = undefined; u.missing; } catch (e) { console.log(e.message, columns(e.stack)); }
const lazy = () => { const inner = () => new Error("lazy"); return inner(); }; console.log(columns(lazy().stack));
