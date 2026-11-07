// A promise settled with true: its reaction gets true as its value, as any other. A timer's arguments, true too.
Promise.resolve(true).then(function (v) { console.log("then", v); });
new Promise(function (resolve) { resolve(true); }).then(function (v) { console.log("constructor", v); });
Promise.reject(true).catch(function (v) { console.log("catch", v); });
setTimeout(function (a, b) { console.log("timer", a, b); }, 0, 1, true);
