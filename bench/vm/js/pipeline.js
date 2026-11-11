// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A data path of an API: build records, serialize them, parse them back, filter, group by a key, sort and
// format the top groups. Its output is deterministic (no clock), so the VM and the reference must print the same.
const N = 200000;
const regions = ["north", "south", "east", "west", "central"];
let seed = 12345;
function next() {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed;
}
const records = [];
for (let i = 0; i < N; i++) {
  records.push({
    id: i,
    customer: "c" + (next() % 5000),
    region: regions[next() % regions.length],
    amount: (next() % 100000) / 100,
    tags: ["t" + (next() % 7), "t" + (next() % 11)],
    note: "order " + i + " via " + regions[i % 5],
  });
}
const text = JSON.stringify(records);
const parsed = JSON.parse(text);
const totals = new Map();
for (const r of parsed) {
  if (r.region === "north" || r.region === "east") {
    totals.set(r.customer, (totals.get(r.customer) || 0) + r.amount);
  }
}
const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
let check = 0;
for (const [k, v] of top) check = (check * 31 + k.length + Math.round(v * 100)) % 1000000007;
console.log("bytes", text.length, "groups", totals.size, "check", check);
for (const [k, v] of top.slice(0, 3)) console.log(k, v.toFixed(2));
