// An assignment to a local whose value is a logical or conditional expression that reads the local itself
// (Node's net: options = options._handle || options.handle || options).
function or() { let o = { p: 1 }; o = o.a || o.b || o; return o.p; }
function nullish() { let o = { p: 2 }; o = o.a ?? o; return o.p; }
function and() { let o = 5; o = o && o + 1; return o; }
function cond() { let o = { p: 7 }; o = o.a ? 1 : (o.b || o); return o.p; }
function chained() { let o = 0; let q = 3; q = o = q || o; return [o, q].join(','); }
console.log(or(), nullish(), and(), cond(), chained());
