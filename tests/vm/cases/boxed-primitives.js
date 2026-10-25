// Wrappers own one immutable primitive value, even after their prototype changes.
const n = new Number(4);
const b = new Boolean(false);
const s = new String('ab');
console.log(typeof n, typeof b, typeof s, n instanceof Number, b instanceof Boolean, s instanceof String);
console.log(n.valueOf(), b.valueOf(), s.valueOf(), Boolean(b), Number(n), String(s));
console.log(Number.prototype.valueOf(), Boolean.prototype.valueOf(), String.prototype.valueOf());
console.log(s.length, s[0], s[1], s[2]);
console.log(Object.keys(s).join(','), Reflect.ownKeys(s).join(','));
console.log(Reflect.set(s, '0', 'z'), Reflect.set(s, 'length', 8));
console.log(Reflect.defineProperty(s, '0', { value: 'a' }), Reflect.defineProperty(s, '0', { value: 'z' }));
console.log(Object.getOwnPropertyDescriptor(s, '0').writable, Object.getOwnPropertyDescriptor(s, 'length').enumerable);
s.extra = 3;
console.log(s.extra, JSON.stringify(s), JSON.stringify(n), JSON.stringify(b));
n.valueOf = () => 9;
s.toString = () => 'changed';
console.log(JSON.stringify(n), JSON.stringify(s));
console.log(typeof Object(1), typeof Object(true), typeof Object('x'));
console.log(Object(n) === n, Object.prototype.toString.call(n), Object.prototype.toString.call(b));
console.log(Object.assign(1, { x: 2 }).x);
console.log(typeof Object.prototype.valueOf.call(3));

const sym = Symbol('tag');
const boxedSym = Object(sym);
console.log(typeof boxedSym, boxedSym.valueOf() === sym, boxedSym.toString());
const big = Object(12n);
console.log(typeof big, big.valueOf() === 12n, Number(big), big.toString());
try { new String(sym); } catch (e) { console.log(e instanceof TypeError); }
try { String.prototype.toString.call({ toString() { return 'fake'; } }); }
catch (e) { console.log(e instanceof TypeError); }
try { Number.prototype.valueOf.call({ valueOf() { return 3; } }); }
catch (e) { console.log(e instanceof TypeError); }
try { Boolean.prototype.valueOf.call({}); } catch (e) { console.log(e instanceof TypeError); }
Object.setPrototypeOf(n, null);
console.log(Number.prototype.valueOf.call(n));

let receiver;
const chars = Array.prototype.map.call('ab', (value, i, object) => {
  if (i === 0) receiver = object;
  return value + ':' + (typeof object) + ':' + (object instanceof String) + ':' + (receiver === object);
});
console.log(chars.join(','));
console.log(Object.getOwnPropertyNames(String.prototype).filter(x => x === 'length').length);
String.prototype[3] = 'inherited';
console.log('a'[3], new String('a')[3]);
delete String.prototype[3];
const inherited = Object.create(new String('xy'));
console.log(inherited[0], inherited.length, '0' in inherited);
console.log(Reflect.set(inherited, '0', 'z'), inherited[0]);

class NumberChild extends Number {}
class BooleanChild extends Boolean {}
class StringChild extends String {}
const nc = new NumberChild(6);
const bc = new BooleanChild(false);
const sc = new StringChild('hi');
console.log(nc instanceof NumberChild, nc.valueOf(), bc instanceof BooleanChild, bc.valueOf(), sc instanceof StringChild, sc.valueOf());
class ObjectChild extends Object {}
const oc = new ObjectChild(1);
console.log(oc instanceof ObjectChild, typeof oc, Number.prototype.isPrototypeOf(oc));
