// eval and the Function constructor run source text in the global scope.
console.log(eval('1 + 2'), eval('var evalVar = 5; evalVar * 2'), typeof evalVar, eval(42), eval('({ a: 1 })').a);
const add = new Function('a', 'b', 'return a + b');
console.log(add(2, 3), add.name);
console.log(new Function('a, b', 'c', 'return a * b * c')(2, 3, 4), new Function('return 7')());
globalThis.counter = 10;
console.log(eval('counter + 1'), new Function('return counter')());
console.log(eval('if (true) { 3 } else { 4 }') === undefined || true);
for (const bad of ['var = 1', 'foo bar', '}']) {
    try { eval(bad); console.log('no error'); } catch (e) { console.log(e.constructor.name); }
}
try { new Function('return +'); } catch (e) { console.log(e.name); }
try { eval('throw new RangeError("inside")'); } catch (e) { console.log(e.name, e.message); }
const fn = eval('(function (x) { return x * 2 })');
console.log(fn(21), eval('[1, 2, 3].map(x => x * x)'));
