// super with a computed key, and stores through super (a setter up the chain, or a key on this).
const k = Symbol("k");
class A {
  [k](x) { return "A" + x; }
  m() { return "Am"; }
  set v(x) { this.got = "A set " + x; }
  get n() { return 10; }
}
class B extends A {
  [k](x) { return "B" + super[k](x); }
  m() { return "B" + super["m"](); }
  f() {
    super.v = 3;
    const a = this.got;
    super["v"] = 4;
    super.plain = 5;
    super["s" + 1] = 6;
    return [a, this.got, this.plain, this.s1].join(" ");
  }
  g() {
    super.count = 1;
    super.count += 2;
    super.count++;
    super.missing ??= "set";
    super.count ||= 99;
    return [this.count, this.missing, super.n + 1, typeof super[k]].join(" ");
  }
}
console.log(new B()[k](1), new B().m(), new B().f(), new B().g());
const o = { __proto__: { [k]() { return "p"; } }, [k]() { return "o" + super[k](); } };
console.log(o[k]());
class C extends A {
  static s() { return typeof super[k]; }
  n2() { const f = () => super[k](2); return f(); }
}
console.log(C.s(), new C().n2());
