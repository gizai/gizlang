// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// `using x = e` disposes x at every exit of its block, as TypeScript 5.2 does: the end, a return, a break and a throw,
// two of them in reverse order, the same on giz, Node and Bun. A class's `[Symbol.dispose]()` is what it calls.
class Held {
    name: string;
    constructor(name: string) { this.name = name; }
    [Symbol.dispose](): void { console.log(`dispose ${this.name}`); }
}
function ends(): void {
    using a = new Held("a");
    using b = new Held("b");
    console.log("body");
}
function returns(n: number): number {
    using r = new Held("r");
    if (n > 0) { return n; }
    console.log("past");
    return 0;
}
function fails(): void {
    using f = new Held("f");
    throw new Error("boom");
}
function run(): void {
    ends();
    console.log(returns(2));
    for (const i of [1, 2]) {
        using l = new Held(`loop ${i}`);
        if (i === 1) { continue; }
        break;
    }
    try { fails(); } catch (e) { console.log("caught"); }
}
run();
