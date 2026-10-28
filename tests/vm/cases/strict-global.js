// Unresolvable strict assignments throw before creating a global, in every execution tier.
'use strict';
function assign(v) { missingStrictGlobal = v; }
let caught = 0;
for (let i = 0; i < 20; i++) {
    try { assign(i); } catch (e) { if (e instanceof ReferenceError) caught++; }
}
console.log(caught, Object.hasOwn(globalThis, 'missingStrictGlobal'));
var declaredStrictGlobal = 1;
declaredStrictGlobal = 2;
console.log(declaredStrictGlobal);
globalThis.createdStrictGlobal = 3;
function existing(v) { createdStrictGlobal = v; }
for (let i = 0; i < 20; i++) existing(i);
console.log(createdStrictGlobal);
delete globalThis.createdStrictGlobal;
try { existing(21); } catch (e) { console.log(e instanceof ReferenceError); }
console.log(Object.hasOwn(globalThis, 'createdStrictGlobal'));
// Property assignment is distinct from an unresolvable identifier reference.
globalThis.explicitStrictGlobal = 4;
console.log(explicitStrictGlobal);
delete globalThis.explicitStrictGlobal;
// The global object inherits Object.prototype: its methods are bare names in every tier (eslint-utils lists one).
function inherited() { return typeof isPrototypeOf + ' ' + hasOwnProperty.call({a: 1}, 'a'); }
let seen = '';
for (let i = 0; i < 20; i++) seen = inherited();
console.log(seen, isPrototypeOf === Object.prototype.isPrototypeOf);
