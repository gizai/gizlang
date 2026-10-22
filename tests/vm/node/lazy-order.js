// Output keeps the program's order when Node's lib starts in the middle (structuredClone starts it).
console.log("before");
console.log("clone", structuredClone({a: [1]}).a[0]);
console.log("after");
setTimeout(() => console.log("timer"), 1);
Promise.resolve().then(() => console.log("job"));
