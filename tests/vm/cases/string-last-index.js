// lastIndexOf starts at fromIndex (clamped; NaN is the end), in ASCII and non-ASCII text; and index reads in a long
// non-ASCII text keep their place forward and back (object.giz walk).
const a = "abcabcabc";
console.log(a.lastIndexOf("abc"), a.lastIndexOf("abc", 5), a.lastIndexOf("abc", 2), a.lastIndexOf("abc", -4), a.lastIndexOf("abc", NaN), a.lastIndexOf("c", 100), a.lastIndexOf("", 4));
const u = "éabé".repeat(100) + "end";
console.log(u.lastIndexOf("é"), u.lastIndexOf("é", 10), u.lastIndexOf("ab", 6), u.lastIndexOf("end", 3), u.length);
let sum = 0;
for (let i = 0; i < u.length; i++) { sum += u.charCodeAt(i); }
for (let i = u.length - 1; i >= 0; i -= 7) { sum += u.charCodeAt(i) + u.substring(i - 3, i).length; }
console.log(sum, u.indexOf("end"), u.slice(398, 402), u.codePointAt(4));
