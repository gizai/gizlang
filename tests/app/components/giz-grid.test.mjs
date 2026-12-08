// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeFrame, frameRows, display, wire, parseTSV, toTSV, toHTML, fillSeries, summarize, invert, lookOf, pivotLayout, compare,
  reduceOf, cubeOf, fromCube, CUBE_STEPS, bucketX, mercator, latitudeOf, tilesOf, norm, inRange, pivotLines, shownAs, rankedRows, measureLabel, referenceLines, trendOf, waterfallOf, sparkNumbers, bandRuns, moveRows, jsonRows, toInput, fromInput, numberOf, inputFilters, ofFields, fuzzy, choiceHue,
} from "../../../app/components/giz-grid.js";

/** A GZV1 frame as app/view.giz `frame` writes it. */
function frameOf(head, columns, n) {
  const parts = [];
  const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; };
  const text = new TextEncoder();
  const h = text.encode(JSON.stringify({ ...head, columns: columns.map(({ name, type, enc }) => ({ name, type, enc })) }));
  parts.push(text.encode("GZV1"), u32(h.length), h);
  for (const c of columns) {
    const nulls = new Uint8Array(Math.ceil(n / 8));
    c.values.forEach((v, i) => { if (v === null) nulls[i >> 3] |= 1 << (i & 7); });
    parts.push(nulls);
    if (c.enc === "i64" || c.enc === "f64") {
      const b = new Uint8Array(8 * n), d = new DataView(b.buffer);
      c.values.forEach((v, i) => (c.enc === "i64" ? d.setBigInt64(8 * i, BigInt(v ?? 0), true) : d.setFloat64(8 * i, v ?? 0, true)));
      parts.push(b);
    } else if (c.enc === "bool") parts.push(Uint8Array.from(c.values.map((v) => (v ? 1 : 0))));
    else {
      const dict = [...new Set(c.values.filter((v) => v !== null))];
      parts.push(u32(dict.length));
      for (const s of dict) { const e = text.encode(s); parts.push(u32(e.length), e); }
      for (const v of c.values) parts.push(u32(v === null ? 0 : dict.indexOf(v)));
    }
  }
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out.buffer;
}

test("a frame decodes to typed columns with their NULLs", () => {
  const buf = frameOf({ rows: 3, total: 10, from: 4, keys: ["id"] }, [
    { name: "id", type: "int", enc: "i64", values: [5, 6, 7] },
    { name: "price", type: "float", enc: "f64", values: [1.5, null, -2] },
    { name: "done", type: "boolean", enc: "bool", values: [true, false, null] },
    { name: "name", type: "text", enc: "text", values: ["a", null, "a"] },
  ], 3);
  const f = decodeFrame(buf);
  assert.equal(f.head.total, 10);
  assert.equal(f.head.from, 4);
  assert.deepEqual(frameRows(f), [[5, 1.5, true, "a"], [6, null, false, null], [7, -2, null, "a"]]);
});

test("a time reads as SQL writes it, with an offset of hours or none", () => {
  const t = Date.UTC(2026, 10, 2);
  for (const v of ["2026-11-02 00:00:00+00", "2026-11-02 02:00:00+02:00", "2026-11-02T00:00:00Z", "2026-11-02 00:00:00"]) assert.equal(numberOf(v, "time"), t, v);
  assert.equal(numberOf("2026-11-02", "date"), t);
});
test("a frame refuses bytes that are not one", () => {
  assert.throws(() => decodeFrame(new TextEncoder().encode("JSON{}").buffer));
});

test("clipboard text keeps tabs, new lines and quotes in cells", () => {
  const rows = [["a", "b\tc"], ['say "hi"', "line\nnext"]];
  assert.deepEqual(parseTSV(toTSV(rows)), rows);
  assert.deepEqual(parseTSV("1\t2\r\n3\t4\r\n"), [["1", "2"], ["3", "4"]]);
  assert.match(toHTML([["<b>", "&"]], ["x", "y"]), /&lt;b&gt;.*&amp;/s);
});

