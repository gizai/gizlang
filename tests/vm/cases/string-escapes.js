// A bad \x or \u escape in a string is an early SyntaxError; a tagged template keeps it, cooked as undefined.
for (const source of ['"\\u{zz}"', '"\\u12"', '"\\xg0"', '"\\u{110000}"', '"\\u{41"', '"\\x4"', "'\\u'"]) {
  try { eval(source); console.log('accepted', source); } catch (e) { console.log(e.name, e.message); }
}
console.log(eval('"\\u{41}\\x42\\u0043\\u{1F600}"'), String.raw`\u{zz}`, ((s) => s[0])`\u{zz}`);
