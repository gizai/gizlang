class Counter {
    constructor() { this.n = 0; }
    add(k) { this.n = (this.n + k) % 1000003; return this.n; }
}
const c = new Counter();
let s = 0;
for (let i = 0; i < 100000000; i++) { s = c.add(i); }
console.log(s);
