class Shape { constructor(n) { this.n = n; } area() { return 0; } describe() { return this.constructor.name + ":" + this.area().toFixed(1); } }
class Rect extends Shape { constructor(w, h) { super("rect"); this.w = w; this.h = h; } area() { return this.w * this.h; } }
class Circle extends Shape { constructor(r) { super("circle"); this.r = r; } area() { return Math.PI * this.r * this.r; } }
class Square extends Rect { constructor(s) { super(s, s); } }
let total = 0;
for (let r = 0; r < 30; r++) {
  const shapes = []; for (let i = 0; i < 10000; i++) shapes.push(i % 3 === 0 ? new Rect(i % 10, 2) : i % 3 === 1 ? new Circle(i % 5) : new Square(i % 4));
  for (const s of shapes) total += s.area();
  total += shapes.slice(0, 2000).map(s => s.describe()).join(",").length;
}
console.log(Math.round(total));
