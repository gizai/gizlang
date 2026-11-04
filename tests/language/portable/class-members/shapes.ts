// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A module's class: its constructor and its static methods reach the module's private functions, as its methods do.
import { createHash } from "node:crypto";

/** The length of TEXT, or the number itself. */
function size(value: string | number): number { return typeof value === "string" ? value.length : value; }

class Counter {
    update(value: string | number): number { return size(value) + 1; }
}

export class Shape {
    name: string;
    width: number;
    private sides: number[] = [1, 2, 3];
    constructor(name: string) {
        const label = name + "!";
        this.name = label;
        this.width = size(label) + size(4);
    }
    static digest(text: string): string {
        const salted = text + "x";
        const hash = createHash("sha256").update(salted);
        return hash.digest("hex").slice(0, 8);
    }
    static counted(text: string): number {
        const named = text + "y";
        return new Counter().update(named);
    }
    static async made(name: string): Promise<Shape> { return new Shape(name); }
    /** The first side of length LEAST at least, else 0: an async method returns from a loop. */
    async side(least: number): Promise<number> {
        for (const s of this.sides) { if (s >= least) { return s; } }
        return 0;
    }
    async sides2(least: number): Promise<number> {
        if (least < 0) { return -1; }
        return (await this.side(least)) * 2;
    }
}

/** An instance whose field holds a function, and an optional field that empties again. */
export class Tab {
    send: (text: string) => string;
    next: number | undefined = 1;
    constructor(send: (text: string) => string) { this.send = send; }
    said(text: string): string { const out = this.send(text); this.next = undefined; return out; }
}
