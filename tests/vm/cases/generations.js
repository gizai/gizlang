// Old objects that take young values across many minor collections: each store must mark its card, or a later
// read finds a freed object (--gc-stress checks each minor collection).
function* gen() {
    const acc = [];
    while (true) {
        const x = yield acc.length;
        acc.push([x, String(x)]);
    }
}
function counter() {
    const seen = [];
    return (v) => { seen.push(v); return seen.length; };
}
const oldList = new Array(64).fill(null);
const oldMap = {};
const oldBox = {};
const g = gen();
g.next();
const add = counter();
let last = null;
for (let i = 0; i < 8000; i++) {
    const young = [i, String(i)];
    oldList[i % 64] = young;
    oldMap["k" + (i % 97)] = [i, young];
    oldBox.last = { i: i };
    oldBox["a" + (i % 7)] = young;
    last = young;
    if (i % 1000 === 0) {
        g.next(i);
        add([i, String(i)]);
        oldList.unshift(["in", i]);
        oldList.pop();
    }
}
let s = 0;
for (const v of oldList) { if (v[0] !== "in") { s += v[0]; } }
console.log(s, oldList.length);
let t = 0;
for (const k in oldMap) { t += Number(oldMap[k][1][1]); }
console.log(t);
console.log(oldBox.last.i, last[1], [0, 1, 2, 3, 4, 5, 6].map((k) => oldBox["a" + k][1]).join(","));
console.log(g.next(-1).value, add(["end"]));
