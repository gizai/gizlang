// A package replaces a built-in loader (ava's require-precompiled) and compiles through module._compile; an ES module
// declares a require of its own (prettier). Apart from modules.js, which nears the run limit under --gc-stress.
const jsLoader = require.extensions['.js'];
console.log(Object.keys(require.extensions).join(), typeof module._compile, Object.keys(module).includes('_compile'));
require.extensions['.txt'] = (m, filename) => {
    m._compile(`module.exports = ${JSON.stringify(filename.split('/').pop())};`, filename);
};
require.extensions['.js'] = (m, filename) => { m.wrapped = true; jsLoader(m, filename); };
const wrapped = require('./modules/wrapped.cjs');
console.log(require('./modules/note.txt'), wrapped.value, require.cache[require.resolve('./modules/wrapped.cjs')].wrapped);
require.extensions['.js'] = jsLoader;
delete require.extensions['.txt'];
import('./modules/esm-require.mjs').then((ns) => console.log(ns.default));
