// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// `re.exec(text)` is the match and its groups' text, a group that took no part is undefined, and no match is null.
const order = /^\s*(\w+)(?:\s+(asc|desc))?\s*$/i;
for (const term of ["done desc", " text ", "-x"]) {
    const m = order.exec(term);
    if (m === null) { console.log("no match"); continue; }
    console.log(`${m[1]!} ${m[2] ?? "asc"} ${m[2] !== undefined}`);
}
console.log(/<h1>(.*?)<\/h1>/.exec("<h1>Hi</h1>")?.[1] ?? "");
console.log(/^\s*/.exec("  x")![0]!.length);
console.log("a-b-c".replace(/-/, "+"), "a-b-c".replace(/-/g, "+"), "x1y2".replace(/(\d)/g, "<$1>"), "a.b".replaceAll(/\./g, "$&$&"));
const codes: string[] = [];
console.log("a `x` b `yz`".replace(/`([^`]+)`/g, (_all, code: string) => { codes.push(code); return `#${codes.length}`; }), codes.join(","));
console.log("k=v; a=b".replace(/(\w)=(\w)/, (all, k: string, v: string) => `${v}=${k}(${all})`));
