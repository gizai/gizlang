// A TypeScript module that a Gizlang program loads (main.giz).
export enum Kind { Square = "square", Circle = "circle" }
export interface Shape { kind: Kind; size: number; }
export class Area {
  constructor(private readonly scale: number) {}
  of(s: Shape): number { return s.kind === Kind.Square ? s.size * s.size * this.scale : Math.PI * s.size * s.size * this.scale; }
}
export function largest(shapes: Shape[]): Shape { return shapes.reduce((a, b) => (new Area(1).of(a) >= new Area(1).of(b) ? a : b)); }
export async function later<T>(value: T, ms: number): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
export function fail(why: string): never { throw new RangeError(why); }
export function bytes(data: Uint8Array): Uint8Array { return data.map((b) => b + 1); }
