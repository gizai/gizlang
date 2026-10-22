console.log(typeof Intl, Object.prototype.toString.call(Intl));
console.log(new Intl.NumberFormat("en-US").format(1234567.891), new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(42.5));
console.log(Intl.NumberFormat().format(0.5), new Intl.NumberFormat(undefined, { style: "percent" }).format(0.256));
console.log(new Intl.DateTimeFormat("en-US", { timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 15, 13, 5))));
console.log(new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 15, 13, 5))));
console.log(new Intl.PluralRules("en-US").select(1), new Intl.PluralRules("en-US", { type: "ordinal" }).select(2));
console.log(new Intl.RelativeTimeFormat("en").format(-3, "day"), new Intl.ListFormat("en").format(["a", "b", "c"]));
console.log(["b", "a", "C"].sort(new Intl.Collator("en").compare).join(), [...new Intl.Segmenter("en", { granularity: "word" }).segment("Hi there!")].filter(s => s.isWordLike).map(s => s.segment).join("|"));
console.log(new Intl.Locale("en-Latn-US").language, Intl.getCanonicalLocales("EN-us")[0], new Intl.DisplayNames("en", { type: "region" }).of("US"));
try { Intl.PluralRules(); } catch (e) { console.log(e.constructor.name); }
console.log(Intl.DateTimeFormat.prototype.constructor === Intl.DateTimeFormat, new Intl.NumberFormat().resolvedOptions().locale);
