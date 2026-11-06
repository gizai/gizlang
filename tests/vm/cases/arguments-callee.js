// A sloppy function's arguments.callee is the function, not enumerable: old class helpers read it (o.extend =
// arguments.callee), also in code an indirect eval runs.
function f() { return arguments.callee; }
console.log(f() === f, Object.keys((function () { return arguments; })(1, 2)).join(","));
const g = (0, eval)("(function g() { return arguments.callee; })");
console.log(g() === g);
