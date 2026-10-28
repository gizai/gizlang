// CommonJS modules: require, caching, cycles, JSON, packages, require.resolve and the module object.
const a = require('./modules/a.cjs');
console.log(a, require('./modules/a.cjs') === a);
console.log(require('./modules/data.json'), require('./modules/plain.cjs')(4), require('./modules/plain.cjs').extra);
console.log(require('./modules/pkgs.cjs').report);
console.log(require.resolve('./modules/a.cjs').endsWith('/modules/a.cjs'), require.main === module, typeof module.exports, this === module.exports);
console.log(__filename.endsWith('/modules.js'), __dirname.endsWith('/cases'), module.id === __filename || module.id === '.');
console.log(module.children.length > 0, Object.keys(require.cache).some((k) => k.endsWith('b.cjs')), module.parent === null);
for (const bad of ['./missing', 'no-such-package']) {
    try { require(bad); } catch (e) { console.log(e.code, e.message.split('\n')[0]); }
}
// A native addon that cannot load fails as a dlopen does: the package then takes its JavaScript path.
try { require('./modules/addon.node'); } catch (e) { console.log(e.code); }
const latin1 = require('./modules/latin1.cjs');
console.log(latin1.length, latin1.charCodeAt(3));
// A package replaces a built-in loader (ava's require-precompiled) and compiles through module._compile.
const jsLoader = require.extensions['.js'];
console.log(Object.keys(require.extensions).join(), typeof module._compile, Object.keys(module).includes('_compile'));
require.extensions['.txt'] = (m, filename) => {
    m._compile(`module.exports = ${JSON.stringify(require('fs').readFileSync(filename, 'utf8').trim())};`, filename);
};
require.extensions['.js'] = (m, filename) => { m.wrapped = true; jsLoader(m, filename); };
const wrapped = require('./modules/wrapped.cjs');
console.log(require('./modules/note.txt'), wrapped.value, require.cache[require.resolve('./modules/wrapped.cjs')].wrapped);
require.extensions['.js'] = jsLoader;
delete require.extensions['.txt'];
// A module's top-level names are its own, not the global object's.
var moduleVar = 1;
console.log(typeof globalThis.moduleVar);
// CommonJS exports use ordinary property reads, including cached modules and getter errors.
const getterFirst = require('./modules/getter.cjs');
const getterSecond = require('./modules/getter.cjs');
console.log(getterFirst.read < getterSecond.read, getterFirst !== getterSecond, getterFirst.receiver, getterSecond.receiver);
for (let i = 0; i < 2; i++) {
    try { require('./modules/throwing-getter.cjs'); }
    catch (e) { console.log(e.name, e.message); }
}
// Dynamic import of an ES module: its names are live, and a CommonJS module is its default.
import('./modules/esm.mjs').then((ns) => {
    console.log(Object.keys(ns).filter((k) => k !== 'module.exports').sort().join());
    console.log(ns.answer, ns.default(), ns.first, ns.renamed, ns.shown, ns.extra, ns.meta, ns.fromJson, ns.bnsName);
    console.log(ns.counter, ns.bump(), ns.bump(), ns.counter, new ns.Shape().area(), ns.name, ns.ns.aSeen);
    return import('./modules/plain.cjs');
}).then((ns) => {
    console.log(typeof ns.default, ns.extra, ns.default(5));
    return import('./modules/getter.cjs');
}).then((ns) => {
    console.log(ns.default.receiver, typeof ns.default.read);
    return import('./modules/throwing-getter.cjs');
}).catch((e) => console.log(e.name, e.message))
    .then(() => import('./modules/esm-require.mjs')).then((ns) => console.log(ns.default));
