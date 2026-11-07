// trim, trimStart and trimEnd remove ECMAScript white space by code point: a character whose UTF-8 form ends in the
// byte A0 (술 is EC 88 A0) stays whole, and U+00A0, U+3000 and U+FEFF are removed. Number, parseInt and parseFloat skip
// the same white space.
function units(v) { var c = []; for (var i = 0; i < v.length; i++) c.push(v.charCodeAt(i).toString(16)); return v.length + " " + c.join(" "); }
console.log(units("과학과 기술 ".trim()));
console.log(units("과학과 기술".trimEnd()));
console.log(units(" 　﻿ 기술   ".trim()));
console.log(units(" 기술".trimStart()));
console.log(units("기술 ".trimEnd()));
console.log(units("  ".trim()));
console.log(Number("  12 　"), parseInt(" 12"), parseFloat("﻿1.5"), Number("술"), Number(" "), +" 7 ");
