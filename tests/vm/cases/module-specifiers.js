// Dynamic import converts its specifier to a string and rejects conversion errors through its promise.
const specifier = {
    [Symbol.toPrimitive](hint) {
        console.log('specifier', hint);
        return './modules/plain.cjs';
    }
};
import(specifier).then((ns) => {
    console.log(ns.default(21));
    return import({ toString() { return './modules/plain.cjs'; } });
}).then((ns) => {
    console.log(ns.default(4));
    return import(Symbol('invalid'));
}).catch((e) => {
    console.log(e.name);
    let promise;
    try {
        promise = import({ toString() { throw new RangeError('specifier conversion'); } });
        console.log('returned promise', typeof promise.then);
    } catch (error) {
        console.log('synchronous error', error.name);
    }
    return promise;
}).catch((e) => console.log(e.name, e.message));
