// Invoices: the TypeScript side of the regression benchmark (README.md).
// invoice.giz is the same program in Gizlang.
export type Result<T, E> = { kind: "ok"; value: T } | { kind: "err"; error: E };

export type Line = { sku: string; quantity: number; cents: number };
export type Discount = { kind: "none" } | { kind: "percent"; rate: number } | { kind: "fixed"; off: number };
export type Invoice = { customer: string; lines: Line[]; discount: Discount };

export function lineTotal(line: Line): number {
    return line.quantity * line.cents;
}
export function subtotal(lines: Line[]): number {
    let sum = 0;
    for (let index = 0; index < lines.length; index++) { sum = sum + lineTotal(lines[index]); }
    return sum;
}
export function discounted(amount: number, discount: Discount): number {
    switch (discount.kind) {
        case "none": return amount;
        case "percent": return amount - Math.trunc(amount * discount.rate / 100);
        case "fixed": if (discount.off > amount) { return 0; } return amount - discount.off;
    }
}
export function total(invoice: Invoice): number {
    return discounted(subtotal(invoice.lines), invoice.discount);
}
// The mean price per unit, in cents.
export function meanUnitPrice(lines: Line[]): number {
    let units = 0;
    for (let index = 0; index < lines.length; index++) { units = units + lines[index].quantity; }
    if (units === 0) { return 0; }
    return subtotal(lines) / units;
}
export function largest(lines: Line[]): number {
    let best = -1;
    for (let index = 0; index < lines.length; index++) {
        if (best < 0 || lineTotal(lines[index]) > lineTotal(lines[best])) { best = index; }
    }
    return best;
}
export function parseQuantity(text: string): Result<number, string> {
    if (text.length === 0) { return { kind: "err", error: "empty" }; }
    let value = 0;
    for (let index = 0; index < text.length; index++) {
        const digit = text.charCodeAt(index);
        if (digit < 48 || digit > 57) { return { kind: "err", error: "not a number: " + text }; }
        value = value * 10 + (digit - 48);
    }
    return { kind: "ok", value };
}
export function addLine(invoice: Invoice, sku: string, quantity: string, cents: number): Result<Invoice, string> {
    const count = parseQuantity(quantity);
    if (count.kind === "err") { return count; }
    const lines = [...invoice.lines];
    lines.push({ sku, quantity: count.value, cents });
    return { kind: "ok", value: { customer: invoice.customer, lines, discount: invoice.discount } };
}
export function money(cents: number): string {
    let fraction = String(cents % 100);
    if (cents % 100 < 10) { fraction = "0" + fraction; }
    return String(Math.trunc(cents / 100)) + "." + fraction;
}
export function render(invoice: Invoice): string {
    let text = "Invoice for " + invoice.customer + "\n";
    for (let index = 0; index < invoice.lines.length; index++) {
        const line = invoice.lines[index];
        text = text + line.sku + " x" + String(line.quantity) + " " + money(lineTotal(line)) + "\n";
    }
    return text + "Total " + money(total(invoice)) + "\n";
}
