// Each error constructor keeps its own prototype after the VM caches other facts in its roots: a dense push on an
// array once wrote its proof into the slot of EvalError.prototype.
const a = [];
a.push(1);
for (const E of [EvalError, URIError, RangeError, TypeError]) {
    const e = new E("x");
    console.log(E.name, e instanceof E, Object.getPrototypeOf(e) === E.prototype, String(e));
}
