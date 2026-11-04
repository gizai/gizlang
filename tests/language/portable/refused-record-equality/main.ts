// JavaScript compares objects by identity: a TypeScript file writes equals(a, b).
type P = { x: number; };
const a: P = { x: 1 };
const b: P = { x: 1 };
console.log(a === b);
