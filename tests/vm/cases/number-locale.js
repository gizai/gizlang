// Number.prototype.toLocaleString: CLDR's decimal pattern of the locale, at most 3 fraction digits.
console.log((12345.678).toLocaleString(), (12345.678).toLocaleString("en-US"), (1234567.891).toLocaleString("de-DE"));
console.log((0.5).toLocaleString("fr"), (-1e6).toLocaleString(["en-IN"]), (42).toLocaleString(), NaN.toLocaleString());
console.log((1.23456).toLocaleString("en"), (Infinity).toLocaleString());
