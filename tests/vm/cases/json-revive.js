// JSON.parse's reviver and JSON.stringify's replacer (ECMA-262 25.5.1.1, 25.5.2): neither was called.
const log = [];
const r = JSON.parse('["$","x",null,{"a":1}]', function (k, v) { log.push(k); return v === "$" ? 1 : v; });
console.log(JSON.stringify(r) + "|" + log.join(","));
// The holder is `this`, children come before their holder, and undefined deletes the key.
const seen = [];
const o = JSON.parse('{"a":{"b":2,"drop":3},"c":[4,5]}', function (k, v) {
  seen.push(k + ":" + (Array.isArray(this) ? "array" : typeof this));
  if (k === "drop") return undefined;
  return typeof v === "number" ? v * 10 : v;
});
console.log(JSON.stringify(o), seen.join(" "));
console.log(JSON.parse("7", (k, v) => (k === "" ? v + 1 : v)), JSON.parse('"s"', function (k, v) { return this[""] + k + v; }));
// A function replacer answers for each value, the top one first, with the holder as `this`.
const order = [];
console.log(JSON.stringify({ a: 1, b: [2, { c: 3 }], d: "x" }, function (k, v) {
  order.push(k === "" ? "(top)" : k);
  if (k === "d") return undefined;
  return typeof v === "number" ? v + 100 : v;
}), order.join(","));
// An array replacer names the keys an object gives, in its order, once each; arrays keep every element.
console.log(JSON.stringify({ a: 1, b: { a: 2, z: 3 }, c: [{ a: 4, c: 5 }], z: 6 }, ["z", "a", "a", 1, "b"]));
console.log(JSON.stringify({ 1: "one", x: 2 }, [1]), JSON.stringify([1, 2], ["0"]), JSON.stringify({ a: 1 }, null, 1));
