const v = []; for (let i = 0; i < 3000000; i++) v.push({ x: i, y: i % 7, label: "p" });
let t = 0; for (let r = 0; r < 10; r++) for (const p of v) t += p.x * p.y + p.label.length; console.log(t);
