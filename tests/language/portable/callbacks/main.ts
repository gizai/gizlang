// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// TypeScript forms that GizWeb's own code uses, the same on every host: an index in a callback, a quoted key, an empty
// object type, a field narrowed by `!== undefined`, `??` after an index, an integer in a number union, a callback whose
// return type widens its result, a `string | undefined` where a wider union is expected, Response.json, and a function
// declared in a block.
type Empty = {};
type Item = { name: string; size?: number };
const names = ["a", "b", "c"];
console.log(names.map((n, i) => `${n}${i}`).join(","));
names.forEach((n, i) => { if (i > 0) { console.log(`${i}:${n}`); } });
console.log(names.some((n, i) => i === 2 && n === "c"));
const item: Item = { "name": "box", size: 3 };
if (item.size !== undefined && item.size > 2) { console.log(item.size + 1); }
const none: Empty = {};
console.log(Object.keys(none).length);
const keys = ["x"];
console.log(keys[4] ?? "-");
function show(v: string | number): string { return `${v}`; }
console.log(show(7));
const held: (string | undefined)[] = names.map((n, i): string | undefined => i === 1 ? undefined : n);
console.log(held.filter(v => v === undefined).length);
console.log("a-b-c".replace(/-/g, "+"));
function shown(v: string | number | undefined): string {
    if (v === undefined) { return "-"; }
    if (typeof v === "number") { return String(v); }
    return v;
}
const found = new Map<string, string>([["a", "x"]]);
console.log(`${shown(found.get("a"))} ${shown(found.get("b"))}`);
const answer = Response.json({ id: found.get("a") ?? "" }, { status: 201 });
// The media type: Bun adds `;charset=utf-8`, which the Fetch standard does not.
console.log(`${answer.status} ${(answer.headers.get("content-type") ?? "").split(";")[0]} ${await answer.text()}`);
function tally(): number {
    let n = 0;
    function add(by: number) { n = n + by; }
    add(2); add(3);
    return n;
}
console.log(tally());
