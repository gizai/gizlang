// The conditions of a package's exports hold by the kind of load, in the package's order (jsmodule.giz conditional).
console.log(require('./modules/conditions.cjs').kinds);
import('./modules/conditions.mjs').then((ns) => console.log(ns.kinds));
