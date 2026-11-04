// equals compares content on every host; JavaScript's === would compare identity.
import { equals } from "gizlang/core";
type Point = { x: number; y: number; };
const a: Point = { x: 1, y: 2 };
const b: Point = { x: 1, y: 2 };
const c: Point = { x: 2, y: 1 };
console.log(equals(a, b), equals(a, c));
