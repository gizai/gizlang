// The with statement (sloppy code): a name the object has is its property, read, assigned, updated and called with
// the object as this; any other name is the scope's. lodash's _.template makes its functions this way.
var o = { a: 1, f: function () { return this === o; } };
var b = 2;
with (o) {
  console.log(a, b, f(), typeof a, typeof nothing);
  a = 10; a += 1; a++; b = 3;
}
console.log(o.a, b, "b" in o);
var render = Function("obj", "obj || (obj = {}); var __p = ''; with (obj) { __p += 'Hi ' + name + '!'; } return __p;");
console.log(render({ name: "Giz" }));
