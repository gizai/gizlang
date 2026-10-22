// new.target in base functions, class constructors, arrows and nested calls.
function F() { return new.target === F; }
console.log(new F() instanceof F, F());
class D {
  constructor(m = 'd') {
    const self = new Error();
    Object.setPrototypeOf(self, new.target.prototype);
    self.m = m;
    return self;
  }
}
class E extends D {}
console.log(new D('a') instanceof D, new E('b') instanceof E, new E('c').m);
function G() { const f = () => new.target; return f(); }
console.log(typeof G(), new G() === G);
class H { constructor() { this.same = [new.target === H, F()]; } }
console.log(new H().same);
console.log(Reflect.construct(function () { return { t: new.target === E }; }, [], E).t);
