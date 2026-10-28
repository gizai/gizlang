// A key that starts with "#" or "@@" is plain data. Private names and the VM's own slots are keys that no string can
// spell, so o["#x"] never reaches a private field #x, and Object.keys, for-in and JSON keep every data key.
const o = JSON.parse('{"#a":1,"@@b":2,"c":3,"#":4,"@":5}');
console.log(Object.keys(o), JSON.stringify(o));
for (const k in o) console.log("in", k);
console.log(Object.entries({ ...o }).length, Object.assign({}, o)["#a"], "@@b" in o);
class P {
  #x = 1;
  static #s = 2;
  #m() { return "m"; }
  get #g() { return "g"; }
  read() { return [this.#x, this.#m(), this.#g, P.#s, #x in this, this?.#x]; }
  bump() { this.#x += 10; this.#x++; return this.#x; }
}
const p = new P();
p["#x"] = "data";
console.log(p.read(), p["#x"], p.bump(), p["#x"]);
console.log(Object.keys(p), JSON.stringify(p), Object.getOwnPropertyNames(P.prototype));
console.log(Object.getOwnPropertyNames(P).sort(), Reflect.ownKeys(new P()));
console.log(Object.getOwnPropertyNames(globalThis).filter((k) => k.startsWith("@@")), globalThis["@@using"]);
const d = { "#m": () => "data method" };
d["@@fields"] = [1];
console.log(Object.keys(d), d["#m"](), class { static f = 1; }.f);