test("a fill continues a numeric step, a date step and a text with a number", () => {
  assert.deepEqual(fillSeries([1, 3], 3, "int"), [5, 7, 9]);
  assert.deepEqual(fillSeries(["2026-01-30", "2026-01-31"], 2, "date"), ["2026-02-01", "2026-02-02"]);
  assert.deepEqual(fillSeries(["Q1"], 2, "text"), ["Q2", "Q3"]);
  assert.deepEqual(fillSeries(["x", "y"], 3, "text"), ["x", "y", "x"]);
});

test("a selection summary counts values and sums numbers", () => {
  const s = summarize([1, 2, null, 3, "x"]);
  assert.equal(s.count, 4);
  assert.equal(s.numbers, 3);
  assert.equal(s.sum, 6);
  assert.equal(s.min, 1);
  assert.equal(s.max, 3);
});

test("an undo swaps each change's value and its expected value, last first", () => {
  const changes = [{ op: "set", key: ["1"], name: "a", value: "2", before: "1", check: true }, { op: "set", key: ["1"], name: "b", value: "y", before: "x", check: true }];
  assert.deepEqual(invert(changes).map((c) => [c.name, c.value, c.before]), [["b", "x", "y"], ["a", "1", "2"]]);
});

test("conditional formats: a bar, a scale and a rule", () => {
  const stats = { min: 0, max: 10 };
  assert.equal(lookOf([{ kind: "bar" }], 5, "int", stats).bar, 0.5);
  assert.ok(lookOf([{ kind: "scale" }], 10, "int", stats).fill);
  assert.equal(lookOf([{ kind: "when", op: "gt", value: "3", fill: "#ff0000" }], 4, "int", stats).fill, "#ff0000");
  assert.equal(lookOf([{ kind: "when", op: "gt", value: "3", fill: "#ff0000" }], 2, "int", stats).fill, undefined);
});

test("a pivot lays the groups out as rows and the pivot values as columns", () => {
  // Rows of `aggregate` by [region, year]: region, year, count, sum.
  const p = pivotLayout([["east", 2025, 2, 10], ["east", 2026, 1, 5], ["west", 2026, 3, 9]], 1, 1, 2);
  assert.deepEqual(p.rows.map((r) => r[1]), [["east"], ["west"]]);
  assert.deepEqual(p.cols.map((c) => c[1]), [[2025], [2026]]);
  assert.deepEqual(p.cell(p.rows[0][0], p.cols[1][0]), [1, 5]);
  assert.equal(p.cell(p.rows[1][0], p.cols[0][0]), undefined);
});

test("a pivot closes each group with its subtotal and ends with the grand total", () => {
  const rows = [[0, ["a", 1]], [1, ["a", 2]], [2, ["b", 1]]];
  assert.deepEqual(pivotLines(rows, 2, true).map((l) => (l.kind === "row" ? l.rv.join("") : `${l.kind}:${l.prefix.join("")}`)), ["a1", "a2", "sub:a", "b1", "sub:b", "grand:"]);
  assert.deepEqual(pivotLines(rows.slice(0, 1), 1, false).map((l) => l.kind), ["row"]);
  assert.equal(shownAs("row", 5, { row: 20 }), 0.25);
  assert.equal(shownAs("col", 5, { col: 0 }), null);
  assert.equal(shownAs("running", 5, { above: 7 }), 12);
  assert.equal(shownAs("rank", 5, { greater: 2 }), 3);
  assert.equal(shownAs("total", null, { total: 9 }), null);
  assert.equal(shownAs("diff", 5, { prev: 3 }), 2);
  assert.equal(shownAs("diff", 5, { prev: null }), null);
  assert.equal(shownAs("change", 6, { prev: -4 }), 2.5);
  assert.equal(shownAs("moving", 5, { moving: 4 }), 4);
});

