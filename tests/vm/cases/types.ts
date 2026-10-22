interface Point { x: number; y?: number; readonly tag: string }
type Shape = "circle" | "square";
enum Color { Red, Green = 5, Blue }
const enum Dir { Up = "UP", Down = "DOWN" }
namespace Geo { export const PI2: number = 6.28; export function area(r: number): number { return r * r * 3.14; } }
declare const ENV: string;
abstract class Base<T> { abstract name(): string; protected constructor(public readonly id: number) {} hello(): string { return `${this.name()}#${this.id}`; } }
class Dog extends Base<string> implements Point { x = 1; y?: number; tag!: string; [k: string]: any; private static count: number = 0;
  constructor(id: number, private sound: string = "woof") { super(id); Dog.count++; }
  name(): string { return this.sound; } }
function first<T>(xs: T[]): T | undefined { return xs[0]; }
function over(a: string): string; function over(a: number): number; function over(a: any): any { return a; }
const id = <T,>(v: T): T => v;
const sum = (a: number, b: number = 2): number => a + b;
let s = "circle" as Shape; let n = <number>(42); let u = (null as any)!;
const opt = ({a: {b: 1}} as {a?: {b: number}})?.a?.b;
const d = new Dog(7);
console.log(d.hello(), d.x, Color.Green, Color[6], Color.Blue, Dir.Up, Geo.area(2), Geo.PI2);
console.log(first<number>([3,4]), over(5), id<string>("t"), sum(1), s, n, u, opt, Map<string, number> !== undefined);
const sat = { a: 1 } satisfies Record<string, number>; const c = [1, 2] as const;
for (let i: number = 0; i < 2; i++) { const [p, q]: [number, number] = [i, i * 2]; console.log(p + q); }
type Fn = (x: number) => number; const fns: Fn[] = [x => x * 2];
console.log(sat.a, c.length, fns[0](4), typeof ENV === "undefined" ? "noenv" : ENV);
class Bag { static [k: string]: unknown; static count(...items: number[]): number { return items.length; } }
const rest = (...xs: string[]): string => xs.join("-");
console.log(Bag.count(1, 2, 3), rest("a", "b"));
