import plain, { extra } from './plain.cjs';
import * as bns from './b.cjs';
import data from './data.json' with { type: 'json' };
export const answer = plain(21);
export let counter = 0;
export function bump() { counter += 1; return counter; }
export class Shape { area() { return 0; } }
export const { first, second: renamed } = { first: 1, second: 2 };
const hidden = 'h';
export { hidden as shown, extra };
export default function main() { return 'default'; }
export * from './b.cjs';
export * as ns from './b.cjs';
export const meta = import.meta.url.endsWith('/modules/esm.mjs') && import.meta.dirname.endsWith('/modules');
export const fromJson = data.name;
export const bnsName = bns.name;
