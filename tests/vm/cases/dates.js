// Date: construction, the UTC and local fields, setters, text forms, parsing, and conversion. Local times use the
// host's zone, so this case prints only what does not depend on it, and compares local forms with UTC through
// getTimezoneOffset.
"use strict";
const t = Date.UTC(2026, 9, 20, 3, 4, 5, 678);
const d = new Date(t);
console.log(t, d.getTime(), d.valueOf(), +d, typeof Date.now(), Date.now() > 1.7e12);
console.log(d.toISOString(), JSON.stringify(d), JSON.stringify({ d }));
console.log(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes(),
    d.getUTCSeconds(), d.getUTCMilliseconds());
console.log(d.toUTCString(), d.toGMTString === d.toUTCString);
console.log(Object.prototype.toString.call(d), d instanceof Date, typeof d, d.constructor === Date);

// Local fields agree with UTC shifted by the offset.
const off = d.getTimezoneOffset();
const shifted = new Date(t - off * 60000);
console.log(d.getHours() === shifted.getUTCHours(), d.getDate() === shifted.getUTCDate(),
    d.getFullYear() === shifted.getUTCFullYear(), d.getDay() === shifted.getUTCDay());
console.log(new Date(2026, 9, 20, 12, 0, 0).getHours(), new Date(2026, 0).getMonth(), new Date(2026, 0).getDate());
console.log(new Date(2026, 12, 1).getFullYear(), new Date(2026, -1, 1).getMonth(), new Date(99, 0).getFullYear());
console.log(d.toString().slice(0, 15) === d.toDateString(), d.toString().endsWith(d.toTimeString()));
console.log(d.toTimeString().includes(" GMT"), d.toTimeString().endsWith(")"));
console.log(typeof Date(), Date().length > 20);

// Setters return the new time value.
const s = new Date(Date.UTC(2020, 0, 31));
console.log(s.setUTCMonth(1), s.toISOString());
console.log(s.setUTCDate(0), s.toISOString());
console.log(s.setUTCHours(25, 61, 61, 1001), s.toISOString());
console.log(s.setUTCFullYear(2000, 1, 29), s.toISOString());
console.log(s.setTime(0), s.toISOString(), s.setUTCMilliseconds(-1), s.toISOString());
const l = new Date(2026, 0, 1, 10);
l.setHours(23, 59);
l.setDate(15);
l.setMonth(5);
l.setFullYear(2027);
console.log(l.getFullYear(), l.getMonth(), l.getDate(), l.getHours(), l.getMinutes());

// Invalid dates.
const bad = new Date(NaN);
console.log(bad.getTime(), String(bad), bad.getFullYear(), JSON.stringify(bad), bad.setUTCHours(1));
try { bad.toISOString(); } catch (e) { console.log(e.name, e.message); }
console.log(new Date(8.64e15).getTime(), new Date(8.64e15 + 1).getTime(), new Date("nope").getTime());
console.log(bad.setUTCFullYear(2001), bad.toISOString());

// Parsing: the ISO forms (a date alone is UTC), the toString and toUTCString forms, and the legacy forms.
const parsed = ["2026-10-20", "2026-10", "2026", "2026-10-20T03:04:05Z", "2026-10-20T03:04:05.678Z",
    "2026-10-20T03:04:05.6Z", "2026-10-20T12:04:05+09:00", "2026-10-20T03:04Z", "+002026-10-20T00:00:00Z",
    "-000001-01-01T00:00:00Z", "2026-13-01", "2026-10-20T25:00Z", "Tue, 20 Oct 2026 03:04:05 GMT",
    "Tue Oct 20 2026 12:04:05 GMT+0900 (Korean Standard Time)", "Oct 20 2026 03:04:05 GMT", "20 October 2026 UTC",
    "2026-10-20T24:00:00Z", ""];
for (const p of parsed) { console.log(JSON.stringify(p), Date.parse(p)); }
console.log(Date.parse(d.toString()) === t - 678, Date.parse(d.toUTCString()) === t - 678,
    Date.parse(d.toISOString()) === t);
console.log(new Date("2026-10-20T00:00:00").getTime() === new Date(2026, 9, 20).getTime());

// Years outside 0-9999.
console.log(new Date(Date.UTC(-1, 0)).toISOString(), new Date(Date.UTC(10000, 0)).toISOString(),
    new Date(Date.UTC(5, 0)).getUTCFullYear(), new Date(-62198755200000).toISOString());

// Conversion: a Date's default hint is string.
console.log(typeof (d + 1), d - 1 === t - 1, `${d}` === d.toString(), d[Symbol.toPrimitive]("number") === t);
console.log(new Date(d).getTime() === t, new Date("2026-10-20T03:04:05.678Z").getTime() === t);
try { d[Symbol.toPrimitive]("bad"); } catch (e) { console.log(e.name); }
try { Date.prototype.getTime.call({}); } catch (e) { console.log(e.name, e.message); }
class Stamp extends Date { label() { return `stamp ${this.getUTCFullYear()}`; } }
const st = new Stamp(t);
console.log(st.label(), st instanceof Date, st.toISOString());
console.log([new Date(3), new Date(1), new Date(2)].sort((a, b) => a - b).map(Number).join());
