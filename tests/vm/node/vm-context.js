// vm contexts: a script reads and writes its sandbox, sees the real builtins, and keeps its sandbox in closures.
const vm = require('vm');

const context = vm.createContext({ require, process: { env: { A: '1' } }, module: { exports: {} } });
new vm.Script(`
  var made = 1;
  later = 2;
  let p = process || {};
  module.exports = { env: p.env.A, array: Array.isArray([]), self: this === globalThis, read: () => made + later };
`).runInContext(context);
console.log(context.made, context.later, context.module.exports.env, context.module.exports.array);
console.log(context.module.exports.self, context.module.exports.read(), typeof globalThis.made, typeof globalThis.later);
console.log(vm.runInNewContext('a + b', { a: 2, b: 3 }));
const lodashLike = vm.createContext({ _: { noConflict() { return 'lodash'; } } });
vm.runInContext('this.lodash = this._.noConflict()', lodashLike);
console.log(lodashLike.lodash, vm.isContext(lodashLike), vm.runInContext('typeof require', lodashLike));
