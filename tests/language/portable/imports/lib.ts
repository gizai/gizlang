// A module of a TypeScript program: Node loads it as ./lib.ts.
export type Greeting = { name: string; };
export function greet(g: Greeting): string { return `hello ${g.name}`; }