test("pivot rows sort by a measure at each level and keep the top N of each group", () => {
  const rows = [[0, ["a", 1]], [1, ["a", 2]], [2, ["a", 3]], [3, ["b", 1]]];
  const v = { a: 10, b: 20, a1: 5, a2: 1, a3: 4, b1: 20 };
  const value = (p) => v[p.join("")] ?? null;
  const keys = (got) => got.map(([, rv]) => rv.join(""));
  assert.deepEqual(keys(rankedRows(rows, 2, value, true, 0)), ["b1", "a1", "a3", "a2"]);
  assert.deepEqual(keys(rankedRows(rows, 2, value, false, 0)), ["a2", "a3", "a1", "b1"]);
  assert.deepEqual(keys(rankedRows(rows, 2, value, true, 2)), ["b1", "a1", "a3"]);
  assert.equal(measureLabel({ field: "", agg: "", expr: "sum(x) / count()" }), "sum(x) / count()");
  assert.equal(measureLabel({ field: "x", agg: "p90", name: "P90 of x" }), "P90 of x");
  assert.equal(measureLabel({ field: "*", agg: "count" }), "Count");
});

test("NULL sorts last (as in PostgreSQL), numbers by value and text by its words' numbers", () => {
  assert.deepEqual([3, null, 1].sort(compare), [1, 3, null]);
  assert.deepEqual(["item 10", "item 9"].sort(compare), ["item 9", "item 10"]);
});

test("a chart asks a bounded reduction for every mark", () => {
  const types = { t: "time", n: "float", k: "text", m: "float" };
  assert.equal(reduceOf({ mark: "histogram", x: "n" }, types, 1e9).reduce.kind, "bin");
  assert.equal(reduceOf({ mark: "line", x: "t", y: "n", agg: "avg" }, types, 1e9).reduce.buckets, 800);
  assert.equal(reduceOf({ mark: "line", x: "t", y: "n", agg: "raw" }, types, 1e9).reduce.kind, "m4");
  assert.equal(reduceOf({ mark: "scatter", x: "n", y: "m" }, types, 1000).op, "rows");
  assert.equal(reduceOf({ mark: "scatter", x: "n", y: "m" }, types, 1e9).reduce.kind, "bin2");
  assert.equal(reduceOf({ mark: "pie", x: "k" }, types, 1e9).reduce.top, 12);
  assert.equal(reduceOf({ mark: "treemap", x: "k" }, types, 1e9).reduce.top, 50);
  assert.equal(reduceOf({ mark: "candle", x: "t", y: "n" }, types, 1e9).reduce.kind, "ohlc");
  assert.equal(reduceOf({ mark: "box", x: "k", y: "n" }, types, 1e9).reduce.top, 30);
  assert.equal(reduceOf({ mark: "sankey", x: "k", series: "j", agg: "sum", y: "n" }, types, 1e9).reduce.series, "j");
  assert.equal(bucketX({ lo: 0, hi: 10, buckets: 10 }, 3), 3.5);
});

test("values go to the server as text and show in their type", () => {
  assert.equal(wire(null), null);
  assert.equal(wire(true), "true");
  assert.equal(wire(12.5), "12.5");
  assert.equal(display(null, "text"), "");
  assert.equal(display(true, "boolean"), "✓");
  assert.deepEqual(norm({ r0: 3, c0: 2, r1: 1, c1: 0 }), { r0: 1, c0: 0, r1: 3, c1: 2 });
  assert.ok(inRange({ r0: 1, c0: 0, r1: 3, c1: 2 }, 2, 2));
});

