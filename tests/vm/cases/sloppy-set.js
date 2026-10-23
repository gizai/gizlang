// A store [[Set]] refuses (read-only, not extensible, a getter with no setter, a proxy's falsish trap): sloppy code
// goes on, strict code throws a TypeError, Reflect.set gives false, and the builtins' Set(..., true) throw.
const frozen = Object.freeze({ a: 1 });
const sealed = Object.preventExtensions({ b: 2 });
const getter = { get c() { return 3; } };
const ro = Object.defineProperty({}, "d", { value: 4, writable: false });
const arr = Object.freeze([1, 2]);
const proxy = new Proxy({}, { set() { return false; } });
function sloppy() {
    frozen.a = 9; sealed.z = 9; getter.c = 9; ro.d = 9; arr[0] = 9; arr[5] = 9; proxy.p = 9;
    const key = "a"; frozen[key] = 9;
    return [frozen.a, sealed.z, getter.c, ro.d, arr[0], arr.length, proxy.p].join(" ");
}
console.log("sloppy", sloppy());
function strict(f) {
    "use strict";
    try { f(); return "no error"; } catch (e) { return `${e.constructor.name}: ${e.message}`; }
}
console.log(strict(() => { "use strict"; frozen.a = 9; }));
console.log(strict(() => { "use strict"; sealed.z = 9; }));
console.log(strict(() => { "use strict"; getter.c = 9; }));
console.log(strict(() => { "use strict"; ro.d = 9; }));
console.log(strict(() => { "use strict"; arr[0] = 9; }));
console.log(strict(() => { "use strict"; arr[5] = 9; }));
console.log(strict(() => { "use strict"; proxy.p = 9; }).split(":")[0]);
class C { m() { frozen.a = 9; } }
console.log("class", strict(() => new C().m()));
console.log("Reflect", Reflect.set(frozen, "a", 9), Reflect.set(sealed, "z", 9), Reflect.set({}, "x", 1),
    Reflect.set(proxy, "p", 1));
console.log("assign", strict(() => Object.assign(frozen, { a: 2 })));
console.log("push", strict(() => arr.push(3)).split(":")[0]);
// Hot loops: the compiled code keeps the same answer.
let caught = 0;
function hotStrict(o) { "use strict"; try { o.a = 5; } catch (e) { caught++; } }
function hotSloppy(o) { o.a = 5; return o.a; }
let last = 0;
for (let i = 0; i < 3000; i++) { hotStrict(i % 2 ? frozen : {}); last = hotSloppy(i % 2 ? frozen : {}); }
console.log("hot", caught, last);
// A frozen array's elements and length, and a sealed one's new element.
const fa = Object.freeze([1, 2]);
for (const f of [() => fa.pop(), () => fa.sort(), () => { fa.length = 0; }, () => { "use strict"; fa.length = 0; }]) {
    try { f(); console.log("ok", fa.length); } catch (e) { console.log(e.constructor.name); }
}
const sa = Object.seal([1]);
sa[0] = 5;
console.log(sa[0], strict(() => sa.push(1)).split(":")[0]);
