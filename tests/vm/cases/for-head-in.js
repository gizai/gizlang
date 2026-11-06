// A for statement's head forbids `in` at its own top level only: a function, an array or object literal, call
// arguments and a template inside it each use `in` as an operator again.
var o = { k: 1 };
for (var f = function () { return "k" in o; }, i = 0; i < 1; i++) console.log("function", f());
for (var g = () => { return "z" in o; }, j = 0; j < 1; j++) console.log("arrow block", g());
for (var a = ["k" in o], m = 0; m < 1; m++) console.log("array", a[0]);
for (var b = { has: "k" in o }, n = 0; n < 1; n++) console.log("object", b.has);
for (var c = String("k" in o), q = 0; q < 1; q++) console.log("arguments", c);
for (var t = `${"k" in o}`, r = 0; r < 1; r++) console.log("template", t);
for (var C = class { static has() { return "k" in o; } }, s = 0; s < 1; s++) console.log("class", C.has());
for (var key in o) console.log("for-in", key);
