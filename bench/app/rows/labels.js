// The js-framework-benchmark's labels, shared by the Svelte and Solid versions.
const A = ["pretty", "large", "big", "small", "tall", "short", "long", "handsome", "plain", "quaint", "clean", "elegant", "easy", "angry", "crazy", "helpful", "mushy", "odd", "unsightly", "adorable", "important", "inexpensive", "cheap", "expensive", "fancy"];
const C = ["red", "yellow", "blue", "green", "pink", "brown", "purple", "brown", "white", "black", "orange"];
const N = ["table", "chair", "house", "bbq", "desk", "car", "pony", "cookie", "sandwich", "burger", "pizza", "mouse", "keyboard"];
const r = (n) => Math.round(Math.random() * 1000) % n;
let next = 1;
export const labels = (count) => Array.from({ length: count }, () => ({ id: next++, label: `${A[r(A.length)]} ${C[r(C.length)]} ${N[r(N.length)]}` }));
/** Rows a server rendered: new ones are numbered after them. */
export const resumed = (rows) => { next = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1; return rows; };
