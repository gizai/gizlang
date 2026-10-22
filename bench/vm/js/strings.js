let words = []; for (let i = 0; i < 5000; i++) words.push("w" + (i * 7919 % 1000));
let total = 0;
for (let r = 0; r < 100; r++) {
  const text = words.join(" ");
  const parts = text.split(" ");
  const up = text.replace(/w(\d)/g, (m, d) => "W" + d).toUpperCase();
  total += parts.length + up.indexOf("W99") + `${r}:${parts[r]}`.length + text.slice(10, 50).trim().length;
  for (const p of parts) if (p.startsWith("w1") && p.endsWith("3")) total++;
}
console.log(total);
