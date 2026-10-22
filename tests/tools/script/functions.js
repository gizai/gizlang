// new Function (docs/internals/compiler.md "Dynamic code"): `build --warmup ""` collects each source and compiles it in.
const add = new Function("a", "b", "return a + b");
console.log(add(2, 3), add.name, typeof add, add !== new Function("a", "b", "return a + b"));
const g = new Function("return typeof require + ':' + typeof module + ':' + (this === globalThis)");
console.log(g());
globalThis.k = 7; console.log(new Function("x", "return x * k")(6));
// eval gives its statements' completion value (compiler/script.giz completionTail), as esm's loader reads it.
console.log(eval("const q = 1; q + 2"), (0, eval)("var c = this; if (c) { 'y' } else { 'n' }"), eval(""));
module.exports = {};
