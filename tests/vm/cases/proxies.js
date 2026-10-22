// Proxy: the traps for properties, keys, prototypes, calls and construction, a missing trap, and revocation.
const log = [];
const target = { a: 1, b: 2 };
const p = new Proxy(target, {
    get(t, k, r) { log.push(`get ${String(k)}`); return k in t ? Reflect.get(t, k, r) : `no ${String(k)}`; },
    set(t, k, v, r) { log.push(`set ${String(k)}`); t[k] = v * 2; return true; },
    has(t, k) { log.push(`has ${String(k)}`); return k !== 'hidden' && k in t; },
    deleteProperty(t, k) { log.push(`delete ${String(k)}`); delete t[k]; return true; },
});
console.log(p.a, p.zzz);
p.c = 5;
console.log(target.c, 'a' in p, 'hidden' in p, delete p.a, 'a' in target);
console.log(log.join(' | '));

// Keys: ownKeys, with getOwnPropertyDescriptor deciding what is enumerable.
const keyed = new Proxy({ x: 1, y: 2 }, {
    ownKeys(t) { return ['y', 'x', 'virtual']; },
    getOwnPropertyDescriptor(t, k) { return k === 'virtual' ? { value: 3, enumerable: false, configurable: true } : Reflect.getOwnPropertyDescriptor(t, k); },
});
console.log(Object.keys(keyed), Reflect.ownKeys(keyed), JSON.stringify(keyed), { ...keyed });
for (const k in keyed) { console.log('in', k); }
// Without a getOwnPropertyDescriptor trap only the target's own keys are listed.
console.log(Object.keys(new Proxy({ q: 1 }, { ownKeys() { return ['q', 'ghost']; } })));

// A missing trap goes to the target.
const plain = new Proxy({ n: 1 }, {});
plain.m = 2;
console.log(plain.n, plain.m, Object.keys(plain), 'n' in plain, plain instanceof Object, Object.getPrototypeOf(plain) === Object.prototype);

// Prototype, extensibility and descriptors.
const meta = new Proxy({}, {
    getPrototypeOf() { return Array.prototype; },
    isExtensible(t) { console.log('isExtensible'); return Reflect.isExtensible(t); },
    preventExtensions(t) { console.log('prevent'); Object.preventExtensions(t); return true; },
    defineProperty(t, k, d) { console.log('define', k, d.value); return Reflect.defineProperty(t, k, d); },
});
console.log(Object.getPrototypeOf(meta) === Array.prototype, Object.isExtensible(meta));
Object.defineProperty(meta, 'k', { value: 7, enumerable: true });
console.log(meta.k, Object.getOwnPropertyDescriptor(meta, 'k').value);
Object.preventExtensions(meta);
console.log(Reflect.isExtensible(meta));

// Functions: apply and construct, typeof, and the target's own length.
const fn = new Proxy(function add(a, b) { return a + b; }, {
    apply(t, self, args) { return t(...args) * 10; },
    construct(t, args, nt) { return { made: args.length }; },
});
console.log(typeof fn, fn(1, 2), new fn(1, 2, 3), fn.call(null, 2, 3), fn.apply(null, [4, 5]));
const pass = new Proxy(class K { constructor(v) { this.v = v; } }, {});
console.log(new pass(4).v, typeof pass, typeof p);
const methods = new Proxy({ greet(n) { return `hi ${n} from ${this === methods}`; } }, {});
console.log(methods.greet('x'));

// Arrays.
const arr = new Proxy([1, 2, 3], { get(t, k, r) { return k === 'length' ? t.length : Reflect.get(t, k, r); } });
console.log(Array.isArray(arr), arr.length, arr.map((x) => x + 1), [...arr]);

// Revocation and errors.
const { proxy, revoke } = Proxy.revocable({ r: 1 }, {});
console.log(proxy.r);
revoke();
for (const f of [() => proxy.r, () => { proxy.r = 2; }, () => 'r' in proxy, () => new Proxy(1, {}), () => new Proxy({}, 1), () => Proxy({}, {})]) {
    try { f(); console.log('no error'); } catch (e) { console.log(e.constructor.name, e.message); }
}
try { new Proxy({}, { get: 1 }).x; } catch (e) { console.log(e.constructor.name); }
// A throwing trap passes its error on.
try { new Proxy({}, { get() { throw new RangeError('boom'); } }).x; } catch (e) { console.log(e.name, e.message); }
console.log(new Proxy({ shown: 1 }, {}), new Proxy([1, 2], {}));
