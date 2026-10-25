// Early errors use the same strictness as execution, including raw directive spelling.
const invalid = [
  '"prefix"; "use strict"; var eval;',
  '"use strict"; var arguments;',
  '"use strict"; var implements;',
  '"use strict"; let package;',
  '"use strict"; eval = 1;',
  '"use strict"; arguments++;',
  '"use strict"; delete missing;',
  '"use strict"; delete (missing);',
  '"use strict"; 010;',
  '"use strict"; 08;',
  '"use strict"; "\\1";',
  '"use strict"; "\\8";',
  '"use strict"; ({ "\\1": 1 });',
  '"use strict"; ({ 010: 1 });',
  'function f(a, a) { "use strict"; }',
  '"use strict"; function f(a, a) {}',
  'function f(a = 1, a) {}',
  'function f([a], a) {}',
  'const f = (a, a) => a;',
  '({ f(a, a) {} });',
  'function f(a = 1) { "use strict"; }',
  'function f(...a) { "use strict"; }',
  'function f({a}) { "use strict"; }',
  'function eval() { "use strict"; }',
  '"use strict"; function f(arguments) {}',
  'let x; let x;',
  'const x = 1; var x;',
  'var x; let x;',
  'function f(x) { let x; }',
  'class x {} let x;',
  '{ let x; const x = 1; }',
  '{ let x; { var x; } }',
  'for (let x of []) { var x; }',
  'try {} catch (x) { let x; }',
  'try {} catch ({x}) { var x; }',
  'class eval {}',
  'class arguments {}',
  'class A { m() { var eval; } }'
];
for (const source of invalid) {
  try { Function(source); console.log('accepted invalid'); }
  catch (e) { console.log(e.name); }
}
const valid = [
  '"prefix"; "use strict"; return this === undefined;',
  '("use strict"); return this === globalThis;',
  '"use\\x20strict"; return this === globalThis;',
  '""; "use strict"; return this === undefined;',
  'return function(a, a) { return a; }(1, 2) === 2;',
  'return function(a, a) { "use\\x20strict"; return a; }(1, 2) === 2;',
  '"use strict"; return function(a = 2) { return a; }() === 2;',
  'var x = 1; { let x = 2; } return x === 1;',
  '{ let x = 1; } { const x = 2; } return true;',
  'try { throw 1; } catch (x) { var x; } return true;',
  'function f() {} function f() {} return true;',
  '"use strict"; ({eval: 1, implements() { return 2; }}); return true;',
  '"use strict"; const o = {}; delete o.x; return true;',
  'return 010 === 8 && 08 === 8;',
  'return "\\141" === "a" && "\\400" === " 0" && "\\8" === "8";',
  'return ({010: 1})[8] === 1;',
  'class A { constructor(x = 1) { this.x = x; } } return new A().x === 1;'
];
for (const source of valid) {
  try { console.log(Function(source)()); }
  catch (e) { console.log('rejected valid', e.name); }
}
console.log(Function('arguments', 'return arguments;')(7));
globalThis.syntaxTouched = 0;
try { Function('globalThis.syntaxTouched = 1; let x; let x;')(); } catch (e) {}
console.log(globalThis.syntaxTouched);
