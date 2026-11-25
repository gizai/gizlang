// Source nested deeper than the parser goes is an error the program catches, not the end of the process.
const deep = (open, close, n) => open.repeat(n) + "1" + close.repeat(n);
for (const [open, close] of [["(", ")"], ["[", "]"], ["!", ""], ["{", "}"], ["x=>", ""], ["a?b:", ""]]) {
    try { eval(deep(open, close, 100000)); console.log("ran"); } catch (e) { console.log("refused", open); }
}
console.log(eval(deep("(", ")", 100)));
