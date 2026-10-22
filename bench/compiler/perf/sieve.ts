const n = 20000000; const p = []; for (let i = 0; i <= n; i++) p.push(true); let c = 0;
for (let i = 2; i <= n; i++) if (p[i]) { c++; for (let j = i * i; j <= n; j += i) p[j] = false; }
console.log(c);
