// The frequent natives' plain cases (String(x), push, parseFloat), a string addition and the RegExp match array, in
// a loop that compiles them, and the cases that fall back to the full native.
function run(i) {
    const out = [];
    let s = "";
    for (let k = 0; k < 40; k++) { s += String(k % 10); }
    out.push(s.length, String(i), String(1.5 * i), String("x"), String(true), String(null), String([1, 2]));
    const a = [];
    out.push(a.push(i), a.push(i + 1), a.length);
    out.push(parseFloat("1.5h"), parseFloat("-3s"), parseFloat("0.5y"), parseFloat("42ms"), parseFloat(".25"),
        parseFloat("1."), parseFloat("-0") === 0 && 1 / parseFloat("-0") < 0, parseFloat(" 7"), parseFloat("1e3x"),
        parseFloat("Infinityx"), parseFloat("."), parseFloat("123456789012345.5"), parseFloat("0.1"), parseFloat(17));
    const m = /^(-?\d*\.?\d+) *(?<unit>ms|s|h)?$/.exec(i % 2 ? "1.5h" : "42ms");
    out.push(m[0], m[1], m[2], m.index, m.input, m.groups.unit, Object.keys(m).join(","));
    const d = /(a)(b)?/d.exec("xab");
    out.push(d.index, JSON.stringify(d.indices), d.length);
    return out.join(" ");
}
let last = "";
for (let i = 0; i < 3000; i++) { last = run(i); }
console.log(last);
const frozen = Object.freeze([1]);
try { frozen.push(2); } catch (e) { console.log(e.constructor.name); }
const sealed = Object.preventExtensions([1]);
try { sealed.push(2); } catch (e) { console.log(e.constructor.name, sealed.length); }
const like = { length: 1, 0: "a" };
console.log(Array.prototype.push.call(like, "b"), like.length, like[1]);
let t = "";
for (let i = 0; i < 2000; i++) { t = t + (i % 3 === 0 ? 1 : "z"); }
console.log(t.length, t.slice(0, 7));
