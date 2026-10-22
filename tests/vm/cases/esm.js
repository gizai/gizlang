// An ES module: imports are hoisted, names are bindings of the other module, and import.meta describes this one.
import { answer, bump, counter, shown, Shape } from './modules/esm.mjs';
import main, * as all from './modules/esm.mjs';
import plain from './modules/plain.cjs';

export const total = answer + 1;
export default class Local {}
console.log(answer, all.counter, bump(), all.counter, shown, new Shape() instanceof Shape, total);
console.log(main(), typeof all.default, Object.keys(all).includes('bump'), plain(3), import.meta.url.endsWith('/esm.js'));
const again = await import('./modules/esm.mjs');
console.log(again === all, await Promise.resolve('awaited'));
