// A Node-API addon (napi/addon.c, built by run.giz into $NAPI_ADDON): its functions, strings, callbacks, a class over
// C state, errors and a promise of async work.
const addon = require(process.env.NAPI_ADDON);
console.log(Object.keys(addon).join(' '), addon.version);
console.log(addon.add(2, 3.5), addon.greet('world'), addon.greet('a long name, cut short'));
console.log(addon.each([1, 2, 3], (x, i) => x * 10 + i));
console.log(addon.describe({ a: 1, b: [2] }), addon.describe(null), addon.describe(addon.add));
try {
  addon.fail('it broke');
} catch (e) {
  console.log(e instanceof Error, e.code, e.message);
}
try {
  addon.each([1], () => { throw new TypeError('from the callback'); });
} catch (e) {
  console.log('passed through', e.name, e.message);
}
console.log(addon.tryCall(() => { throw new RangeError('caught in C'); }).message, addon.tryCall(() => 1));
const c = new addon.Counter(5);
c.increment().increment(10);
console.log(c instanceof addon.Counter, c.value, typeof addon.Counter.prototype.increment);
addon.sum(1000).then((total) => console.log('sum', total));
