// TC39 2023 decorators: class, method, getter, setter, field, accessor, private and static elements, addInitializer,
// access and metadata, in the order of evaluation and application. The expected output is what TypeScript 5.9's
// decorator emit prints on Node 24.
const log: string[] = [];
function tag(label: string) {
  log.push("eval " + label);
  return (value: any, context: ClassDecoratorContext | ClassMemberDecoratorContext) => {
    log.push(`apply ${label} ${context.kind} ${String(context.name)}`);
  };
}
function later(value: any, context: ClassDecoratorContext | ClassMemberDecoratorContext) {
  context.addInitializer(function (this: any) { log.push("init " + context.kind + " " + typeof this); });
}
function twice(method: (this: any, n: number) => number, context: ClassMethodDecoratorContext) {
  return function (this: any, n: number) { return method.call(this, n) * 2; };
}
function plus(n: number) { return (value: undefined, context: ClassFieldDecoratorContext) => (initial: number) => initial + n; }
function logged(target: ClassAccessorDecoratorTarget<any, number>, context: ClassAccessorDecoratorContext) {
  return {
    get(this: any) { const v = target.get.call(this); log.push(`get ${String(context.name)} ${v}`); return v; },
    set(this: any, v: number) { log.push(`set ${String(context.name)} ${v}`); target.set.call(this, v); },
    init(v: number) { return v * 10; },
  };
}
function meta(key: string) { return (value: any, context: DecoratorContext) => { context.metadata[key] = context.name; }; }
function sealed<T extends new (...args: any[]) => object>(value: T, context: ClassDecoratorContext) {
  return class extends value { sealed = true; };
}
let reveal: (o: Counter) => number = () => 0;
@tag("class") @later @sealed @meta("cls")
class Counter {
  @plus(1) @plus(10) count = 5;
  @logged accessor size = 2;
  @logged accessor #hidden = 3;
  @tag("method") @later @twice @meta("m") double(n: number) { return n + 1; }
  @tag("static") @later static make() { return new Counter(); }
  @((v: any, c: ClassMethodDecoratorContext) => { reveal = (o) => c.access.get(o).call(o); }) #secret() { return this.#hidden; }
  @tag("getter") get value() { return this.count; }
}
const c = Counter.make() as Counter & { sealed: boolean };
console.log(log.join("\n"));
console.log(c.count, c.double(3), c.value, c.sealed, reveal(c));
c.size = 4;
console.log(c.size, Object.keys(Counter[Symbol.metadata] ?? {}).join(","), typeof Symbol.metadata);
