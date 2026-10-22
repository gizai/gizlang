// RegExp: literals, exec, flags, groups, and the String methods that take a pattern.
const show = (...a) => console.log(...a);
const m = /(\d+)-(\d+)/.exec("tel 555-1234 ok");
show(m[0], m[1], m[2], m.index, m.input, m.length);
show(/a/.test("cat"), /^a/.test("cat"), /A/i.test("cat"), /b$/m.test("a\nb\nc"));
show(/a/g.flags, /a/gimsuyd.flags, /a/.source, new RegExp("a/b").source, new RegExp("").source, String(/x\/y/g));
const g = /o/g;
show(g.test("foo"), g.lastIndex, g.test("foo"), g.lastIndex, g.test("foo"), g.lastIndex);
const y = /a/y;
y.lastIndex = 1;
show(y.test("ba"), y.lastIndex, y.test("ba"), y.lastIndex);
const named = /(?<year>\d{4})-(?<month>\d{2})/u.exec("on 2024-05-17");
show(named.groups.year, named.groups.month, named.index, Object.getPrototypeOf(named.groups));
show("a1b22c333".match(/\d+/g), "abc".match(/x/), "abc".match(/b/).index, "abc".match(/b/g));
show("2024-05-17".replace(/(\d+)-(\d+)-(\d+)/, "$3/$2/$1"), "aaa".replace(/a/g, "b"), "aaa".replace(/a/, "b"));
show("john smith".replace(/(?<f>\w+) (?<l>\w+)/, "$<l>, $<f>"), "abc".replace(/b/, "[$&|$`|$'|$$]"));
show("abc".replace(/(b)/, (all, p1, off, str) => `<${all}${p1}${off}${str}>`));
show("x-y_z".replace(/[-_](\w)/g, (_, c) => c.toUpperCase()), "aXbX".replaceAll(/x/gi, "."), "a.b".replaceAll(".", "!"));
show("a, b ,c".split(/\s*,\s*/), "abc".split(/(?:)/), "a1b2c".split(/(\d)/), "abc".split(/b/, 1), "".split(/x/), "".split(/(?:)/));
show("hello world".search(/o/), "hello".search(/z/), "ab".search(/(?:)/));
show([..."a1b2".matchAll(/\d/g)].map((x) => x[0] + x.index), [..."aXbx".matchAll(/x/gi)].length);
show(/(a)|(b)/.exec("b"), /(?:a|b)+/.exec("abab")[0], /a.c/s.test("a\nc"), /a.c/.test("a\nc"));
show(/\bfoo\b/.test("a foo b"), /[一-龥]+/.exec("中文abc")[0], /(\w)\1/.test("hello"), /(?<=\$)\d+/.exec("cost $42")[0]);
show(/^[\w.+-]+@[\w-]+\.[\w.]+$/.test("a.b+c@d-e.org"), /^(?:\d{1,3}\.){3}\d{1,3}$/.test("10.0.0.255"));
show("😀a😀".match(/a/)[0], "😀a".replace(/a/, "b"), "😀😀".split(/(?:)/u).length, /^.$/u.test("😀"), /^.$/.test("😀"));
show(/a/d.exec("ba").indices[0], /(?<n>a)/d.exec("ba").indices.groups.n);
show(typeof /a/, /a/ instanceof RegExp, Object.prototype.toString.call(/a/), RegExp("a", "g").global, new RegExp(/a/g).flags, new RegExp(/a/g, "i").flags);
show(/a/, [/b/g], { r: /c/i });
try { new RegExp("("); } catch (e) { show(e.name); }
try { new RegExp("a", "gg"); } catch (e) { show(e.name, e.message); }
try { "a".replaceAll(/a/, "b"); } catch (e) { show(e.name, e.message); }
try { "a".matchAll(/a/); } catch (e) { show(e.name, e.message); }
let n = 0;
for (let i = 0; i < 3; i++) { n += /x/.test("x") ? 1 : 0; }
show(n, "aBc".toLowerCase().match(/[a-c]/g).join(""), "x".match(/(y)?/));
