// A type-only import, both forms, and a value import of a sibling TypeScript file.
import type { Greeting } from "./lib.ts";
import { type Greeting as Named, greet } from "./lib.ts";
const g: Greeting = { name: "node" };
const h: Named = { name: "bun" };
console.log(greet(g));
console.log(greet(h));