test("sparklines, bands, row moves, JSON pastes and picker values", () => {
  assert.deepEqual(sparkNumbers("{1,2.5,-3}"), [1, 2.5, -3]);
  assert.deepEqual(sparkNumbers([4, null, 6]), [4, 6]);
  assert.deepEqual(bandRuns(["", "Sales", "Sales", "Cost", ""]), [{ from: 0, to: 0, label: "" }, { from: 1, to: 2, label: "Sales" }, { from: 3, to: 3, label: "Cost" }, { from: 4, to: 4, label: "" }]);
  // Row 0 moves after row 2: the values stay, the rows trade them.
  assert.deepEqual(moveRows([10, 20, 30], 0, 0, 2), [30, 10, 20]);
  // Rows 2 and 3 move before row 0.
  assert.deepEqual(moveRows([1, 2, 3, 4], 2, 3, 0), [3, 4, 1, 2]);
  // Tied values are dealt again as whole numbers from the first.
  assert.deepEqual(moveRows([5, 5, 5], 2, 2, 0), [6, 7, 5]);
  assert.deepEqual(jsonRows('[{"a":1},{"a":null}]'), [{ a: 1 }, { a: null }]);
  assert.deepEqual(jsonRows('{"a":1}'), [{ a: 1 }]);
  assert.equal(jsonRows("[1,2]"), null);
  assert.equal(jsonRows("a\tb"), null);
  assert.equal(toInput("2026-10-27 09:30:00.123Z", "datetime-local"), "2026-10-27T09:30:00");
  assert.equal(fromInput("2026-10-27T09:30:00", "datetime-local"), "2026-10-27 09:30:00");
  assert.equal(fromInput("", "date"), null);
  assert.equal(toInput(null, "date"), "");
});

test("a filter's controls give one filter per field with a value", () => {
  const c = (name, type, value, more = {}) => ({ name, type, value, disabled: false, checked: false, multiple: false, dataset: {}, ...more });
  const controls = [
    c("text", "search", " tea "),
    c("price", "range", "10", { dataset: { op: "ge" } }),
    c("price", "number", "", { dataset: { op: "le" } }),
    c("done", "checkbox", "true", { checked: true }),
    c("done", "checkbox", "false"),
    c("tag", "select-multiple", "a", { multiple: true, selectedOptions: [{ value: "a" }, { value: "b" }] }),
    c("kind", "radio", "x"),
    c("kind", "radio", "y", { checked: true }),
    c("owner", "text", "kim", { disabled: true }),
  ];
  assert.deepEqual(inputFilters({ querySelectorAll: () => controls }), [
    { field: "text", op: "contains", values: ["tea"] },
    { field: "price", op: "ge", values: ["10"] },
    { field: "tag", op: "in", values: ["a", "b"] },
    { field: "kind", op: "eq", values: ["y"] },
    { field: "done", op: "in", values: ["true"] },
  ]);
});
test("a map bins longitude and latitude and covers its extent with Mercator tiles", () => {
  assert.deepEqual(reduceOf({ mark: "map", x: "lon", y: "lat" }, { lon: "float", lat: "float" }, 1e9).reduce, { kind: "bin2", x: "lon", y: "lat", buckets: 160, ybuckets: 100 });
  assert.ok(Math.abs(mercator(0)) < 1e-12);
  assert.ok(Math.abs(latitudeOf(mercator(51.5)) - 51.5) < 1e-9);
  assert.deepEqual(tilesOf(-180, 180, mercator(-85), mercator(85), 1), [[0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 1]]);
  assert.deepEqual(tilesOf(0, 10, mercator(42), mercator(50), 3), [[4, 2, 3]]);
  assert.equal(tilesOf(-180, 180, mercator(-85), mercator(85), 10).length, 64);
});

