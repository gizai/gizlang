// The test262 host for the `node` engine (test262.giz `--engine node`): `node host262.cjs FILE`. It defines
// `print` and `$262` (INTERPRETING.md of test262), then runs FILE as test262 requires: a script in the global
// scope (not as a CommonJS module, whose `this` and `var`s are local), or a file ending in `.mjs` as a module.
// Not defined: `$262.agent` and `$262.IsHTMLDDA`; the runner skips the tests that use them.
'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const url = require('node:url');

// test262 hosts ignore unhandled rejections (a test may reject a promise on purpose); Node would exit 1.
process.on('unhandledRejection', () => {});

function hostObject(realm, evaluate) {
  return {
    global: realm,
    gc() { if (typeof globalThis.gc === 'function') globalThis.gc(); },
    detachArrayBuffer(buffer) { structuredClone(buffer, { transfer: [buffer] }); },
    evalScript(code) { return evaluate(String(code)); },
    createRealm() {
      const context = vm.createContext({});
      const global = vm.runInContext('this', context);
      install(global, (code) => vm.runInContext(code, context));
      return global.$262;
    },
  };
}

function install(global, evaluate) {
  Object.defineProperty(global, 'print', { value: (...args) => console.log(...args), writable: true, configurable: true });
  Object.defineProperty(global, '$262', { value: hostObject(global, evaluate), writable: true, configurable: true });
}

install(globalThis, (code) => vm.runInThisContext(code));

const file = process.argv[2];
if (file.endsWith('.mjs')) {
  import(url.pathToFileURL(file).href).catch((error) => { console.error(error && error.stack ? error.stack : String(error)); process.exitCode = 1; });
} else {
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
}
