// TC39 2023 decorators: class, method, getter, setter, field, accessor, private and static elements, addInitializer,
// access and metadata, in the order of evaluation and application (tests/tools/script/decorators.ts has the same case
// in TypeScript). Node 24 cannot run decorators; the expected output is what TypeScript 5.9's emit prints.
const log = [];
function tag(label) {
  log.push("eval " + label);
  return (value, context) => {
    log.push(`apply ${label} ${context.kind} ${String(context.name)}`);
  };
}
function later(value, context) {
  context.addInitializer(function () { log.push("init " + context.kind + " " + typeof this); });
}
function twice(method, context) {
  return function (n) { return method.call(this, n) * 2; };
}
function plus(n) { return (value, context) => (initial) => initial + n; }
function logged(target, context) {
  return {
    get() { const v = target.get.call(this); log.push(`get ${String(context.name)} ${v}`); return v; },
    set(v) { log.push(`set ${String(context.name)} ${v}`); target.set.call(this, v); },
    init(v) { return v * 10; },
  };
}
function meta(key) { return (value, context) => { context.metadata[key] = context.name; }; }
function sealed(value, context) {
  return class extends value { sealed = true; };
}
let reveal = () => 0;
@tag("class") @later @sealed @meta("cls")
class Counter {
  @plus(1) @plus(10) count = 5;
  @logged accessor size = 2;
  @logged accessor #hidden = 3;
  @tag("method") @later @twice @meta("m") double(n) { return n + 1; }
  @tag("static") @later static make() { return new Counter(); }
  @((v, c) => { reveal = (o) => c.access.get(o).call(o); }) #secret() { return this.#hidden; }
  @tag("getter") get value() { return this.count; }
}
const c = Counter.make();
console.log(log.join("\n"));
console.log(c.count, c.double(3), c.value, c.sealed, reveal(c));
c.size = 4;
console.log(c.size, Object.keys(Counter[Symbol.metadata] ?? {}).join(","), typeof Symbol.metadata);
class Plain { accessor x = 1; static accessor y = 2; accessor #z = 3; getZ() { return this.#z; } }
const p = new Plain();
p.x += 4;
console.log(p.x, Plain.y, p.getZ(), Object.keys(p), Object.getOwnPropertyNames(Plain.prototype));
class Sub extends Plain { constructor() { super(); this.w = 1; } }
console.log(new Sub().x, new Sub().w);