test("a brush of a linked chart is a sum of its cube's steps, with the Top-N and its rest", () => {
  // The cube of a bar of the average of v by k (top 1) over a brush of t from 0 to 512: one step per unit.
  const reduce = cubeOf({ kind: "group", x: "k", y: "v", agg: "avg", top: 1 }, "t", 0, 512, 3);
  assert.equal(reduce.cube.buckets, CUBE_STEPS);
  assert.equal(cubeOf({ kind: "m4", x: "t", y: "v" }, "t", 0, 1, 1), null);
  assert.equal(cubeOf({ kind: "group", x: "k", agg: "distinct" }, "t", 0, 1, 1), null);
  // A thousand groups brush in 50 steps; ten thousand in none.
  assert.equal(cubeOf({ kind: "group", x: "k", agg: "count" }, "t", 0, 1, 1000).cube.buckets, 50);
  assert.equal(cubeOf({ kind: "group", x: "k", agg: "count" }, "t", 0, 1, 10000), null);
  const cube = { head: { axes: { lo: 0, hi: 0, buckets: 0 } }, names: ["giz_c", "x", "giz_sum", "giz_count"],
    rows: [[0, "a", 10, 2], [1, "a", 2, 1], [1, "b", 30, 1], [9, "b", 100, 1], [2, "c", 3, 3]] };
  // Steps 0 to 2: a is 12 / 3, b 30, c 1; b leads, and the rest is one average over its own rows (15 / 6).
  const got = fromCube(cube, reduce, 0, 2.5);
  assert.deepEqual(got.names, ["x", "value"]);
  assert.deepEqual(got.rows, [["b", 30], [null, 2.5]]);
  assert.equal(got.head.axes.others, 2);
  // A histogram's counts add up per bin.
  const bins = cubeOf({ kind: "bin", x: "v", buckets: 4 }, "t", 0, 512, 4);
  const h = fromCube({ head: { axes: { lo: 0, hi: 4, buckets: 4 } }, names: ["giz_c", "x", "giz_count"], rows: [[0, 1, 5], [3, 1, 2], [3, 0, 1], [7, 0, 9]] }, bins, 0, 4);
  assert.deepEqual(h.rows, [[0, 1], [1, 7]]);
  assert.equal(h.head.axes.buckets, 4);
});

test("a linked filter applies only to a view that has its field", () => {
  const filters = [{ field: "ord", op: "between", values: [1, 9] }, { field: "region", op: "eq", values: ["Asia"] }];
  assert.deepEqual(ofFields(filters, ["region", "amount"]), [filters[1]]);
  assert.deepEqual(ofFields(filters, []), []);
});

test("a chart's reference lines, trend line and waterfall are of the values it shows", () => {
  assert.deepEqual(referenceLines([1, 2, 3, 10, null], "avg, median, p75, 7"), [{ name: "Average", value: 4 }, { name: "Median", value: 2 }, { name: "P75", value: 3 }, { name: "Target", value: 7 }]);
  assert.deepEqual(referenceLines([], "avg, nonsense"), []);
  assert.deepEqual(trendOf([[0, 1], [1, 3], [2, 5], [3, null]]), [1, 2]);
  assert.equal(trendOf([[0, 1]]), null);
  const w = waterfallOf([10, -4, 6]);
  assert.deepEqual(w.base, [0, 6, 6, 0]);
  assert.deepEqual(w.up, [10, null, 6, 12]);
  assert.deepEqual(w.down, [null, 4, null, null]);
  assert.deepEqual(reduceOf({ mark: "kpi", expr: "sum(x) / count()" }, {}, 10), { op: "aggregate", measures: [{ field: "", agg: "", expr: "sum(x) / count()" }] });
  assert.equal(reduceOf({ mark: "funnel", x: "stage", y: "n", agg: "sum" }, { stage: "text", n: "int" }, 10).reduce.top, 12);
});

test("the palette finds a command by its words in any order, best match first", () => {
  assert.ok(fuzzy("sort pri", "priority › sort descending") >= 0);
  assert.ok(fuzzy("pri desc", "priority › sort descending") >= 0);
  assert.equal(fuzzy("sort zzz", "priority › sort descending"), -1);
  assert.ok(fuzzy("sort", "sort descending") < fuzzy("sort", "resort rows"));
});

test("a choice has one hue in every view", () => {
  const col = { values: ["Todo", "Doing", "Done"] };
  assert.equal(choiceHue(col, "Doing"), choiceHue({ ...col }, "Doing"));
  assert.notEqual(choiceHue(col, "Todo"), choiceHue(col, "Done"));
});
