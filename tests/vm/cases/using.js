// using and await using dispose their resources last first when the block ends, by a return or a throw too; an
// error a disposer throws over the block's error becomes a SuppressedError; DisposableStack and its kin are globals.
const log = [];
const res = (n, bad) => ({ [Symbol.dispose]() { log.push("d" + n); if (bad) { throw new Error("dispose " + n); } } });
function f() {
  using a = res(1), b = res(2);
  using c = null;
  log.push("body");
  return "ret";
}
console.log(f(), log.join());
log.length = 0;
try {
  using a = res(3, true);
  throw new Error("body");
} catch (e) {
  console.log(e.constructor.name, e.error.message, e.suppressed.message, log.join());
}
{
  using x = res(4);
  log.push("in");
}
console.log(log.join());
try { using bad = 5; } catch (e) { console.log(e.constructor.name); }
const s = new DisposableStack();
s.defer(() => log.push("defer"));
s.dispose();
console.log(s.disposed, typeof AsyncDisposableStack, typeof SuppressedError, Object.prototype.toString.call(s), log.at(-1));
async function g() {
  await using r = { async [Symbol.asyncDispose]() { log.push("async"); } };
  log.push("g");
}
g().then(() => console.log(log.slice(-2).join()));
