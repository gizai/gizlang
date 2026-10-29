// A parameter's default and pattern read the call's `this` (meow's QuickLRU: set(key, value, {maxAge = this.maxAge} = {})).
class A {
  constructor() { this.m = 5; }
  a(k, { m = this.m } = {}) { return m; }
  b(k, m = this.m) { return m; }
  c(k, { m } = { m: this.m }) { return m; }
  d(k, f = () => this.m) { return f(); }
}
const x = new A();
console.log(x.a(1), x.b(1), x.c(1), x.d(1), x.b(1, 2));
function f(k, { m = this.m } = {}) { return m; }
console.log(f.call({ m: 7 }, 1), f.call({ m: 7 }, 1, { m: 3 }));
class B extends A {
  constructor(n = 1) { super(); this.n = n; }
  e(k = this.n + this.m) { return k; }
}
console.log(new B(4).e());
