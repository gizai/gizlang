// Lone surrogates and surrogate pairs: no operation aborts, a pair built from halves is the one character, and a
// UTF-8 encoder writes a lone one as U+FFFD.
const s = "a\ud800b";
const tries = {
  join: () => [s, s].join(s).length,
  upper: () => s.toUpperCase().length,
  key: () => { const o = {}; o[s] = 1; return Object.keys(o)[0].length; },
  template: () => `${s}x`.length,
  split: () => s.split("").length,
  splitSep: () => (s + "," + s).split(",").length,
  replace: () => s.replace("b", "c").length,
  indexOf: () => s.indexOf("b"),
  map: () => new Map([[s, 1]]).get(s),
  number: () => Number(s),
  encode: () => encodeURIComponent("x"),
  wellFormed: () => s.isWellFormed() + "," + s.toWellFormed().length,
  normalize: () => s.normalize().length,
  localeCompare: () => s.localeCompare("a"),
  regex: () => /b/.test(s),
  padEnd: () => s.padEnd(6, s).length,
  repeat: () => s.repeat(3).length,
  trim: () => (" " + s + " ").trim().length,
  error: () => { try { throw new Error(s); } catch (e) { return e.message.length; } },
  codePointAt: () => s.codePointAt(1),
};
for (const [name, f] of Object.entries(tries)) { try { console.log(name, f()); } catch (e) { console.log(name, "threw", e.name); } }
const hi = "\ud83d", lo = "\ude00";
const joined = [hi + lo, `${hi}${lo}`, [hi, lo].join(""), "😀".slice(0, 1) + "😀".slice(1), hi.concat(lo), JSON.parse('"\\ud83d\\ude00"')];
console.log(joined.map((s) => s === "😀" && s.length === 2).join());
console.log([hi], [lo + hi], JSON.stringify(lo + hi), JSON.stringify(hi + lo), (lo + hi).length);
console.log(String.fromCharCode(0xd83d, 0xde00) === "😀", "😀".split("").length, [..."😀"].length);
