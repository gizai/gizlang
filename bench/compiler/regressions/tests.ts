// The hidden tests for invoice.ts; tests.giz checks the same facts.
import { addLine, discounted, largest, meanUnitPrice, money, parseQuantity, render, subtotal, total, type Invoice } from "./invoice.ts";

function sample(): Invoice {
    return { customer: "Ada", lines: [{ sku: "pen", quantity: 2, cents: 150 }, { sku: "book", quantity: 1, cents: 300 }], discount: { kind: "none" } };
}
const tests: Record<string, () => boolean> = {
    subtotal: () => subtotal(sample().lines) === 600,
    discounts: () => discounted(1000, { kind: "percent", rate: 10 }) === 900 && discounted(1000, { kind: "fixed", off: 1500 }) === 0
        && discounted(1000, { kind: "fixed", off: 250 }) === 750 && discounted(1000, { kind: "none" }) === 1000,
    mean: () => {
        const mean = meanUnitPrice([{ sku: "a", quantity: 1, cents: 100 }, { sku: "b", quantity: 2, cents: 101 }]);
        return meanUnitPrice(sample().lines) === 200 && mean > 100.66 && mean < 100.67;
    },
    largest: () => largest(sample().lines) === 0,
    parse: () => {
        const twelve = parseQuantity("12"), bad = parseQuantity("1x"), empty = parseQuantity("");
        return twelve.kind === "ok" && twelve.value === 12 && bad.kind === "err" && bad.error === "not a number: 1x"
            && empty.kind === "err" && empty.error === "empty";
    },
    addLine: () => {
        const original = sample();
        const next = addLine(original, "ink", "3", 99);
        return next.kind === "ok" && next.value.lines.length === 3 && original.lines.length === 2 && total(next.value) === 897;
    },
    money: () => money(1205) === "12.05" && money(7) === "0.07" && money(100) === "1.00",
    render: () => render({ customer: "Ada", lines: sample().lines, discount: { kind: "percent", rate: 50 } }) === "Invoice for Ada\npen x2 3.00\nbook x1 3.00\nTotal 3.00\n",
};
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
    let passed = false;
    try { passed = test(); } catch { passed = false; }
    if (!passed) { console.log("fail " + name); failed++; }
}
process.exit(failed ? 1 : 0);
