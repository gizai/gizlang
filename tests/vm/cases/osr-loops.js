// A script's loops compile one by one from their headers (OSR): each graph stops where its outermost loop ends, and
// the next loop compiles with its own feedback. Nested loops, labels and a throw after a loop keep their meaning.
const pts = [];
for (let i = 0; i < 20000; i++) { pts.push({ x: i, y: i * 2 }); }
let sum = 0;
for (const p of pts) { sum += p.x + p.y; }
let words = 0;
outer: for (let i = 0; i < 300; i++) {
    for (let j = 0; j < 100; j++) {
        if (j === i % 7) { continue outer; }
        if (i === 250) { break outer; }
        words += j;
    }
}
let t = "";
for (let i = 0; i < 5000; i++) { t += String(i % 10); }
try {
    for (let i = 0; i < 4000; i++) { if (i === 3999) { throw new Error("late " + i); } }
} catch (e) { console.log(e.message); }
console.log(sum, words, t.length, t.slice(-4));
