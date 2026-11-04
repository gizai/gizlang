// Mut<T> is `mut T`: the caller sees what the callee changes, as a TypeScript object is shared.
type Order = { lines: string[]; };
function add(order: Mut<Order>, line: string): void { order.lines.push(line); }
function take(): void {
    let order: Order = { lines: [] };
    add(order, "tea");
    add(order, "bread");
    console.log(order.lines.join(","));
}
take();
