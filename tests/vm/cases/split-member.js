// A member's '.' ends a line and its name starts the next: the compiler's column for each instruction comes from its
// byte offset, not from the node's line, and stays 1 or more (a column under 1 failed the compile with R003).
function g() { return {a: 1}; }
function call() {
  return (
    g().
    a);
}
function array(o) {
  return (
    [o.x, o].
    length);
}
function sum(o) {
  return (
    (o + 1).
    length);
}
function fails(o) {
  return (
    o.
    a.
    b);
}
console.log(call(), array({x: 1}), sum("ab"));
try { fails({}); } catch (e) { console.log(/split-member\.js:\d+:[1-9]/.test(e.stack.split('\n')[1])); }
