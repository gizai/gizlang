function* g(){ const x = yield 1; try { yield x*2; } finally { console.log("fin"); } }
const it = g(); console.log(it.next().value, it.next(5).value, it.return(9));
async function f(n){ await null; return n+1; }
f(1).then(v=>console.log("async", v));
(async()=>{ for await (const v of (async function*(){ yield 1; yield 2; })()) console.log("fa", v); })();
const m = new Map([[1,"a"],[2,"b"]]); console.log(m, [...m.keys()], new Set([1,2,2]).size);
console.log([3,1,2].sort(), "abc".toUpperCase().padStart(5,"-"), JSON.stringify({a:[1,{b:2}]}), JSON.parse('{"x":[1,2]}').x[1]);
console.log(/(\d+)-(\d+)/.exec("10-20").slice(1), "a,b,c".split(","), "x".repeat(3), Math.max(1,5,3), (255).toString(16), (3.14159).toFixed(2));
console.log(Object.entries({a:1,b:2}), new Date(0).toISOString(), typeof Symbol.iterator);
setTimeout(()=>console.log("timer"), 5); Promise.all([1,Promise.resolve(2)]).then(v=>console.log("all", v));
try { null.x } catch (e) { console.log(e instanceof TypeError) }
let s7=0; for(let i=0;i<=2000;i++){s7=(s7+i*7)%1003;} let t7=5; for(let i=0;i<3;i++){t7-=2;} const q7=[1,,3]; let r7=0; for(let i=0;i<4;i++){r7+=q7[i]===undefined?10:q7[i];} const w7=["ab","cde"]; console.log(s7, t7, 1/(t7*0), r7, q7[1.5], q7["2"], q7.length, w7[1].length, w7.length);
const own8={exec:(v)=>"own "+v}; const saved8=RegExp.prototype.exec; RegExp.prototype.exec=function(v){return "patched "+v;}; const p8=/b/.exec("abc"); RegExp.prototype.exec=saved8; let m8=0; for(let i=0;i<25;i++){m8+=i%7;} let z8=0; let n8=-4; let j8=-7; for(let i=0;i<2;i++){n8-=0; j8+=0;} console.log(own8.exec("x"), p8, /b/.exec(12+"b")[0], /(\d)/.exec(1234)[1], m8, 1/(n8%2), 5%z8, j8%3, 7.5%2, 0%5);
const r9=[0,1,2,3,4,5,6,7].map(()=>Math.random()); console.log(r9.every(v=>v>=0&&v<1), new Set(r9).size);
process.stdout.write("out "); process.stdout.write("w\n", () => {}); console.log("fd", process.stdout.fd, process.stderr.fd);
console.log(eval('1 + ' + '2'), eval("'a\\'b'"));
const lx = {else: 6, return: 4}; const lv = 2; console.log(lx.else / lv, lx.return / lv / 1, lx?.else / lv);
function cr() {
    // ends with a dot.
    return /^\s*?\/[\/\*]x/mg;
}
console.log(cr().test("  //x"));
