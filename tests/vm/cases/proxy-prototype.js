// A Proxy in a prototype chain takes its traps, as Object.create(proxy) forwards to it (Polymer's element prototypes).
const s = Symbol("n");
const target = { x: 7 };
target[s] = 5;
const p = new Proxy(target, {
  get(t, k) { return k in t ? t[k] : "none"; },
  has(t, k) { return k in t; },
  set(t, k, v) { t[k] = v; return true; }
});
const child = Object.create(p);
console.log(child.x, child[s], "x" in child, s in child, "y" in child);
child.y = 9;
console.log(target.y, child.y);
