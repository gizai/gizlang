class Point {
    constructor(x, y) { this.x = x; this.y = y; }
}
let s = 0;
for (let i = 0; i < 20000000; i++) {
    const p = new Point(i, i + 1);
    s = (s + p.x * 3 + p.y) % 1000003;
}
console.log(s);
