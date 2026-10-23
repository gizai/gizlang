// A function's name and length read in hot code, one map and several: classes, plain functions, arrows, a class with
// a static name, a name redefined later, natives and bound functions.
class A { m() { return 1; } }
class B extends A {}
class C extends B {}
class Named { static name = "custom"; }
function plain(a, b, c) { return a; }
const arrow = (x, y) => x;
const fns = [A, B, C, plain, arrow, Named, Math.max, plain.bind(null, 1)];
let out = [];
let len = 0;
for (let i = 0; i < 20000; i++) {
    const o = i % 3 === 0 ? new A() : i % 3 === 1 ? new B() : new C();
    len += o.constructor.name.length + plain.length + o.constructor.length;
    const f = fns[i % fns.length];
    if (i < fns.length) { out.push(f.name + "/" + f.length); }
    len += f.name.length + f.length;
    if (i === 10000) { Object.defineProperty(plain, "name", { value: "renamed" }); Object.defineProperty(B, "length", { value: 7 }); }
}
console.log(len, out.join(" "));
console.log(plain.name, B.length, new C().constructor.name, (function () {}).name === "", (class {}).name === "");
