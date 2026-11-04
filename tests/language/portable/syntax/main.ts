// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// TypeScript forms Gizlang reads as Node does: a field of literal kinds in a plain record, `match`, `mut` and `effects`
// as names, an object type argument, `export type { … } from`, a regex right after `=>`, `do … while`, an object
// literal's method, and a const array that a function changes.
export type { Shape } from "./lib.ts";
import { area, type Shape } from "./lib.ts";
const shapes: Shape[] = [{ kind: "square", size: 2 }, { kind: "circle", size: 1 }];
console.log(shapes.map((s) => `${s.kind} ${area(s)}`).join(", "));
const match = "10-20".split("-");
const mut = match[0];
const effects = match[1];
console.log(`${mut} ${effects}`);
const sizes = new Map<string, { size: number }>();
sizes.set("a", { size: 3 });
console.log(`${sizes.get("a")?.size ?? 0}`);
const digits = (s: string): boolean => /^\d+$/.test(s);
console.log(`${digits("42")} ${digits("4x")}`);
let left = 3;
do { left -= 2; } while (left > 5);
console.log(left);
const seen: string[] = [];
const note = (s: string): void => { seen.push(s); };
note("a"); note("b");
console.log(seen.join("+"));
type Finder = { find(name: string): string };
const finder: Finder = { find(name: string): string { return name.toUpperCase(); } };
console.log(finder.find("ok"));
