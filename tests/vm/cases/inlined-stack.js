// A stack captured in a function the JIT inlined names each inlined frame and its line, as an interpreted one does;
// an array method with a callback shows no frame of its own.
function names(stack, n) { return stack.split("\n").slice(1, 1 + n).map(l => l.trim().split(" ")[1]).join(","); }
function f() { return new Error("x").stack; }
function g() { return f(); }
function h() { let r = ""; for (let i = 0; i < 300; i++) r = g(); return r; }
console.log(names(h(), 3));
function each() { let r = ""; for (let i = 0; i < 300; i++) [1].forEach(x => { r = new Error("y").stack; }); return r; }
const lines = each().split("\n");
// V8 shows the native's frame (Array.forEach); the VM shows no native frames.
console.log(lines[1].includes("inlined-stack.js:8:"), lines.slice(2).map(l => l.trim().split(" ")[1]).filter(n => !n.startsWith("Array."))[0]);
function sites() { const o = {}; Error.captureStackTrace(o); return o.stack; }
function outer() { return sites(); }
let s = ""; for (let i = 0; i < 300; i++) s = outer();
console.log(names(s, 2), s.split("\n")[2].includes("inlined-stack.js:13:"));
