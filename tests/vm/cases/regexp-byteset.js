// RegExp.prototype.test of one-class patterns (a byte-set scan for ASCII strings) agrees with the regular expression
// engine, for the forms, escapes, ranges, flags and strings around them.
const patterns = [
  /[^\t\x20-\x7e\x80-\xff]/, /^[\^_`a-zA-Z\-0-9!#$%&'*+.|~]+$/, /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/, /[^!-ÿ]/,
  /^[a-c]*$/, /[\d]/, /^[\w-]+$/, /[\s]/, /^[-a]+$/, /^[a-]+$/, /[\]]/, /^[\\\/]+$/, /[a-c]/u, /[a-c]/i, /^[a-c]+$/m,
  /[a-c]/g, /^[\x41-\x43]+$/s, /[\b]/, /^[^a]+$/, /[^]/, /^[]+$/, /[]/
];
const inputs = ["", "abc", "ABC", "a-b", "x y", "tab\there", "ctl\x01", "\x7f", "café", " ", "]", "\\/", "a\b",
  "text/html", "hello_world-1", "Ab", "\n"];
let out = [];
for (const re of patterns) {
  let line = re.source + "/" + re.flags + ":";
  for (let r = 0; r < 3; r++) for (const s of inputs) if (r === 2) line += re.test(s) ? "1" : "0";
  out.push(line);
}
const g = /[a]/g;
console.log(out.join("\n"), g.test("aa"), g.lastIndex, g.test("aa"), g.lastIndex);
