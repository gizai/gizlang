// V8's stack API: Error.captureStackTrace (with a function to skip), Error.prepareStackTrace and its CallSite objects,
// and Error.stackTraceLimit, as depd (Express) reads them. Columns are not compared: the VM keeps none.
function sites() {
  const prepare = Error.prepareStackTrace;
  Error.prepareStackTrace = (error, stack) => stack;
  const holder = {};
  Error.captureStackTrace(holder);
  const stack = holder.stack;
  Error.prepareStackTrace = prepare;
  return stack;
}
function outer() { return inner(); }
function inner() { return sites(); }
const stack = outer();
for (const site of stack.slice(0, 3)) {
  const file = site.getFileName().split('/').pop();
  console.log(site.getFunctionName(), file, site.getLineNumber(), typeof site.getColumnNumber(), site.isNative(), site.isEval());
}
function skipped() {
  const o = {};
  Error.captureStackTrace(o, skipped);
  return o.stack.split('\n')[0];
}
console.log(skipped());
const limit = Error.stackTraceLimit;
Error.stackTraceLimit = 1;
const lines = new Error('one').stack.split('\n');
Error.stackTraceLimit = limit;
console.log(lines.length, lines[0], lines[1].startsWith('    at '));
try { null.x; } catch (e) { console.log(e.stack.split('\n')[1].includes('stack-frames.js:')); }
