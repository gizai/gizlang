// Throws<T, E> is `T throws E`: a call passes the failure on, and try/catch takes it, as in TypeScript.
function first(xs: number[]): Throws<number, string> {
    if (xs.length === 0) { throw "empty"; }
    return xs[0];
}
function twice(xs: number[]): Throws<number, string> { return first(xs) * 2; }
try { console.log(twice([])); } catch (e) { console.log(`caught ${e}`); }
console.log(twice([7]));
