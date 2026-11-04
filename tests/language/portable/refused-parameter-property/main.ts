// Node runs no parameter properties.
class Counter { constructor(private count: number) {} get value(): number { return this.count; } }
console.log(new Counter(2).value);
