// A number divides to a fraction on every host; Math.trunc drops it.
const total: number = 5;
const parts: number = 2;
console.log(total / parts);
console.log(Math.trunc(total / parts));
console.log(`${total * parts} items`);
