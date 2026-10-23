// typeof at a site that saw one kind of value is that kind's name, and stays right when another kind comes later.
function kind(v) { return typeof v; }
const seen = [];
for (let i = 0; i < 3000; i++) seen.push(kind(() => i));
console.log(seen.length, seen[0], seen[2999]);
const later = [kind("s"), kind(1), kind(1.5), kind(undefined), kind(null), kind({}), kind([]), kind(Math.max), kind(kind.bind(null)), kind(10n), kind(Symbol("x"))];
console.log(later.join(" "));
function isFn(v) { return typeof v === "function"; }
let n = 0;
for (let i = 0; i < 3000; i++) if (isFn(i % 2 ? () => 1 : "x")) n++;
console.log(n, isFn(class {}), isFn(new Proxy(function () {}, {})), isFn(new Proxy({}, {})));
