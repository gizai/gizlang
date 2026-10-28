// A required module with a syntax error: stderr shows its line and a caret under the token, as Node does.
console.log("before");
require("./modules/syntax-error.cjs");
