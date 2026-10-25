function calculate(a) {
    return [a + [3], a * 2];
}
let result;
for (let i = 0; i < 500; i++) {
    result = calculate([1, 2]);
}
console.log(result[0], String(result[1]));
