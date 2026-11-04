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
const day = new Date(Date.UTC(2024, 0, 15, 13, 5));
for (const tag of ["ko-KR", "de-DE"]) {
  const money = tag === "ko-KR" ? "KRW" : "EUR";
  console.log(new Intl.NumberFormat(tag).format(1234567.891), new Intl.NumberFormat(tag, { style: "currency", currency: money }).format(42500), new Intl.NumberFormat(tag, { style: "percent" }).format(0.256));
  console.log(new Intl.NumberFormat(tag, { notation: "compact" }).format(12345), new Intl.NumberFormat(tag, { notation: "compact" }).format(1234567));
  console.log(new Intl.DateTimeFormat(tag, { timeZone: "UTC" }).format(day), "|", new Intl.DateTimeFormat(tag, { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(day));
  console.log(new Intl.RelativeTimeFormat(tag).format(-3, "day"), "|", new Intl.ListFormat(tag).format(["a", "b", "c"]), "|", new Intl.NumberFormat(tag).resolvedOptions().locale);
}
// Date's toLocale*String and String's localeCompare are Intl's DateTimeFormat and Collator.
const noon = new Date(Date.UTC(2024, 0, 15, 13, 5, 9));
console.log(noon.toLocaleString("en-US", { timeZone: "UTC" }), "|", noon.toLocaleDateString("de-DE", { timeZone: "UTC" }), "|", noon.toLocaleTimeString("en-GB", { timeZone: "UTC" }));
console.log(noon.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" }), "|", noon.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "+09:00" }));
console.log("a".localeCompare("B"), "a".localeCompare("A", "en", { sensitivity: "base" }), "ä".localeCompare("z", "de"), "10".localeCompare("9", undefined, { numeric: true }));
try { noon.toLocaleString("en", { timeZone: "Nowhere/City" }); } catch (e) { console.log(e.constructor.name); }
