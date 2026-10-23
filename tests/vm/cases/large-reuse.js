// Large arrays and buffers made and dropped again and again: a new one reuses a dead one's range, and must read as
// new (holes, zero bytes), while live ones keep their contents.
let keep = [];
let total = 0;
let fresh = true;
for (let r = 0; r < 300; r++) {
    const n = 2000 + (r % 4) * 3000;
    const a = new Array(n);
    for (let i = 0; i < n; i += 7) { if (a[i] !== undefined) { fresh = false; } a[i] = i + r; }
    const b = new Uint8Array(n * 8);
    for (let i = 0; i < b.length; i += 997) { if (b[i] !== 0) { fresh = false; } b[i] = 255; }
    total += a.length + b[0] + (a[7] | 0);
    if (r % 50 === 0) { keep.push(a); }
}
let kept = 0;
for (const a of keep) { kept += a[7]; }
console.log(total, fresh, keep.length, kept);
