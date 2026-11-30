// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-chart>: ECharts draws a chart in the element's shadow root from one of three inputs.
// - The table that the server wrote in the element (Visual.figure, app/visual.giz). The SVG and the table stay the light DOM that patches
//   morph; a changed table is drawn again. Values stay the server's exact text; only coordinates are numbers.
// - A view (`data-src`, app/view.giz) and a mark (`data-mark`, `data-x`, `data-y`, `data-series`, `data-agg`, `data-spec`): the database
//   reduces the rows to what the plot shows (reduceOf), however many rows the relation holds.
// - The `view` property, which giz-grid sets with a reduction it asked.
// A click on a category, a click on a heat map cell or a zoom of a numeric axis is a pick: the element sends `pick` with its filters, and
// with `data-link` the views of the same link filter by it (`giz-link`), as linked grids do. While a line is brushed (zoomed), a linked chart
// of a view draws each move from one cube of its reduction over the brushed column (fromCube), and asks the exact answer when it ends.
// A map (`data-mark="map"`, X the longitude and Y the latitude in degrees) draws the bins of the points in the Web Mercator projection; with
// `data-tiles` (a URL with {z}, {x} and {y}) the raster tiles of that server lie under them. No tile server is the default: the page names one.
// `data-expr` is a measure expression in place of `data-agg` of `data-y`; `data-ref` draws reference lines (referenceLines) and
// `data-trend="linear"` the least-squares line over what a bar or line chart shows; `data-max` is the end of a gauge.
import { init, use } from "echarts/core";
import { BarChart, LineChart, ScatterChart, PieChart, HeatmapChart, CandlestickChart, BoxplotChart, TreemapChart, SankeyChart, CustomChart, FunnelChart, GaugeChart, RadarChart } from "echarts/charts";
import { GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, VisualMapComponent, ToolboxComponent, MarkLineComponent, RadarComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { remote, reduceOf, cubeOf, fromCube, ofFields, bucketX, mercator, latitudeOf, tilesOf, display, asType, wire, linked, compare, referenceLines, trendOf, waterfallOf, NUMERIC, TEMPORAL } from "../giz-grid.js";
use([BarChart, LineChart, ScatterChart, PieChart, HeatmapChart, CandlestickChart, BoxplotChart, TreemapChart, SankeyChart, CustomChart, FunnelChart, GaugeChart, RadarChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, VisualMapComponent, ToolboxComponent, MarkLineComponent, RadarComponent, CanvasRenderer]);

const MARKS = new Set(["bar", "line", "area", "scatter", "pie", "histogram", "heatmap", "candle", "box", "treemap", "sankey", "map", "funnel", "gauge", "radar", "waterfall", "kpi"]);
const TABLE_MARKS = new Set(["bar", "line", "scatter", "pie"]);
const INPUTS = ["data-src", "data-mark", "data-x", "data-y", "data-series", "data-agg", "data-expr", "data-spec", "data-tiles", "data-ref", "data-trend", "data-max"];

/** The ECharts option of a reduced view V (`{ mark, x, y, series, agg, expr, ref, trend, max, types, result }`; with `ordered` a line keeps the order of its rows) with its reference lines and
 * trend line, and how a pick maps back to filters. */
function viewOption(v) {
  const out = markOption(v), s0 = out.option?.series?.[0];
  if (!s0 || !["bar", "line"].includes(s0.type) || !out.option.xAxis || (!v.ref && v.trend !== "linear")) return out;
  const category = out.option.xAxis.type === "category";
  // The values a reference line is of: each series' points, as it draws them (a waterfall's steps are its second and third series).
  const shown = out.option.series.filter((s) => !s.giz_base).flatMap((s) => s.data.map((d) => (Array.isArray(d) ? d[1] : d?.value ?? d)));
  const lines = referenceLines(shown, v.ref);
  if (lines.length) s0.markLine = { symbol: "none", silent: true, label: { position: "insideEndTop", formatter: (p) => `${p.name} ${display(p.value, "float")}` }, lineStyle: { type: "dashed" }, data: lines.map((l) => ({ name: l.name, yAxis: l.value })) };
  if (v.trend === "linear") {
    const points = s0.data.map((d, i) => (category ? [i, d?.value ?? d] : d));
    const t = trendOf(points);
    if (t) {
      const xs = points.map(([x]) => Number(x)).filter(Number.isFinite), lo = Math.min(...xs), hi = Math.max(...xs);
      out.option.series.push({ type: "line", name: "Trend", showSymbol: false, silent: true, lineStyle: { type: "dashed", width: 1.5 },
        data: category ? points.map(([i]) => t[0] + t[1] * i) : [[lo, t[0] + t[1] * lo], [hi, t[0] + t[1] * hi]] });
    }
  }
  return out;
}
function markOption(v) {
  const { names, rows, head } = v.result, axes = head?.axes, xt = v.types[v.x], yt = v.types[v.y];
  // A bucket is labelled by where it starts, in the type of its column: an integer column\x27s bucket starts at a whole number.
  const labelType = (t) => (TEMPORAL.has(t) || t === "int" ? t : "float");
  const label = (b, y) => { const t = labelType(y ? yt : xt), at = bucketX(axes, b, y); return display(asType(t === "int" ? Math.ceil(at) : at, t), t); };
  const ranged = (t) => NUMERIC.has(t) || TEMPORAL.has(t);
  const valueAxis = (name, t) => ({ type: TEMPORAL.has(t) ? "time" : "value", name, scale: true });
  const seriesBy = (si, point) => {
    const out = new Map();
    for (const r of rows) { const k = si < 0 ? v.y || "Rows" : String(r[si] ?? "(empty)"); if (!out.has(k)) out.set(k, []); out.get(k).push(point(r)); }
    return out;
  };
  const yName = v.expr ? v.expr : v.agg === "raw" ? v.y : `${v.agg}(${v.y || "rows"})`;
  // A KPI: the one measure of all the rows as a number, and how far it is from its target (the first number of `data-ref`).
  if (v.mark === "kpi") {
    const value = rows[0] ? rows[0][1] : null, target = referenceLines([], v.ref).find((l) => l.name === "Target")?.value;
    return { mark: "kpi", kpi: { value, label: yName, target } };
  }
  // A gauge: the one measure of all the rows, from 0 to `data-max` (or the next power of ten), its target the first number of `data-ref`.
  if (v.mark === "gauge") {
    const value = rows[0] ? Number(rows[0][1]) : null, target = referenceLines([], v.ref).find((l) => l.name === "Target")?.value;
    const max = Number(v.max) || 10 ** Math.ceil(Math.log10(Math.max(1, Math.abs(value || 0), target || 0)));
    return { mark: "gauge", option: { series: [{ type: "gauge", name: yName, min: 0, max, progress: { show: true, width: 14 }, axisLine: { lineStyle: { width: 14 } },
      pointer: { show: target !== undefined }, detail: { valueAnimation: true, formatter: (x) => display(x, "float"), fontSize: 26, offsetCenter: [0, "40%"] },
      title: { offsetCenter: [0, "75%"] }, data: [{ value, name: yName }, ...(target !== undefined ? [{ value: target, name: "Target", detail: { show: false }, title: { show: false }, progress: { show: false } }] : [])] }] } };
  }
  // Bins of one axis: a bar per bucket, empty buckets included.
  if (names[1] === "giz_count" && names.length === 2 && axes) {
    const counts = new Array(axes.buckets).fill(0);
    for (const [b, n] of rows) counts[b] = n;
    return { mark: "bar", option: { xAxis: { type: "category", name: v.x, data: counts.map((_, b) => label(b)) }, yAxis: { type: "value", name: "rows" }, series: [{ type: "bar", barCategoryGap: "4%", data: counts }] },
      pick: (e) => (e.dataIndex === undefined ? [] : [{ field: v.x, op: "between", values: [wire(asType(axes.lo + ((axes.hi - axes.lo) / axes.buckets) * e.dataIndex, xt)), wire(asType(axes.lo + ((axes.hi - axes.lo) / axes.buckets) * (e.dataIndex + 1), xt))] }]) };
  }
  // Candles: the open, close, low and high of each step of X (ECharts\x27 order).
  if (names[1] === "open" && axes) {
    const edge = (b) => axes.lo + ((axes.hi - axes.lo) / axes.buckets) * b;
    return { mark: "candle", option: { xAxis: { type: "category", name: v.x, data: rows.map((r) => label(r[0])) }, yAxis: { type: "value", name: v.y, scale: true },
      series: [{ type: "candlestick", name: v.y, data: rows.map((r) => [r[1], r[4], r[3], r[2]]) }] },
      pick: (e) => (e.dataIndex === undefined ? [] : [{ field: v.x, op: "between", values: [wire(asType(edge(rows[e.dataIndex][0]), xt)), wire(asType(edge(rows[e.dataIndex][0] + 1), xt))] }]) };
  }
  // Box plots: the least, quartiles and greatest of each category.
  if (names[1] === "min" && names[2] === "q1") {
    return { mark: "box", option: { xAxis: { type: "category", name: v.x, data: rows.map((r) => display(r[0], xt)) }, yAxis: { type: "value", name: v.y, scale: true },
      series: [{ type: "boxplot", name: v.y, data: rows.map((r) => [r[1], r[2], r[3], r[4], r[5]]) }] },
      pick: (e) => (e.dataIndex === undefined ? [] : [{ field: v.x, op: "eq", values: [wire(rows[e.dataIndex][0])] }]) };
  }
  // A map: the bins of longitude and latitude as points sized by their count, over the projected plane.
  if (v.mark === "map" && axes?.ybuckets) {
    const most = Math.max(1, ...rows.map((r) => r[2])), edge = (b, y) => { const lo = y ? axes.ylo : axes.lo, hi = y ? axes.yhi : axes.hi, n = y ? axes.ybuckets : axes.buckets; return lo + ((hi - lo) / n) * b; };
    const ylo = mercator(axes.ylo), yhi = mercator(axes.yhi);
    return { mark: "map", map: { lo: axes.lo, hi: axes.hi, ylo, yhi }, option: {
      xAxis: { type: "value", name: v.x, min: axes.lo, max: axes.hi }, yAxis: { type: "value", name: v.y, min: ylo, max: yhi, axisLabel: { formatter: (y) => latitudeOf(y).toFixed(1) } },
      visualMap: { dimension: 2, min: 1, max: most, calculable: true, orient: "horizontal", left: "center", bottom: 0, inRange: { symbolSize: [4, 16] } },
      series: [{ type: "scatter", name: "rows", data: rows.map((r) => [bucketX(axes, r[0]), mercator(bucketX(axes, r[1], true)), r[2]]), z: 3 }] },
      pick: (e) => (e.dataIndex === undefined ? [] : [{ field: v.x, op: "between", values: [wire(edge(rows[e.dataIndex][0])), wire(edge(rows[e.dataIndex][0] + 1))] }, { field: v.y, op: "between", values: [wire(edge(rows[e.dataIndex][1], true)), wire(edge(rows[e.dataIndex][1] + 1, true))] }]) };
  }
  // Bins of two axes: a heat map of counts.
  if (names.length === 3 && names[2] === "giz_count" && axes?.ybuckets) {
    const most = Math.max(1, ...rows.map((r) => r[2]));
    const xs = Array.from({ length: axes.buckets }, (_, b) => label(b)), ys = Array.from({ length: axes.ybuckets }, (_, b) => label(b, true));
    const edge = (b, y) => { const lo = y ? axes.ylo : axes.lo, hi = y ? axes.yhi : axes.hi, n = y ? axes.ybuckets : axes.buckets; return lo + ((hi - lo) / n) * b; };
    return { mark: "heatmap", option: { xAxis: { type: "category", name: v.x, data: xs }, yAxis: { type: "category", name: v.y, data: ys }, visualMap: { min: 0, max: most, calculable: true, orient: "horizontal", left: "center", bottom: 0 }, series: [{ type: "heatmap", data: rows.map((r) => [r[0], r[1], r[2]]) }] },
      pick: (e) => (e.data ? [{ field: v.x, op: "between", values: [wire(asType(edge(e.data[0]), xt)), wire(asType(edge(e.data[0] + 1), xt))] }, { field: v.y, op: "between", values: [wire(asType(edge(e.data[1], true), yt)), wire(asType(edge(e.data[1] + 1, true), yt))] }] : []) };
  }
  // A grouped heat map of two categories.
  if (v.mark === "heatmap") {
    const xs = [...new Set(rows.map((r) => String(r[0] ?? "(empty)")))], ys = [...new Set(rows.map((r) => String(r[1] ?? "(empty)")))];
    const most = Math.max(1, ...rows.map((r) => Number(r[2]) || 0));
    // The scale spans the cells' own values, so close values still differ in color.
    const least = Math.min(most, ...rows.map((r) => Number(r[2]) || 0));
    return { mark: "heatmap", option: { xAxis: { type: "category", name: v.x, data: xs }, yAxis: { type: "category", name: v.y, data: ys }, visualMap: { min: least, max: most, calculable: true, orient: "horizontal", left: "center", bottom: 0 }, series: [{ type: "heatmap", data: rows.map((r) => [xs.indexOf(String(r[0] ?? "(empty)")), ys.indexOf(String(r[1] ?? "(empty)")), Number(r[2])]) }] },
      pick: (e) => (e.data ? [{ field: v.x, op: "eq", values: [xs[e.data[0]]] }, { field: v.y, op: "eq", values: [ys[e.data[1]]] }] : []) };
  }
  // Rows read whole: a scatter of points.
  if (v.mark === "scatter") {
    const xi = names.indexOf(v.x), yi = names.indexOf(v.y), si = v.series ? names.indexOf(v.series) : -1;
    const groups = seriesBy(si, (r) => [ranged(xt) ? Number(r[xi]) : r[xi], Number(r[yi])]);
    return { mark: "scatter", zoom: true, option: { xAxis: ranged(xt) ? valueAxis(v.x, xt) : { type: "category", name: v.x }, yAxis: valueAxis(v.y, yt), series: [...groups].map(([name, data]) => ({ type: "scatter", name, symbolSize: 5, large: data.length > 2000, data })) } };
  }
  // Lines over a numeric or time axis: buckets (their middles) or the M4 points.
  if (names.includes("value") ? axes && head.axes.buckets > 0 && ranged(xt) : names[names.length - 1] === "y") {
    const m4 = !names.includes("value");
    const xi = names.indexOf("x"), yi = names.indexOf(m4 ? "y" : "value"), si = names.indexOf("series");
    const x = (r) => (m4 ? Number(r[xi]) : bucketX(axes, r[xi]));
    const groups = seriesBy(si, (r) => [x(r), r[yi] === null ? null : Number(r[yi])]);
    const type = v.mark === "bar" ? "bar" : "line";
    return { mark: type, zoom: true, span: axes?.hi > axes?.lo ? { lo: axes.lo, hi: axes.hi } : null, option: { xAxis: valueAxis(v.x, xt), yAxis: { type: "value", name: yName }, series: [...groups].map(([name, data]) => ({ type, name, showSymbol: false, sampling: "lttb", areaStyle: v.mark === "area" ? { opacity: 0.25 } : undefined, data })) } };
  }
  // Groups by a category.
  const xi = names.indexOf("x"), yi = names.indexOf("value"), si = names.indexOf("series");
  const cats = [...new Set(rows.map((r) => r[xi]))];
  // A line reads along its x: its points stand in the order of x, not of the measure that picked them.
  if ((v.mark === "line" || v.mark === "area") && !v.ordered) cats.sort(compare);
  // A Top-N ends with the rest as one row of no X (head.axes.others groups); a pick of it filters to the rest.
  const others = axes?.others > 0, shown = cats.filter((c) => c !== null);
  const catLabel = (c) => (c === null ? (others ? `Others (${axes.others})` : "(empty)") : display(c, xt));
  const pickOf = (c) => (c !== null ? { field: v.x, op: "eq", values: [wire(c)] } : others ? { field: v.x, op: "out", values: shown.map(wire) } : { field: v.x, op: "null" });
  // A treemap of X, and with SERIES the series of each X inside it.
  if (v.mark === "treemap") {
    const tiles = new Map();
    for (const r of rows) {
      if (!tiles.has(r[xi])) tiles.set(r[xi], { name: catLabel(r[xi]), raw: [r[xi]], value: 0, children: si < 0 ? undefined : [] });
      const tile = tiles.get(r[xi]);
      tile.value += Number(r[yi]);
      if (si >= 0) tile.children.push({ name: r[si] === null ? "(empty)" : display(r[si], v.types[v.series]), value: Number(r[yi]), raw: [r[xi], r[si]] });
    }
    return { mark: "treemap", option: { series: [{ type: "treemap", roam: false, nodeClick: false, breadcrumb: { show: false }, upperLabel: { show: si >= 0, height: 22 },
      levels: [{ itemStyle: { gapWidth: 2 } }, { colorSaturation: [0.35, 0.6], itemStyle: { gapWidth: 1, borderColorSaturation: 0.6 } }], data: [...tiles.values()] }] },
      pick: (e) => (e.data ? [pickOf(e.data.raw[0]), ...(e.data.raw.length > 1 ? [e.data.raw[1] === null ? { field: v.series, op: "null" } : { field: v.series, op: "eq", values: [wire(e.data.raw[1])] }] : [])] : []) };
  }
  // A sankey of X to SERIES: the two columns\x27 values are distinct nodes even where they are the same text.
  if (v.mark === "sankey" && si >= 0) {
    const node = (side, c) => `${side}\u0000${c ?? ""}`, nodes = new Map();
    for (const r of rows) { nodes.set(node(0, r[xi]), catLabel(r[xi])); nodes.set(node(1, r[si]), r[si] === null ? "(empty)" : display(r[si], v.types[v.series])); }
    return { mark: "sankey", option: { series: [{ type: "sankey", emphasis: { focus: "adjacency" }, label: { formatter: (p) => nodes.get(p.name) },
      data: [...nodes.keys()].map((name) => ({ name })), links: rows.map((r) => ({ source: node(0, r[xi]), target: node(1, r[si]), value: Number(r[yi]), raw: r })) }] },
      pick: (e) => (e.dataType === "edge" && e.data ? [pickOf(e.data.raw[xi]), e.data.raw[si] === null ? { field: v.series, op: "null" } : { field: v.series, op: "eq", values: [wire(e.data.raw[si])] }] : []) };
  }
  if (v.mark === "funnel") {
    return { mark: "funnel", option: { series: [{ type: "funnel", sort: "descending", gap: 2, label: { show: true, position: "inside" }, left: "10%", width: "80%",
      data: rows.filter((r) => r[yi] !== null).map((r) => ({ name: catLabel(r[xi]), value: Number(r[yi]), raw: r[xi] })) }] },
      pick: (e) => (e.data ? [pickOf(e.data.raw)] : []) };
  }
  // A radar: each X an axis, each series (or the one measure) a shape over them.
  if (v.mark === "radar") {
    const groups = new Map();
    for (const r of rows) { const k = si < 0 ? yName : String(r[si] ?? "(empty)"); if (!groups.has(k)) groups.set(k, new Map()); groups.get(k).set(r[xi], Number(r[yi])); }
    const most = Math.max(1, ...rows.map((r) => Number(r[yi]) || 0)) * 1.1;
    return { mark: "radar", option: { radar: { indicator: cats.map((c) => ({ name: catLabel(c), max: most })), radius: "65%" },
      series: [{ type: "radar", areaStyle: { opacity: 0.15 }, data: [...groups].map(([name, by]) => ({ name, value: cats.map((c) => by.get(c) ?? 0) })) }] } };
  }
  // A waterfall: the steps of X in its order, each floating from the running total before it, and the total last.
  if (v.mark === "waterfall") {
    const steps = rows.filter((r) => r[xi] !== null).sort((a, b) => compare(a[xi], b[xi]));
    const w = waterfallOf(steps.map((r) => r[yi]));
    const labels = [...steps.map((r) => catLabel(r[xi])), "Total"];
    return { mark: "waterfall", option: { xAxis: { type: "category", name: v.x, data: labels }, yAxis: { type: "value", name: yName },
      series: [{ type: "bar", stack: "w", giz_base: true, silent: true, itemStyle: { color: "transparent" }, emphasis: { disabled: true }, tooltip: { show: false }, data: w.base },
        { type: "bar", stack: "w", name: "Increase", data: w.up }, { type: "bar", stack: "w", name: "Decrease", giz_down: true, data: w.down }] },
      pick: (e) => (e.dataIndex === undefined || e.dataIndex >= steps.length ? [] : [pickOf(steps[e.dataIndex][xi])]) };
  }
  if (v.mark === "pie") {
    return { mark: "pie", option: { series: [{ type: "pie", radius: ["34%", "60%"], label: { position: "inside", formatter: (p) => (p.percent >= 6 ? `${Math.round(p.percent)}%` : ""), fontSize: 11 }, labelLine: { show: false }, data: rows.map((r) => ({ name: catLabel(r[xi]), value: Number(r[yi]), raw: r[xi] })) }] },
      pick: (e) => (e.data ? [pickOf(e.data.raw)] : []) };
  }
  const groups = new Map();
  for (const r of rows) { const k = si < 0 ? yName : String(r[si] ?? "(empty)"); if (!groups.has(k)) groups.set(k, new Map()); groups.get(k).set(r[xi], r[yi]); }
  const type = v.mark === "area" ? "line" : v.mark === "line" ? "line" : "bar";
  return { mark: type, option: { xAxis: { type: "category", name: v.x, data: cats.map(catLabel) }, yAxis: { type: "value", name: yName },
    series: [...groups].map(([name, by]) => ({ type, name, stack: si >= 0 && type === "bar" ? "s" : undefined, areaStyle: v.mark === "area" ? { opacity: 0.25 } : undefined, data: cats.map((c) => (by.has(c) ? Number(by.get(c)) : null)) })) },
  pick: (e) => (e.dataIndex === undefined ? [] : [pickOf(cats[e.dataIndex])]) };
}

class GizChart extends HTMLElement {
  set view(v) { this.given = v; if (this.isConnected) this.draw(); }
  get view() { return this.given; }
  connectedCallback() {
    if (!this.shadowRoot) {
      // The table slots in for assistive technology; the SVG has no slot, so the plot replaces it.
      this.attachShadow({ mode: "open" }).innerHTML =
        '<style>:host{display:block;container-type:inline-size}div{width:100%;height:100%;min-height:240px}:host(:not([data-src])) div{aspect-ratio:720/320;height:auto}div.kpi{min-height:0;display:grid;gap:4px;align-content:center;padding:4px 0}div.kpi b{font-size:clamp(1.125rem,14cqi,2.25rem);line-height:1.1;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}div.kpi span{color:var(--color-muted,#526077);font-size:.8125rem}div.kpi .up{color:var(--color-success,#117034)}div.kpi .down{color:var(--color-danger,#be123c)}</style><div aria-hidden="true"></div><slot name="data"></slot>';
    }
    // Only the inputs: the element sets aria-busy, data-state and title itself, and a draw on those would ask the view again forever.
    this.watch = new MutationObserver(() => this.draw());
    this.watch.observe(this, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: INPUTS });
    this.resize = new ResizeObserver(() => this.chart?.resize());
    this.resize.observe(this);
    this.links = new Map();
    this.link = linked(this, (from, filters) => { this.links.set(from, filters); this.draw(); }, () => this.last || [], (from, b) => this.brushed(from, b));
    this.scheme = matchMedia("(prefers-color-scheme: dark)");
    this.onScheme = () => { this.chart?.dispose(); this.chart = null; this.draw(); };
    this.scheme.addEventListener("change", this.onScheme);
    this.themeWatch = new MutationObserver(this.onScheme);
    this.themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    for (let el = this.parentElement; el && el !== document.documentElement; el = el.parentElement) {
      if (el.hasAttribute("data-theme")) this.themeWatch.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    }
    this.draw();
  }
  disconnectedCallback() {
    this.watch?.disconnect();
    this.themeWatch?.disconnect();
    this.resize?.disconnect();
    this.link?.leave();
    this.scheme?.removeEventListener("change", this.onScheme);
    // Nothing of a removed chart runs on: its timers, its ask and its brush end with it.
    clearTimeout(this.wait); clearTimeout(this.zoomWait); this.abort?.abort(); this.cube = null;
    this.chart?.dispose();
    this.chart = null;
  }
  draw() {
    if (this.given) { this.plot(viewOption(this.given)); return; }
    if (this.dataset.src) { clearTimeout(this.wait); this.wait = setTimeout(() => this.fetchView(), 30); return; }
    this.drawTable();
  }
  /** The page's state of the view (`data-spec`). */
  pageSpec() {
    try { return JSON.parse(this.dataset.spec || "{}"); } catch { return {}; }
  }
  /** The page's filters and those of the linked views but EXCEPT, on the fields this view has. */
  specOf(except) {
    const spec = this.pageSpec(), theirs = [...this.links].filter(([from]) => from !== except).flatMap(([, f]) => f);
    return { ...spec, filters: [...(spec.filters || []), ...ofFields(theirs, Object.keys(this.types || {}))] };
  }
  /** A move of the brush B of the linked chart FROM: drawn from the cube of this chart's reduction over B's column, asked once per brush. */
  brushed(from, b) {
    const r = this.reduced;
    if (!r || this.given || r.plan.op !== "reduce" || !(b.field in r.types)) return;
    const reduce = cubeOf(r.plan.reduce, b.field, b.lo, b.hi, (r.result?.rows.length || 0) + (r.result?.head?.axes?.others || 0));
    if (!reduce) return;
    const spec = this.specOf(from), key = JSON.stringify([reduce, spec]);
    this.brush = b;
    if (this.cube?.key !== key) {
      const cube = (this.cube = { key, reduce, answer: null });
      remote(this.dataset.src).reduce({ spec, reduce }).then((answer) => { cube.answer = answer; if (this.cube === cube) this.drawBrush(); },
        // A failed brush is said on the chart and asked again at the next move.
        (e) => { if (this.cube === cube) { this.cube = null; this.title = e.message; } });
    }
    this.drawBrush();
  }
  drawBrush() {
    const r = this.reduced, cube = this.cube, b = this.brush;
    if (cube?.answer && b) this.plot(viewOption({ ...r.c, types: r.types, result: fromCube(cube.answer, cube.reduce, b.from, b.to) }));
  }
  /** Ask the view for the reduction of the mark, with the page's filters (`data-spec`) and those of the linked views. */
  async fetchView() {
    const d = this.dataset, mark = MARKS.has(d.mark) ? d.mark : "bar";
    const source = remote(d.src);
    this.abort?.abort();
    const abort = (this.abort = new AbortController());
    this.setAttribute("aria-busy", "true");
    try {
      const meta = await source.describe(this.pageSpec(), abort.signal);
      const types = Object.fromEntries(meta.columns.map((c) => [c.name, c.type]));
      this.types = types;
      const spec = this.specOf(null);
      const c = { mark, x: d.x, y: d.y, series: d.series, agg: d.agg || "count", expr: d.expr, ref: d.ref, trend: d.trend, max: d.max };
      const plan = reduceOf(c, types, meta.total);
      this.reduced = { c, types, plan };
      const result = plan.op === "rows" ? await source.rows({ spec: { ...spec, fields: plan.fields }, from: 0, count: plan.count }, abort.signal)
        : plan.op === "aggregate" ? await source.aggregate({ spec: { ...spec, measures: plan.measures }, by: [] }, abort.signal)
        : await source.reduce({ spec, reduce: plan.reduce }, abort.signal);
      this.reduced.result = result;
      this.dataset.state = result.rows.length ? "ready" : "empty";
      if (!this.querySelector(":scope > table") && !this.hasAttribute("aria-label")) {
        const yName = c.expr || (c.agg === "raw" ? c.y : `${c.agg}(${c.y || "rows"})`);
        this.setAttribute("role", "img");
        this.setAttribute("aria-label", `${mark} chart of ${yName}${c.x ? ` by ${c.x}` : ""}: ${result.rows.length} points`);
      }
      this.plot(viewOption({ ...c, types, result }));
    } catch (e) {
      if (e.name === "AbortError") return;
      // A failed ask shows nothing, not the last mark's plot.
      this.chart?.clear();
      this.dataset.state = "failed";
      this.title = e.message;
    } finally { if (this.abort === abort) this.removeAttribute("aria-busy"); }
  }
  plot({ option, pick, zoom, map, span, kpi }) {
    if (!this.isConnected) return;
    const box = this.shadowRoot.querySelector("div");
    if (kpi) { this.chart?.dispose(); this.chart = null; this.drawKpi(box, kpi); return; }
    if (box.classList.contains("kpi")) { box.className = ""; box.replaceChildren(); box.setAttribute("aria-hidden", "true"); }
    const css = getComputedStyle(this), token = (n, f) => css.getPropertyValue(n).trim() || f;
    const fg = token("--color-fg", "#0f172a"), muted = token("--color-muted", "#526077"), line = token("--color-line", "#e2e8f0");
    const danger = token("--color-danger", "#be123c"), onAccent = token("--color-on-accent", "#ffffff");
    const series = (option.series || []).map((s) => {
      if (s.giz_down) return { ...s, itemStyle: { ...(s.itemStyle || {}), color: danger } };
      if (s.type === "pie" && s.label && !s.label.color) return { ...s, label: { ...s.label, color: onAccent } };
      return s;
    });
    this.chart ||= init(this.shadowRoot.querySelector("div"));
    const axis = { axisLine: { lineStyle: { color: line } }, axisLabel: { color: muted }, splitLine: { lineStyle: { color: line } }, nameTextStyle: { color: muted } };
    // The X name sits under the middle of its axis: at the end it runs past the plot's right edge.
    const xa = option.xAxis ? { ...axis, nameLocation: "middle", nameGap: 28, ...option.xAxis } : undefined, ya = option.yAxis ? { ...axis, ...option.yAxis } : undefined;
    // A radar is one series of a shape per group: its legend names the shapes.
    // A pie names its slices in the legend too: a label beside a small slice has no room in a narrow tile.
    const many = series.length > 1 || (option.radar !== undefined && series[0].data.length > 1) || series?.[0]?.type === "pie";
    const narrow = many && (box.clientWidth || 720) < 360;
    this.chart.setOption({
      animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      // The theme's series colours (color.series), as the SVG figure uses them.
      color: ["#4f46e5", "#e8833a", "#2fa36b", "#c94c7c", "#8a63d2", "#c9a227", "#3aa6c9", "#7a8899"].map((f, i) => token(`--color-series-${i + 1}`, f)),
      textStyle: { color: fg, fontFamily: token("--font-sans", "system-ui, sans-serif") },
      // Rich text, not HTML: a value is never markup.
      tooltip: { trigger: xa?.type === "category" && !option.visualMap ? "axis" : "item", renderMode: "richText", confine: true },
      // The legend scrolls in the room left of the toolbox, so a card never draws one over the other; a card too narrow for both
      // shows the legend alone.
      legend: { show: many, type: "scroll", top: 0, left: 16, right: narrow ? 16 : 132, textStyle: { color: fg } },
      // A plot with no axes has no zoom feature at all: ECharts fails on a feature key whose value is undefined.
      toolbox: { show: !narrow, right: 8, feature: { ...(xa ? { dataZoom: { yAxisIndex: "none" } } : {}), restore: {}, saveAsImage: { title: "Save" } } },
      grid: { left: 16, right: 24, bottom: !xa ? (option.visualMap ? 56 : 16) : option.visualMap || xa.type !== "category" ? 76 : 52, top: many ? 56 : 32, containLabel: true },
      xAxis: xa ? [xa] : [], yAxis: ya ? [ya] : [],
      // A radar draws on its own coordinate; without it ECharts draws no shape and no error.
      radar: option.radar ? [option.radar] : [],
      // The legend of a visual map holds the bottom, so such a plot zooms by wheel and drag only.
      dataZoom: xa && xa.type !== "category" && !option.visualMap ? [{ type: "inside" }, { type: "slider", height: 18, bottom: 8 }] : xa ? [{ type: "inside" }] : [],
      // The basemap is series 0, so the counts colour only the points.
      visualMap: option.visualMap ? [{ ...option.visualMap, ...(map && this.dataset.tiles ? { seriesIndex: 1 } : {}) }] : [],
      series: map && this.dataset.tiles ? [this.basemap(map), ...series] : series,
    }, { replaceMerge: ["series", "xAxis", "yAxis", "radar", "dataZoom", "visualMap", "toolbox"] });
    this.chart.off("click");
    this.chart.off("datazoom");
    if (pick) this.chart.on("click", (e) => this.picked(pick(e)));
    if (zoom) {
      this.chart.on("datazoom", () => {
        // Each move tells the linked charts the brushed part of the axis's span; the filters follow when the brush rests.
        const z0 = this.chart.getOption().dataZoom?.[0];
        if (span && z0?.startValue !== undefined && !(z0.start === 0 && z0.end === 100)) this.link.brush({ field: this.given?.x || this.dataset.x, lo: span.lo, hi: span.hi, from: z0.startValue, to: z0.endValue });
        clearTimeout(this.zoomWait);
        this.zoomWait = setTimeout(() => {
          const z = this.chart.getOption().dataZoom?.[0], xa0 = this.chart.getOption().xAxis?.[0];
          if (!z || z.start === 0 && z.end === 100) { this.picked([]); return; }
          const field = this.given?.x || this.dataset.x, t = (this.given?.types || this.types || {})[field];
          const at = (x) => wire(TEMPORAL.has(t) ? asType(x, t) : Math.round(x * 1e9) / 1e9);
          if (xa0 && z.startValue !== undefined) this.picked([{ field, op: "between", values: [at(z.startValue), at(z.endValue)] }]);
        }, 200);
      });
    }
  }
  /** A KPI in BOX: its number, and with a target the share of it reached; read as text, not drawn. */
  drawKpi(box, { value, label, target }) {
    box.className = "kpi";
    box.removeAttribute("aria-hidden");
    const n = value === null || value === undefined ? null : Number(value);
    const big = document.createElement("b");
    // A measure reads to two decimals: an average of money is not a number of ten digits.
    const shown = n === null ? null : Math.round(n * 100) / 100;
    big.textContent = shown === null ? "—" : display(shown, Number.isInteger(shown) ? "int" : "float");
    // A KPI with a name (its tile's title) needs no formula under its number.
    box.replaceChildren(big);
    if (!this.getAttribute("aria-label")) {
      const name = document.createElement("span");
      name.textContent = label;
      box.append(name);
    }
    if (target !== undefined && n !== null && target) {
      const delta = document.createElement("span"), share = n / target;
      delta.className = share >= 1 ? "up" : "down";
      delta.textContent = `${Math.round(share * 100)}% of the target ${display(target, Number.isInteger(target) ? "int" : "float")}`;
      box.append(delta);
    }
  }
  /** The tiles of `data-tiles` under a map of the extent MAP, at the zoom whose tile is 256 pixels wide; clipped to the plot. */
  basemap(map) {
    const width = this.shadowRoot.querySelector("div").clientWidth || 720;
    const z = Math.max(0, Math.min(19, Math.round(Math.log2(((width / (map.hi - map.lo)) * 360) / 256))));
    const template = this.dataset.tiles, n = 2 ** z, images = new Map();
    const image = (url) => { if (!images.has(url)) { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => this.chart?.resize(); i.src = url; images.set(url, i); } return images.get(url); };
    return { type: "custom", silent: true, clip: true, z: 1, tooltip: { show: false }, data: tilesOf(map.lo, map.hi, map.ylo, map.yhi, z),
      renderItem: (params, api) => {
        const [x, y] = [api.value(0), api.value(1)], [left, top] = api.coord([(x / n) * 360 - 180, 180 - (y / n) * 360]), [right, bottom] = api.coord([((x + 1) / n) * 360 - 180, 180 - ((y + 1) / n) * 360]);
        const url = template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
        return { type: "image", style: { image: image(url), x: left, y: top, width: right - left, height: bottom - top } };
      } };
  }
  /** A pick: told to the page, and to the linked views; the same pick again clears it. */
  picked(filters) {
    const same = JSON.stringify(filters) === JSON.stringify(this.last || []);
    this.last = same ? [] : filters;
    this.dispatchEvent(new CustomEvent("pick", { bubbles: true, composed: true, detail: { filters: this.last } }));
    this.link.tell();
  }
  drawTable() {
    const table = this.querySelector(":scope > table"), mark = this.dataset.mark;
    if (!table || !table.tHead || !TABLE_MARKS.has(mark)) return;
    const names = [...table.tHead.rows[0].cells].map((c) => c.textContent);
    const rows = [...table.tBodies[0].rows].map((r) => [...r.cells].map((c) => (c.hasAttribute("data-null") ? null : c.textContent)));
    const x = names.indexOf(this.dataset.x), y = names.indexOf(this.dataset.y);
    const s = this.dataset.series ? names.indexOf(this.dataset.series) : -1;
    if (x < 0 || y < 0) return;
    // The table is a view that is reduced already: one option builder (viewOption) draws a table and a fetched view alike.
    const scatter = mark === "scatter";
    this.plot(viewOption({ mark, x: names[x], y: names[y], series: s < 0 ? "" : names[s], agg: "raw", types: {}, ordered: true,
      result: scatter ? { names, rows } : { names: s < 0 ? ["x", "value"] : ["x", "value", "series"], rows: rows.filter((r) => r[y] !== null).map((r) => (s < 0 ? [r[x], r[y]] : [r[x], r[y], r[s]])) } }));
  }
}
if (!customElements.get("giz-chart")) customElements.define("giz-chart", GizChart);
