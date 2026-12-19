// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <vok-grid>: one view of a relation as a grid, a pivot, a board, a timeline, a calendar, a gallery or a chart. The server owns every row:
// with `data-src` (a view, app/view.vok) the element asks only the window that the screen shows, as binary columnar frames, and the database
// sorts, filters, groups, pivots, profiles and reduces: it is the one engine. The element only derives what it shows from
// the answers: a pivot's show-as values and its top N of each group, the plan of a chart's reduction, and a brushed chart's steps
// from its cube. The light DOM stays the
// server's: a patch that changes the table or its attributes makes the element ask again. The grid draws on a canvas in its shadow
// root; a mirror of the visible window is the ARIA grid, so assistive technology reads what is drawn.
// It has no imports or client build: `Web.gridScript()` embeds the shared native control CSS. Its decisions are plain functions for tests.

function execCopyText(text) {
  const ta = document.createElement("textarea");
  ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;left:-9999px";
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch {}
  document.body.removeChild(ta);
  return ok;
}

// ---- frames ----

/** The frame GZV1 as columns: `{ head, n, columns: [{ name, type, enc, nulls, values }] }` (app/view.vok `frame`). */
export function decodeFrame(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== "GZV1") throw new Error("not a view frame");
  const size = view.getUint32(4, true), text = new TextDecoder();
  const head = JSON.parse(text.decode(bytes.subarray(8, 8 + size)));
  const n = head.rows;
  let at = 8 + size;
  const columns = head.columns.map((c) => {
    const nulls = bytes.slice(at, at + ((n + 7) >> 3));
    at += (n + 7) >> 3;
    let values;
    if (c.enc === "i64") {
      values = new Array(n);
      for (let i = 0; i < n; i++, at += 8) {
        const big = view.getBigInt64(at, true);
        // A number past 2^53 stays exact as text; the grid shows and copies it whole.
        values[i] = big <= 9007199254740991n && big >= -9007199254740991n ? Number(big) : big.toString();
      }
    } else if (c.enc === "f64") {
      values = new Float64Array(n);
      for (let i = 0; i < n; i++, at += 8) values[i] = view.getFloat64(at, true);
    } else if (c.enc === "bool") {
      values = new Array(n);
      for (let i = 0; i < n; i++) values[i] = bytes[at++] === 1;
    } else {
      const count = view.getUint32(at, true);
      at += 4;
      const words = new Array(count);
      for (let k = 0; k < count; k++) {
        const len = view.getUint32(at, true);
        words[k] = text.decode(bytes.subarray(at + 4, at + 4 + len));
        at += 4 + len;
      }
      values = new Array(n);
      for (let i = 0; i < n; i++, at += 4) values[i] = words[view.getUint32(at, true)];
    }
    return { name: c.name, type: c.type, enc: c.enc, nulls, values };
  });
  return { head, n, columns };
}
/** Whether row I of the frame column C is NULL. */
export const isNull = (c, i) => (c.nulls[i >> 3] & (1 << (i & 7))) !== 0;
/** The frame's rows as arrays of values (null for NULL), in the order of NAMES (all columns when none). */
export function frameRows(frame, names) {
  const cols = names ? names.map((n) => frame.columns.find((c) => c.name === n)) : frame.columns;
  const out = new Array(frame.n);
  for (let i = 0; i < frame.n; i++) out[i] = cols.map((c) => (!c || isNull(c, i) ? null : c.values[i]));
  return out;
}

// ---- values ----

export const NUMERIC = new Set(["int", "float", "decimal"]);
export const TEMPORAL = new Set(["date", "time", "clock"]);
/** The number of a value of a numeric or time column, or NaN. A time is milliseconds since 1970. */
export function numberOf(value, type) {
  if (value === null || value === undefined || value === "") return NaN;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (TEMPORAL.has(type)) {
    // The view writes a time as SQL does ("2026-11-02 00:00:00+00", the offset maybe hours only); no offset is UTC.
    const iso = String(value).replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00");
    const t = Date.parse(type === "date" ? value + "T00:00:00Z" : /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z");
    return Number.isNaN(t) ? NaN : t;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return n;
}
/** The text a person reads for VALUE of a column of TYPE: numbers grouped by the locale, NULL empty. */
export function display(value, type, format = {}) {
  if (value === null || value === undefined) return "";
  if (type === "boolean") return value === true || value === "true" ? "✓" : "";
  if (format.list) return listOf(value).join(", ");
  if (format.file) return String(value).split("/").filter(Boolean).pop() || String(value);
  if (format.stars && Number.isFinite(Number(value))) { const n = Math.max(0, Math.min(format.stars, Math.round(Number(value)))); return "★".repeat(n) + "☆".repeat(format.stars - n); }
  if (NUMERIC.has(type) && typeof value === "number" && Number.isFinite(value)) {
    if (format.currency) return value.toLocaleString(format.locale, { style: "currency", currency: format.currency });
    if (format.percent) return (value * 100).toLocaleString(format.locale, { maximumFractionDigits: format.digits ?? 1 }) + "%";
    return value.toLocaleString(format.locale, type === "int" ? { maximumFractionDigits: 0 } : { maximumFractionDigits: format.digits ?? 6 });
  }
  return String(value);
}
/** The values of a list cell (a multiple choice): its JSON array, or its text split at commas. */
export function listOf(value) {
  if (Array.isArray(value)) return value.map(String);
  const t = String(value ?? "").trim();
  if (!t) return [];
  if (t.startsWith("[")) { try { const a = JSON.parse(t); if (Array.isArray(a)) return a.map(String); } catch {} }
  return t.split(",").map((s) => s.trim()).filter(Boolean);
}
/** How a column of a no-code field KIND (desk/data.vok FIELD_KINDS) shows its values; a kind that shows as its type has none. */
export function kindFormat(kind) {
  if (kind === "currency") return { currency: "USD" };
  if (kind === "percent") return { percent: true };
  if (kind === "rating") return { stars: 5 };
  if (kind === "multi_select") return { list: true };
  if (kind === "attachment") return { file: true };
  return undefined;
}
/** The glyph of a field kind in its column's head: what a column holds, seen before its values. */
const KIND_ICONS = { text: "Aa", long_text: "¶", number: "#", integer: "#", currency: "$", percent: "%", rating: "★", boolean: "☑", date: "◷", datetime: "◷", select: "◉", multi_select: "☷", email: "@", url: "↗", phone: "☎", relation: "⇢", attachment: "⎘", user: "☺", json: "{}", formula: "ƒ", lookup: "⤷", rollup: "Σ", created: "⊕", updated: "↻", ai: "✦" };
/** The glyph of the column COL: its kind's, else its type's. */
function kindIcon(col) { return KIND_ICONS[col.kind] || (NUMERIC.has(col.type) ? "#" : TEMPORAL.has(col.type) ? "◷" : col.type === "boolean" ? "☑" : "Aa"); }
/** The hue of the choice V of COL: by its place among the column's choices, else by its text, so a value keeps one color in every view. */
export function choiceHue(col, v) {
  let at = (col.values || []).indexOf(v);
  if (at < 0) { at = 0; for (const ch of String(v)) at = (at * 31 + ch.charCodeAt(0)) >>> 0; }
  return (at * 137.5 + 210) % 360;
}
/** How well Q (lowercase) names T (lowercase): each word of Q must match in T, in any order ("sort price" finds "Price › Sort
 * ascending"); -1 when one does not. Lower is better. */
export function fuzzy(q, t) {
  let score = 0;
  for (const w of q.split(/\s+/)) { if (!w) continue; const s = fuzzyWord(w, t); if (s < 0) return -1; score += s; }
  return score;
}
/** How well the word Q names T: a word of T that starts with Q, then Q inside a word, then Q's letters in order with the fewest gaps. */
function fuzzyWord(q, t) {
  const i = t.indexOf(q);
  if (i >= 0) return i === 0 || t[i - 1] === " " ? 0 : 1 + i / 100;
  let at = 0, gaps = 0;
  for (const ch of q) { const j = t.indexOf(ch, at); if (j < 0) return -1; gaps += j - at; at = j + 1; }
  return 10 + gaps;
}
/** The wire text of VALUE, as the server reads a form field (the copy of a cell, the `before` of a change). */
export function wire(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

// ---- the clipboard ----

/** Rows of cells from tab-separated text, as a spreadsheet copies it: a quoted cell may hold tabs, newlines and doubled quotes. */
export function parseTSV(text) {
  const rows = [];
  let row = [], cell = "", i = 0, quoted = false;
  const t = text.replace(/\r\n?/g, "\n");
  while (i < t.length) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === "") { quoted = true; i++; continue; }
    if (ch === "\t") { row.push(cell); cell = ""; i++; continue; }
    if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; continue; }
    cell += ch; i++;
  }
  if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}
/** Rows of cells as tab-separated text; a cell with a tab, newline or quote is quoted. */
export function toTSV(rows) {
  return rows.map((r) => r.map((c) => {
    const s = c ?? "";
    return /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join("\t")).join("\n");
}
const escapeHTML = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Rows of cells as an HTML table, the form a word processor or a spreadsheet pastes with its layout. HEAD is the first row's names. */
export function toHTML(rows, head) {
  let out = "<table>";
  if (head) out += "<thead><tr>" + head.map((h) => `<th>${escapeHTML(h)}</th>`).join("") + "</tr></thead>";
  out += "<tbody>" + rows.map((r) => "<tr>" + r.map((c) => `<td>${escapeHTML(c)}</td>`).join("") + "</tr>").join("") + "</tbody></table>";
  return out;
}

// ---- the fill handle ----

/** N values that continue SEED, a run of cells: numbers and dates of one step go on by the step, a text that ends in a number counts on,
 * anything else repeats the run. */
export function fillSeries(seed, n, type) {
  const out = [];
  if (seed.length === 0) return out;
  const nums = seed.map((v) => numberOf(v, type));
  const numeric = (NUMERIC.has(type) || TEMPORAL.has(type)) && nums.every((x) => Number.isFinite(x));
  if (numeric && seed.length >= 1) {
    const step = seed.length >= 2 ? (nums[nums.length - 1] - nums[0]) / (nums.length - 1) : 0;
    const steady = seed.length < 2 || nums.every((x, k) => k === 0 || Math.abs(x - nums[k - 1] - step) < 1e-9 * Math.max(1, Math.abs(step)));
    if (steady && step !== 0) {
      const last = nums[nums.length - 1];
      for (let k = 1; k <= n; k++) out.push(asType(last + step * k, type));
      return out;
    }
  }
  const tail = seed.map((v) => /^(.*?)(\d+)$/.exec(String(v ?? "")));
  if (type === "text" && tail.every((m) => m && m[1] === tail[0][1])) {
    const ns = tail.map((m) => Number(m[2]));
    const step = ns.length >= 2 ? ns[ns.length - 1] - ns[ns.length - 2] : 1;
    const width = tail[tail.length - 1][2].length;
    for (let k = 1; k <= n; k++) out.push(tail[0][1] + String(ns[ns.length - 1] + step * k).padStart(width, "0"));
    return out;
  }
  for (let k = 0; k < n; k++) out.push(seed[k % seed.length]);
  return out;
}
export function asType(x, type) {
  if (type === "date") return new Date(x).toISOString().slice(0, 10);
  if (type === "time") return new Date(x).toISOString().replace("T", " ").replace(/\.000Z$|Z$/, "");
  if (type === "int") return Math.round(x);
  return Math.round(x * 1e9) / 1e9;
}

// ---- selections ----

/** A range with its corners in order: `{ r0, c0, r1, c1 }`, both ends included. */
export const norm = (a) => ({ r0: Math.min(a.r0, a.r1), c0: Math.min(a.c0, a.c1), r1: Math.max(a.r0, a.r1), c1: Math.max(a.c0, a.c1) });
export const inRange = (a, r, c) => r >= a.r0 && r <= a.r1 && c >= a.c0 && c <= a.c1;
/** The count, sum, mean, least and greatest of the numbers among VALUES (what the status bar says of a selection). */
export function summarize(values) {
  let count = 0, numbers = 0, sum = 0, min = Infinity, max = -Infinity;
  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    count++;
    const x = typeof v === "number" ? v : Number(v);
    if (typeof v !== "boolean" && Number.isFinite(x)) { numbers++; sum += x; if (x < min) min = x; if (x > max) max = x; }
  }
  return { count, numbers, sum, avg: numbers ? sum / numbers : NaN, min: numbers ? min : NaN, max: numbers ? max : NaN };
}
/** The changes that undo CHANGES: each `set` back to its `before`, checked against its `value`. */
export function invert(changes) {
  return changes.slice().reverse().map((c) => ({ op: "set", key: c.key, name: c.name, value: c.before ?? undefined, before: c.value ?? undefined, check: true }));
}

// ---- conditional formats ----

/** The look of a cell by RULES (in order; a later rule wins a property): `{ kind: "bar"|"scale"|"when", … }`. STATS is the column's
 * `{ min, max }`. The answer is `{ fill, ink, bar }` (bar: 0..1 of the cell's width). */
export function lookOf(rules, value, type, stats) {
  const look = {};
  const x = numberOf(value, type);
  for (const r of rules || []) {
    if (r.kind === "bar" && Number.isFinite(x) && stats && stats.max > stats.min) {
      look.bar = Math.max(0, Math.min(1, (x - Math.min(0, stats.min)) / (stats.max - Math.min(0, stats.min))));
      look.barColor = r.color;
    } else if (r.kind === "scale" && Number.isFinite(x) && stats && stats.max > stats.min) {
      const t = (x - stats.min) / (stats.max - stats.min);
      look.fill = mix(r.low || "#f8696b", r.high || "#63be7b", t, r.mid || "#ffeb84");
    } else if (r.kind === "when" && test(r, value, x)) {
      if (r.fill) look.fill = r.fill;
      if (r.ink) look.ink = r.ink;
      if (r.bold) look.bold = true;
    }
  }
  return look;
}
function test(r, value, x) {
  const y = Number(r.value);
  if (r.op === "gt") return x > y;
  if (r.op === "ge") return x >= y;
  if (r.op === "lt") return x < y;
  if (r.op === "le") return x <= y;
  if (r.op === "eq") return String(value ?? "") === String(r.value ?? "");
  if (r.op === "ne") return String(value ?? "") !== String(r.value ?? "");
  if (r.op === "contains") return String(value ?? "").toLowerCase().includes(String(r.value ?? "").toLowerCase());
  if (r.op === "null") return value === null || value === undefined;
  return false;
}
const hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
function mix(low, high, t, mid) {
  const [a, b] = t < 0.5 ? [hex(low), hex(mid)] : [hex(mid), hex(high)];
  const u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  return "#" + a.map((v, k) => Math.round(v + (b[k] - v) * u).toString(16).padStart(2, "0")).join("");
}

// ---- pivot ----

/** The wide layout of a pivot from the long rows of an `aggregate` by ROWS then COLS (each row: the keys, then the count, then the
 * measures): the distinct row keys and column keys in order, and the cell of each pair. */
export function pivotLayout(rows, nRows, nCols, nValues) {
  const rowKeys = new Map(), colKeys = new Map(), cells = new Map();
  for (const r of rows) {
    const rk = JSON.stringify(r.slice(0, nRows)), ck = JSON.stringify(r.slice(nRows, nRows + nCols));
    if (!rowKeys.has(rk)) rowKeys.set(rk, r.slice(0, nRows));
    if (!colKeys.has(ck)) colKeys.set(ck, r.slice(nRows, nRows + nCols));
    cells.set(rk + "\u0000" + ck, r.slice(nRows + nCols, nRows + nCols + nValues));
  }
  const order = (m) => [...m.entries()].sort((a, b) => compareKeys(a[1], b[1]));
  return { rows: order(rowKeys), cols: order(colKeys), cell: (rk, ck) => cells.get(rk + "\u0000" + ck) };
}
function compareKeys(a, b) {
  for (let k = 0; k < a.length; k++) {
    const d = compare(a[k], b[k]);
    if (d) return d;
  }
  return 0;
}
/** The order of two values: NULL last, numbers by value, the rest by the locale's collation with numbers inside texts. */
export function compare(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return COLLATOR.compare(String(a), String(b));
}
const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The numbers of a sparkline cell: an array, or a text that lists numbers (`[1,2,3]`, `{1,2,3}`, `1 2 3`); at most 500. */
export function sparkNumbers(v) {
  if (v === null || v === undefined) return [];
  const list = Array.isArray(v) ? v : String(v).match(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g) || [];
  return list.slice(0, 500).filter((x) => x !== null && x !== "").map(Number).filter(Number.isFinite);
}
/** The runs of equal header bands in LABELS (one per column, "" none): `{ from, to, label }`, so a band spans its columns once. */
export function bandRuns(labels) {
  const out = [];
  labels.forEach((label, k) => {
    const last = out[out.length - 1];
    if (last && last.label === label) last.to = k; else out.push({ from: k, to: k, label });
  });
  return out;
}
/** The order values of rows that move: VALS are the order column's values of a window of rows in order; rows LO..HI move after row TO
 * (down) or before it (up). The answer gives each row of the window its new value, so only the window's rows change. Tied or empty values
 * are spread first: whole numbers from the first value, else evenly between the first and last value. */
export function moveRows(vals, lo, hi, to) {
  const m = vals.length, idx = vals.map((_, k) => k);
  const block = idx.slice(lo, hi + 1), rest = idx.filter((k) => k < lo || k > hi);
  const at = to > hi ? rest.indexOf(to) + 1 : rest.indexOf(to);
  rest.splice(at, 0, ...block);
  const nums = vals.map(Number);
  const rising = vals.every((v, k) => v !== null && v !== undefined && v !== "" && Number.isFinite(nums[k]) && (k === 0 || nums[k] > nums[k - 1]));
  let vs = vals;
  if (!rising) {
    const first = Number.isFinite(nums[0]) && vals[0] !== null ? nums[0] : 1, last = nums[m - 1];
    const whole = vals.every((v) => v === null || v === undefined || Number.isInteger(Number(v)));
    vs = vals.map((_, k) => (whole || !(last > first) ? first + k : first + ((last - first) * k) / (m - 1)));
  }
  const next = new Array(m);
  rest.forEach((k, j) => { next[k] = vs[j]; });
  return next;
}
/** A JSON paste: an array of objects (or one object) as rows of named values, else null. */
export function jsonRows(text) {
  const t = text.trim();
  if (!t.startsWith("[") && !t.startsWith("{")) return null;
  let v;
  try { v = JSON.parse(t); } catch { return null; }
  const list = Array.isArray(v) ? v : [v];
  return list.length && list.every((o) => o && typeof o === "object" && !Array.isArray(o)) ? list : null;
}
/** The value of a date, time or clock input for the wire text TEXT, and the wire text of an input's VALUE (a time keeps no zone). */
export function toInput(text, type) {
  if (text === null || text === undefined) return "";
  if (type === "multi") return listOf(text).join(", ");
  if (type === "datetime-local") return String(text).replace(" ", "T").replace(/(\.\d+)?([zZ]|[+-]\d\d:?\d\d)?$/, "").slice(0, 19);
  return String(text);
}
export function fromInput(value, type) {
  if (value === "") return null;
  if (type === "multi") return JSON.stringify(listOf(value));
  return type === "datetime-local" ? value.replace("T", " ") : value;
}
/** What the control INPUT holds as its wire text: a multi-select's kind, else its type. */
const kindOf = (input) => input.dataset.kind || input.type;
const valueOf = (input) => input.type === "checkbox" ? (input.checked ? "true" : "false") : fromInput(input.value, kindOf(input));

// ---- sources ----

/** The view at SRC (app/view.vok): each operation is one POST of a JSON ask; a frame comes back as columns, the rest as JSON. */
export function remote(src) {
  const send = async (headers, body, signal) => {
    const res = await fetch(src, { method: "POST", headers, body, credentials: "same-origin", signal });
    if (!res.ok) {
      let message = res.statusText;
      try { message = (await res.json()).message || message; } catch {}
      const e = new Error(message);
      e.status = res.status;
      throw e;
    }
    return res;
  };
  const post = (ask, signal) => send({ "content-type": "application/json" }, JSON.stringify(ask), signal);
  // An import's body is the file itself, read as it comes (app/view.vok importing); its ask rides in a header.
  const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const framed = async (ask, signal) => {
    const f = decodeFrame(await (await post(ask, signal)).arrayBuffer());
    return { head: f.head, names: f.columns.map((c) => c.name), types: f.columns.map((c) => c.type), rows: frameRows(f) };
  };
  return {
    describe: async (spec, signal) => (await post({ op: "describe", spec }, signal)).json(),
    rows: (ask, signal) => framed({ ...ask, op: "rows" }, signal),
    aggregate: (ask, signal) => framed({ ...ask, op: "aggregate" }, signal),
    values: (ask, signal) => framed({ ...ask, op: "values" }, signal),
    reduce: (ask, signal) => framed({ ...ask, op: "reduce" }, signal),
    marks: (ask, signal) => framed({ ...ask, op: "marks" }, signal),
    profile: async (ask, signal) => (await post({ ...ask, op: "profile" }, signal)).json(),
    apply: async (changes) => (await post({ op: "apply", changes })).json(),
    export: async (ask) => (await post({ ...ask, op: "export" })).blob(),
    save: async (ask) => (await post({ ...ask, op: "export" })).json(),
    // NAME, the file's name, gives its type: an Excel workbook, else CSV text, sent as it is when it is already gzip (.gz).
    import: async (ask, body, name) => (await send({ "content-type": /\.xlsx$/i.test(name) ? XLSX : "text/csv", ...(/\.gz$/i.test(name) ? { "content-encoding": "gzip" } : {}), "vok-import": encodeURIComponent(JSON.stringify(ask)) }, body)).json(),
    notes: async (keys) => (await post({ op: "notes", keys })).json(),
    note: async (key, field, body) => (await post({ op: "note", key, field, body })).json(),
    history: async (key) => (await post({ op: "history", key })).json(),
  };
}
/** The name of the note on the cell of the row KEY (wire values) and the column FIELD. */
const noteOf = (key, field) => JSON.stringify([key, field]);
// ---- linked views ----

/** VIEW (a grid, a chart, a filter) joins the views of its `data-link`: each tells the others its filters (a `vok-link` event), and HEARD
 * takes the filters another one told. A view that joins asks the others to tell theirs again, so the order of their start does not
 * matter, and tells its own at once; one that leaves takes its filters back. TOLD gives VIEW's own filters. While a chart is brushed it
 * tells `brush` (the field, its span and the brushed part) at each move, and BRUSHED, when given, takes it; the filters come at the end. */
/** The FILTERS of linked views on the FIELDS a view has: a filter on a field it lacks is theirs alone. */
export function ofFields(filters, fields) {
  const known = new Set(fields);
  return filters.filter((f) => known.has(f.field));
}
export function linked(view, heard, told, brushed) {
  const say = (detail) => { if (view.dataset.link) document.dispatchEvent(new CustomEvent("vok-link", { detail: { link: view.dataset.link, from: view, ...detail } })); };
  const tell = () => say({ filters: told() });
  const on = (e) => {
    const d = e.detail;
    if (!d || d.from === view || !view.dataset.link || d.link !== view.dataset.link) return;
    if (d.ask) { if (told().length) tell(); return; }
    if (d.brush) { brushed?.(d.from, d.brush); return; }
    heard(d.from, d.filters || []);
  };
  document.addEventListener("vok-link", on);
  say({ ask: true });
  if (told().length) tell();
  return { tell, brush: (b) => say({ brush: b }), leave: () => { document.removeEventListener("vok-link", on); say({ filters: [] }); } };
}
/** The filters that the form controls in ROOT give, one per control with a `name` (the field) and a value: `data-op` names the filter
 * (`ge` and `le` for the ends of a range); without it a text or search box gives `contains`, a multiple select or the checked boxes of a
 * name `in`, any other control `eq`. An empty or disabled control gives none. */
export function inputFilters(root) {
  const out = [], boxes = new Map();
  for (const c of root.querySelectorAll("input[name], select[name], textarea[name]")) {
    if (c.disabled) continue;
    if (c.type === "checkbox") { if (!boxes.has(c.name)) boxes.set(c.name, { op: c.dataset.op || "in", values: [] }); if (c.checked) boxes.get(c.name).values.push(c.value); continue; }
    if (c.type === "radio" && !c.checked) continue;
    const values = c.multiple ? [...c.selectedOptions].map((o) => o.value) : [c.value.trim()];
    if (!values.filter((v) => v !== "").length) continue;
    out.push({ field: c.name, op: c.dataset.op || (c.multiple ? "in" : ["text", "search"].includes(c.type) ? "contains" : "eq"), values });
  }
  for (const [field, b] of boxes) if (b.values.length) out.push({ field, op: b.op, values: b.values });
  return out;
}
/** `<vok-filter data-link="NAME">` around form controls: the inputs of the views of that link (a search, a range, a set of values), each
 * a filter of its field (`inputFilters`). A view that has no such field ignores it. Without script the controls are a plain form. */
class VokFilter extends (typeof HTMLElement === "undefined" ? class {} : HTMLElement) {
  connectedCallback() {
    this.link = linked(this, () => {}, () => inputFilters(this));
    this.onChange = () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.link.tell(), 150); };
    this.addEventListener("input", this.onChange);
    this.addEventListener("change", this.onChange);
  }
  disconnectedCallback() {
    clearTimeout(this.timer);
    this.removeEventListener("input", this.onChange);
    this.removeEventListener("change", this.onChange);
    this.link.leave();
  }
}

// ---- the block cache: windows of rows, the most recently drawn kept ----

const BLOCK = 128, BLOCKS = 96;
// The most changes a grid can undo, and the most cell marks it keeps (notes of rows read, flashes not drawn yet): a long
// session grew both without bound.
const MOST_UNDO = 200, MOST_MARKS = 20000;
/** Keeps MAP within MOST_MARKS entries, the oldest set first going. */
const bounded = (map) => { while (map.size > MOST_MARKS) map.delete(map.keys().next().value); return map; };
// The most changes of one apply (app/view.vok CHANGES): a larger paste or clear is refused here, not half sent.
const CHANGES = 100000;
class Blocks {
  constructor(load) { this.load = load; this.map = new Map(); this.busy = new Map(); this.gen = 0; }
  clear(keep) {
    this.gen++;
    for (const a of this.busy.values()) a.abort();
    this.busy.clear();
    // Kept blocks stay drawable, marked stale, until their new rows come: a live change never blanks the screen.
    if (keep) for (const b of this.map.values()) b.stale = true;
    else this.map.clear();
  }
  /** Row I if its block is here (fresh or stale), else undefined; a missing or stale block is asked once. */
  get(i, wake) {
    const k = Math.floor(i / BLOCK), b = this.map.get(k);
    if (!b || b.stale) this.ask(k, wake);
    if (!b) return undefined;
    this.map.delete(k); this.map.set(k, b);
    return b.rows[i - k * BLOCK];
  }
  has(i) { const b = this.map.get(Math.floor(i / BLOCK)); return !!b && !b.stale; }
  ask(k, wake) {
    if (this.busy.has(k) || this.busy.size >= 6) return;
    const abort = new AbortController(), gen = this.gen;
    this.busy.set(k, abort);
    this.load(k * BLOCK, BLOCK, abort.signal).then((r) => {
      if (gen !== this.gen) return;
      const old = this.map.get(k);
      this.map.set(k, { rows: r.rows, names: r.names, types: r.types, head: r.head, was: old ? old.rows : null, at: performance.now() });
      while (this.map.size > BLOCKS) this.map.delete(this.map.keys().next().value);
      wake(r);
    }, (e) => { if (e.name !== "AbortError") wake(null, e); }).finally(() => { if (this.busy.get(k) === abort) this.busy.delete(k); if (gen === this.gen) wake(); });
  }
  /** Rows FROM to FROM + COUNT, loading what is missing (a copy, a paste or a fill reads them whole). */
  async range(from, count) {
    const out = [];
    for (let k = Math.floor(from / BLOCK); k * BLOCK < from + count; k++) {
      let b = this.map.get(k);
      if (!b || b.stale) {
        const r = await this.load(k * BLOCK, BLOCK); b = { rows: r.rows, names: r.names, types: r.types, head: r.head }; this.map.set(k, b);
        // The cache keeps BLOCKS blocks, as ask does: a long copy reads through it, it does not grow it.
        while (this.map.size > BLOCKS) this.map.delete(this.map.keys().next().value);
      }
      for (let i = 0; i < b.rows.length; i++) { const at = k * BLOCK + i; if (at >= from && at < from + count) out.push(b.rows[i]); }
    }
    return out;
  }
}

// ---- the element ----

const LAYOUTS = ["grid", "pivot", "record", "transpose", "board", "timeline", "calendar", "gallery", "chart", "form"];
const LAYOUT_ICONS = { grid: "▦", pivot: "⊞", record: "▤", transpose: "⇄", board: "▥", timeline: "☰", calendar: "▣", gallery: "◫", chart: "▲", form: "✎" };
const EXPR_HELP = "Columns by name or [name]; + - * / % & = <> < > and or not; IF, AND, OR, NOT, ISBLANK, COALESCE, ROUND, ABS, FLOOR, CEIL, UPPER, LOWER, TRIM, LEN, LEFT, RIGHT, CONCAT, YEAR, QUARTER, MONTH, DAY, PERIOD(date, 'month').";
const DENSITY = { compact: 24, normal: 30, comfortable: 38 };
const AGGS = ["count", "distinct", "sum", "avg", "min", "max", "median", "p25", "p75", "p90", "p95", "p99", "stddev", "variance"];
/** The aggregates whose parts add up over the steps of a brush (app/view.vok `cubeOf`). */
const ADDITIVE = ["count", "sum", "avg", "min", "max"];
/** What people read for a measure: its name, its expression, or its aggregate of a column. */
export function measureLabel(m) { return m.name || m.expr || (m.field === "*" ? "Count" : `${m.agg}(${m.field})`); }
const OPS = [["contains", "contains"], ["eq", "="], ["ne", "≠"], ["gt", ">"], ["ge", "≥"], ["lt", "<"], ["le", "≤"], ["between", "between"], ["starts", "starts with"], ["ends", "ends with"], ["null", "is empty"], ["notnull", "is not empty"]];
const MAX_SCROLL = 8000000; // Browsers stop growing a box near 2^24 px: past it a scroll position maps to a row by proportion.
// Web.gridScript embeds controls.css here, so native controls have one owner across document and shadow boundaries.
const CONTROL_STYLE = "";
const STYLE = `
:host{--control-text:var(--text-sm);--g-fg:var(--color-fg);--g-bg:var(--color-bg);--g-head:var(--color-surface);--g-line:var(--color-line);--g-muted:var(--color-muted);--g-accent:var(--color-accent);--g-on-accent:var(--color-on-accent);--g-hover:var(--color-hover);--g-zebra:var(--color-hover);--g-danger:var(--color-danger);--g-radius:var(--radius-md);--g-radius-sm:var(--radius-md);--g-ctl:var(--control-h);--g-shadow:var(--shadow-pop);--g-ease:cubic-bezier(.2,.8,.2,1);display:block;position:relative;font:var(--text-sm)/1.4 var(--font-sans);color:var(--g-fg)}
${CONTROL_STYLE}
*{box-sizing:border-box}
:where(button,select,input,textarea){font:inherit;color:inherit}
.bar .ui-control{width:auto}
.pop .ui-control{max-width:100%}
.bar{display:var(--vok-grid-bar,flex);flex-wrap:wrap;gap:6px;align-items:center;padding:6px 8px;border:1px solid var(--g-line);border-bottom:0;border-radius:var(--g-radius) var(--g-radius) 0 0;background:var(--g-head)}
.bar input[type=search]{min-width:10rem;flex:1 1 12rem;max-width:22rem}
.views{display:flex;gap:2px;flex:1 0 100%;overflow-x:auto;scrollbar-width:none;margin:0 -8px 2px;padding:0 12px 6px 8px;border-bottom:1px solid var(--g-line);mask-image:linear-gradient(to right,black calc(100% - 24px),transparent)}
.bar .views button{flex:none;white-space:nowrap;gap:6px;padding:0 10px;border:0;background:none;box-shadow:none;color:var(--g-muted)}
.bar .views button[aria-selected=true]{color:var(--g-fg);background:var(--g-bg);font-weight:600;box-shadow:inset 0 -2px 0 var(--g-accent),0 1px 2px rgb(15 23 42/.08)}
:host([data-entry]) :is(.bar,.status){display:none}
:host([data-entry]) .stage{height:auto;border:0;background:none}
:host([data-entry]) .panel{position:static}
:host([data-entry]) .record{padding:0;grid-template-columns:max-content minmax(0,1fr)}
.views .vi{opacity:.75}
.pill{display:inline-block;padding:0 8px;border-radius:999px;background:hsl(var(--h) 75% 55% / .22);margin-inline-end:4px;line-height:1.6}
.card small .k{color:var(--g-muted);margin-inline-end:6px}
.bar .cmdk{color:var(--g-muted);font-size:.85em;letter-spacing:.02em}
.palette{width:min(34rem,calc(100% - 16px));padding:8px}
.palette input{width:100%;height:38px;font-size:1.05em}
.commands{max-height:20rem;min-height:0;overflow:auto;margin-top:6px}
.commands [role=option]{display:block;padding:7px 10px;border-radius:var(--g-radius-sm);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.commands [role=option][aria-selected=true]{background:color-mix(in srgb,var(--g-accent) 14%,transparent)}
.bar .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;white-space:nowrap;min-height:var(--g-ctl);padding:0 8px;border:1px dashed var(--g-line);border-radius:var(--g-radius-sm);color:var(--g-muted)}
.bar .chips .more{margin-inline-start:4px;padding-inline-start:8px;border-inline-start:1px solid var(--g-line)}
.bar .pair-ctl{display:inline-flex;gap:4px;flex:none;align-items:center}
.chip{display:inline-flex;gap:4px;align-items:center;height:22px;padding:0 4px 0 8px;border-radius:11px;background:var(--g-bg);border:1px solid var(--g-line);color:var(--g-fg)}
.bar .chip button{height:18px;min-height:0;width:18px;padding:0;border:0;border-radius:50%;background:none;box-shadow:none;line-height:1}
.grow{flex:1}
.count{color:var(--g-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.with{color:var(--g-muted);border:1px solid var(--g-line);border-radius:999px;padding:1px 8px;white-space:nowrap;max-width:24ch;overflow:hidden;text-overflow:ellipsis}
.with[hidden]{display:none}
.stage{position:relative;height:var(--vok-grid-height,var(--h,420px));border:1px solid var(--g-line);background:var(--g-bg);overflow:visible}
canvas{position:absolute;inset:0;display:block;pointer-events:none}
.scroll{position:absolute;inset:0;overflow:auto;outline:none;overscroll-behavior:contain;direction:ltr}
.scroll:focus-visible{box-shadow:inset 0 0 0 2px var(--g-accent)}
.spacer{position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none}
.editor{position:absolute;z-index:3;display:none;margin:0;padding:4px 7px;border:2px solid var(--g-accent);border-radius:2px;background:var(--g-bg);resize:none;outline:none;overflow:hidden;white-space:pre-wrap;box-shadow:0 4px 16px rgb(0 0 0/.18)}
.editor.typed{padding:2px 5px;height:auto}
.filter{position:absolute;z-index:2;height:24px;padding:0 6px;border:1px solid var(--g-line);border-radius:4px;background:var(--g-bg);font-size:12px}
.pop{position:absolute;z-index:6;min-width:12rem;max-width:22rem;max-height:min(80vh,34rem);overflow:auto;padding:4px;border:1px solid var(--g-line);border-radius:var(--g-radius);background:var(--g-bg);box-shadow:var(--g-shadow);animation:vok-in .14s var(--g-ease)}
.pop.dialog{display:flex;flex-direction:column;gap:2px;padding:8px;max-width:min(30rem,calc(100% - 16px));max-height:calc(100% - 16px)}
.pop.wide{width:min(46rem,calc(100% - 16px));max-width:none}
.pop [role^=menuitem]{justify-content:flex-start;gap:8px;width:100%;padding:0 10px;border:0;border-radius:var(--radius-md);background:none;box-shadow:none;text-align:start;font-weight:400}
.pop [role^=menuitem]:hover,.pop [role^=menuitem]:focus{background:var(--g-hover);outline:none}
.pop [role^=menuitem][aria-disabled=true]{opacity:.45;pointer-events:none}
.pop hr{border:0;border-top:1px solid var(--g-line);margin:4px 0}
.pop .kbd{margin-inline-start:auto;color:var(--g-muted);font-size:11px}
.pop label{display:flex;gap:8px;align-items:center;padding:3px 8px;cursor:pointer}
.pop label.field{display:grid;grid-template-columns:5rem 1fr;gap:10px;padding:4px 8px}
.pop label.field>span{color:var(--g-muted)}
.pop .row{display:flex;gap:6px;align-items:center;padding:4px}
.pop .row.end{justify-content:flex-end;padding-top:8px}
.pop input:not([type=checkbox],[type=radio],[type=range],[type=file]){min-width:0;flex:1}
.pop .n{margin-inline-start:auto;color:var(--g-muted);font-variant-numeric:tabular-nums}
.pop h3{margin:6px 8px;font-size:12px;color:var(--g-muted);font-weight:600}
.pop.dialog>h3{margin:2px 8px 8px;font-size:15px;color:var(--g-fg)}
.pop .hint{margin:4px 8px;color:var(--g-muted);font-size:12px;max-width:22rem}
.pop .err{margin:4px 8px;color:var(--g-danger);max-width:22rem}
.pop .err:empty{display:none}
.pop textarea.expr{width:22rem;font:var(--text-sm,13px) var(--font-mono,ui-monospace,monospace)}
.pop.hist-pop{width:24rem;max-width:24rem}
.pop .empty{margin:8px}
.drop{display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:center;margin:4px 8px;padding:18px;border:1.5px dashed var(--g-line);border-radius:var(--g-radius);color:var(--g-muted);text-align:center;cursor:pointer}
.pop.over .drop{border-color:var(--g-accent);background:color-mix(in srgb,var(--g-accent) 7%,transparent)}
.preview .table{margin:4px 8px;max-height:16rem;overflow:auto;border:1px solid var(--g-line);border-radius:var(--g-radius-sm)}
.preview table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
.preview th,.preview td{padding:4px 8px;border-bottom:1px solid var(--g-line);white-space:nowrap;text-align:start;max-width:14rem;overflow:hidden;text-overflow:ellipsis}
.preview thead th{position:sticky;top:0;background:var(--g-head);font-weight:600}
.preview thead tr+tr th{top:29px;padding:4px}
.preview select{width:100%}
.tip{position:absolute;z-index:7;pointer-events:none;padding:6px 8px;border-radius:var(--g-radius-sm);background:var(--g-fg);color:var(--g-bg);font-size:12px;white-space:pre;max-width:24rem}
.toast{position:absolute;inset-inline-start:50%;bottom:40px;z-index:8;transform:translateX(-50%);padding:8px 14px;border-radius:var(--g-radius);background:var(--g-fg);color:var(--g-bg);box-shadow:var(--g-shadow);pointer-events:none;animation:vok-in .18s var(--g-ease)}
.status{display:flex;flex-wrap:wrap;gap:14px;align-items:center;min-height:26px;padding:2px 8px;border:1px solid var(--g-line);border-top:0;border-radius:0 0 var(--g-radius) var(--g-radius);background:var(--g-head);color:var(--g-muted);font-size:12px;font-variant-numeric:tabular-nums}
.status b{color:var(--g-fg);font-weight:600}
.status .err{color:var(--g-danger)}
.panel{position:absolute;inset:0;overflow:auto;background:var(--g-bg)}
.record{display:grid;grid-template-columns:minmax(8rem,max-content) minmax(0,32rem);gap:6px 12px;padding:4px 14px 14px;align-items:center}
.record label{display:contents}
.record-history{padding:0 14px 14px}.record-history h3{margin:8px 0;font-size:.95em}.record-history ol{margin:0;padding-left:18px;display:grid;gap:4px}.record-history small{color:var(--g-muted)}
.record label>span{color:var(--g-muted);text-align:end}
.record :is(input:not([type=checkbox],[type=range]),select,textarea){width:100%}
.record textarea{height:auto;padding:4px 8px}
.record output{padding:4px 0;overflow-wrap:anywhere}
.record .row{grid-column:2}
.record .note{margin-left:12px;color:var(--g-muted)}.record .note.err{color:var(--g-danger)}
.lanes{display:flex;gap:10px;align-items:flex-start;padding:10px;min-height:100%}
.lane{flex:0 0 17rem;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:var(--g-radius);background:var(--g-head)}
.lane.over{outline:2px dashed var(--g-accent)}
.lane h3{display:flex;margin:0 2px 2px;font-size:12px;font-weight:600}
.lane h3 span{margin-inline-start:auto;color:var(--g-muted)}
.card{padding:8px 10px;border:1px solid var(--g-line);border-radius:7px;background:var(--g-bg);cursor:grab;box-shadow:var(--shadow-sm,0 1px 2px rgb(0 0 0/.06));transition:box-shadow .12s,transform .12s}
.card:hover{box-shadow:0 4px 12px rgb(15 23 42/.1)}
.card:focus-visible{outline:2px solid var(--g-accent)}
.card b{display:block;margin-bottom:2px}
.card small{display:block;color:var(--g-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.more{border:0;background:none;color:var(--color-link,var(--g-accent));cursor:pointer;padding:4px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(13rem,1fr));gap:12px;padding:12px}
.gallery .card{cursor:default;padding:0;overflow:hidden}
.gallery img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:var(--g-head)}
.gallery .body{padding:8px 10px}
.month{display:grid;grid-template-columns:repeat(7,1fr);grid-auto-rows:minmax(6.5rem,1fr);min-height:100%}
.month>div{border-inline-end:1px solid var(--g-line);border-bottom:1px solid var(--g-line);padding:4px;overflow:hidden;min-width:0}
.month>div.out{background:var(--g-head);color:var(--g-muted)}
.month>div.today .d{background:var(--g-accent);color:var(--g-on-accent);border-radius:10px;padding:0 6px}
.month>div.over{outline:2px dashed var(--g-accent);outline-offset:-2px}
.month .wd{font-size:11px;color:var(--g-muted);text-align:center;padding:4px;min-height:0}
.ev{display:block;width:100%;margin-top:2px;padding:1px 6px;border:0;border-radius:4px;background:color-mix(in srgb,var(--g-accent) 16%,transparent);text-align:start;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:grab}
.tl{position:relative}
.tl .axis{position:sticky;top:0;z-index:1;height:28px;background:var(--g-head);border-bottom:1px solid var(--g-line)}
.tl .tick{position:absolute;top:0;height:100%;border-inline-start:1px solid var(--g-line);padding:5px 4px;font-size:11px;color:var(--g-muted);white-space:nowrap}
.tl .lane-row{position:relative;height:30px;border-bottom:1px solid var(--g-line)}
.tl .lane-row span{position:sticky;left:0;z-index:1;display:inline-block;max-width:12rem;padding:6px 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--g-bg)}
.tl .span{position:absolute;top:5px;height:20px;border-radius:5px;background:var(--g-accent);color:var(--g-on-accent);font-size:11px;padding:2px 6px;overflow:hidden;white-space:nowrap;cursor:grab}
.tl .span i{position:absolute;right:0;top:0;width:6px;height:100%;cursor:ew-resize}
.span.late{background:var(--g-danger)}
.tl .links{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}
.tl .links path{fill:none;stroke:var(--g-muted);stroke-width:1.5}
.tl .links path.late{stroke:var(--g-danger);stroke-dasharray:4 3}
.chartbox{display:flex;flex-direction:column;height:100%}
.chartbox vok-chart{flex:1;min-height:0;padding:8px}
.empty{display:grid;place-items:center;min-height:calc(var(--spacing) * 40);margin:0;padding:calc(var(--spacing) * 6);color:var(--g-muted);text-align:center}
.panel>.empty{height:auto;min-height:12rem;margin:0}
.cover{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:16px;text-align:center;color:var(--g-muted);pointer-events:none}
.cover b{color:var(--g-fg);font-size:15px}
.cover button{pointer-events:auto}
.cover .glyph{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--g-head);font-size:20px}
.spin{width:28px;height:28px;border:3px solid var(--g-line);border-top-color:var(--g-accent);border-radius:50%;animation:vok-spin .8s linear infinite}
@keyframes vok-spin{to{transform:rotate(360deg)}}
@keyframes vok-in{from{opacity:0;translate:0 -4px}}
.drawer{position:absolute;top:0;bottom:0;inset-inline-end:0;z-index:5;display:flex;flex-direction:column;width:min(44rem,92%);background:var(--g-bg);border-inline-start:1px solid var(--g-line);box-shadow:var(--g-shadow);overflow:auto;animation:vok-slide .2s var(--g-ease)}
@keyframes vok-slide{from{opacity:.4;translate:24px 0}}
.drawer header{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--g-line)}
.drawer header b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.drawer header button{width:var(--g-ctl);padding:0}
.drawer vok-grid{margin:8px}
.transpose{border-collapse:collapse;font-variant-numeric:tabular-nums}
.transpose th,.transpose td{border:1px solid var(--g-line);padding:4px 8px;white-space:nowrap;max-width:16rem;overflow:hidden;text-overflow:ellipsis}
.transpose thead th{position:sticky;top:0;z-index:1;background:var(--g-head)}
.transpose tbody th{position:sticky;inset-inline-start:0;background:var(--g-head);text-align:start;font-weight:600}
.transpose td.num{text-align:end}
.hist{border-top:1px solid var(--g-line);padding:2px 0 6px}
.hist small{display:block;padding:0 8px;color:var(--g-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pager{display:inline-flex;gap:6px;align-items:center}
.pager :is(button,select){height:22px;padding:0 6px;border-radius:5px}
.sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:640px){.bar{gap:4px;padding:4px 6px}.bar .views{flex-wrap:nowrap;overflow-x:auto}.bar .chips,.bar .cmdk{display:none}}
@media (forced-colors:active){.editor{border-color:Highlight}.bar button[aria-pressed=true],button.pri{background:Highlight;color:HighlightText}:focus-visible{outline-color:Highlight}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  if (tag === "button" && !e.matches(".ev")) e.classList.add("ui-button");
  if (tag === "button" && e.matches(".more")) e.classList.add("ghost");
  if (e.matches("select,textarea,input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=hidden],[type=color])") && !e.matches(".editor,.filter")) e.classList.add("ui-control");
  for (const k of kids) if (k !== null && k !== undefined) e.append(k);
  return e;
};
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const GRID_KO = {
  grid: "표", pivot: "피벗", record: "레코드", transpose: "행/열 전환", board: "보드",
  timeline: "타임라인", calendar: "캘린더", gallery: "갤러리", chart: "차트", form: "폼",
  Search: "검색", "Search rows": "행 검색", Layout: "보기", "Group by": "그룹화",
  "Undo (Ctrl+Z)": "실행 취소 (Ctrl+Z)", Undo: "실행 취소", "Redo (Ctrl+Shift+Z)": "다시 실행 (Ctrl+Shift+Z)", Redo: "다시 실행",
  "+ Row": "+ 행 추가", "Add a row": "행 추가", Filter: "필터", "Filter row": "필터 행",
  Columns: "열", "Row height": "행 높이", History: "이력", "History of changes": "변경 이력",
  File: "파일", "Export, save or import": "내보내기, 저장 또는 가져오기", "Every command by name": "모든 명령 검색",
  Commands: "명령", "Data grid": "데이터 표", "Cell value": "셀 값", "Drop a column to group": "열을 끌어와 그룹화",
  "+ Measure": "+ 측정값", "Add a measure": "측정값 추가", Add: "추가",
  Column: "열", Rows: "행", Aggregate: "집계", "Name (optional)": "이름(선택)",
  "or an expression: sum(amount) / count()": "또는 수식: sum(amount) / count()",
};
const isKo = () => typeof document !== "undefined" && (document.documentElement?.lang || "").toLowerCase().startsWith("ko");
const tGrid = (s) => (isKo() && GRID_KO[s]) || s;
const fmtN = (n) => (Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 4 }) : "–");

// Node imports this file for its tests: there HTMLElement does not exist, and the element is never defined.
class VokGrid extends (typeof HTMLElement === "undefined" ? class {} : HTMLElement) {
  static get observedAttributes() { return ["data-total", "data-rev", "data-src", "data-spec"]; }
  connectedCallback() {
    if (!this.root) this.build();
    this.watch = new MutationObserver((list) => { if (list.some((m) => m.target !== this)) this.live(); });
    this.watch.observe(this, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["value", "data-k"] });
    this.themeWatch = new MutationObserver(() => { this.theme(); this.paint(); });
    this.themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "dir", "style", "class"] });
    for (let p = this.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      if (p.hasAttribute("data-theme")) this.themeWatch.observe(p, { attributes: true, attributeFilter: ["data-theme"] });
    }
    this.resizer = new ResizeObserver(() => this.fit());
    this.resizer.observe(this.stage);
    this.scheme = matchMedia("(prefers-color-scheme: dark)");
    this.onScheme = () => { this.theme(); this.paint(); };
    this.scheme.addEventListener("change", this.onScheme);
    this.linkFilters = this.linkFilters || new Map();
    this.link = linked(this, (from, filters) => this.linked(from, filters), () => [...(this.state?.spec.filters || []), ...(this.pickFilters || [])]);
    // The people who have the same view open: the server sets `data-with` on the page\x27s presence marker (App.Presence).
    this.presence = new MutationObserver(() => this.withShown());
    const marker = this.querySelector(":scope > i[data-sub]");
    if (marker) this.presence.observe(marker, { attributes: true, attributeFilter: ["data-with"] });
    this.withShown();
    this.start();
  }
  /** The others who have this view open, beside the count. */
  withShown() {
    // A person is named by the Security principal ("person:kim"): the name is after the kind.
    const people = (this.querySelector(":scope > i[data-sub]")?.dataset.with || "").split(", ").filter((p) => p).map((p) => p.replace(/^[a-z]+:/, "")).join(", ");
    this.withText.hidden = people === "";
    this.withText.textContent = people === "" ? "" : (isKo() ? `함께 보는 중: ${people}` : `With ${people}`);
    this.withText.title = people === "" ? "" : (isKo() ? `함께 보는 중: ${people}` : `Also viewing: ${people}`);
  }
  disconnectedCallback() {
    this.closePop();
    if (this.frame) { cancelAnimationFrame(this.frame); this.frame = 0; }
    if (this.timers) { for (const t of Object.values(this.timers)) clearTimeout(t); this.timers = {}; }
    this.model?.blocks?.clear?.(false);
    this.presence?.disconnect();
    this.watch?.disconnect();
    this.themeWatch?.disconnect();
    this.resizer?.disconnect();
    this.scheme?.removeEventListener("change", this.onScheme);
    this.link?.leave();
    this.galleryWatch?.disconnect();
  }
  attributeChangedCallback(name, was, now) {
    if (!this.root || was === now) return;
    if (name === "data-src" || name === "data-spec") this.start();
    else this.live();
  }

  // -- structure --
  build() {
    this.root = this.attachShadow({ mode: "open" });
    this.root.append(el("style", { text: STYLE }));
    this.search = el("input", { type: "search", placeholder: tGrid("Search"), "aria-label": tGrid("Search rows"), oninput: () => this.debounce("search", 250, () => this.setSpec({ search: this.search.value })) });
    this.layoutPick = el("div", { class: "views", role: "tablist", "aria-label": tGrid("Layout"), onkeydown: (e) => {
      const tabs = [...this.layoutPick.children].filter((b) => !b.hidden);
      const at = tabs.indexOf(this.root.activeElement);
      if (at < 0) return;
      let next = -1;
      if (e.key === "ArrowRight") next = (at + 1) % tabs.length;
      else if (e.key === "ArrowLeft") next = (at - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      if (next >= 0) { e.preventDefault(); tabs[next].focus(); this.setLayout(tabs[next].dataset.layout); }
    } },
      ...LAYOUTS.map((l) => el("button", { type: "button", role: "tab", tabindex: "-1", "data-layout": l, onclick: () => this.setLayout(l) },
        el("span", { class: "vi", "aria-hidden": "true", text: LAYOUT_ICONS[l] }), isKo() && GRID_KO[l] ? GRID_KO[l] : l[0].toUpperCase() + l.slice(1))));
    this.chips = el("div", { class: "chips", "aria-label": tGrid("Group by"), ondragover: (e) => e.preventDefault(), ondrop: (e) => { const n = e.dataTransfer.getData("text/x-giz-column"); if (n) this.groupBy(n); } });
    this.countText = el("span", { class: "count", role: "status" });
    this.withText = el("span", { class: "with", role: "status", hidden: true });
    this.undoBtn = el("button", { type: "button", title: tGrid("Undo (Ctrl+Z)"), "aria-label": tGrid("Undo"), onclick: () => this.undo(), text: "↶" });
    this.redoBtn = el("button", { type: "button", title: tGrid("Redo (Ctrl+Shift+Z)"), "aria-label": tGrid("Redo"), onclick: () => this.redo(), text: "↷" });
    this.addBtn = el("button", { type: "button", title: tGrid("Add a row"), onclick: () => this.addRow(), text: tGrid("+ Row") });
    this.filterBtn = el("button", { type: "button", "aria-pressed": "false", title: tGrid("Filter row"), onclick: () => { this.state.filterRow = !this.state.filterRow; this.changed(); }, text: tGrid("Filter") });
    this.root.append(el("div", { class: "bar", part: "toolbar" },
      this.layoutPick, this.search, this.filterBtn, this.chips,
      el("button", { type: "button", title: tGrid("Columns"), onclick: (e) => this.columnsMenu(e.currentTarget), text: tGrid("Columns") }),
      el("button", { type: "button", title: tGrid("Row height"), "aria-label": tGrid("Row height"), onclick: (e) => this.densityMenu(e.currentTarget), text: "↕" }),
      el("span", { class: "pair-ctl" }, this.undoBtn, this.redoBtn),
      el("button", { type: "button", title: tGrid("History of changes"), "aria-haspopup": "dialog", onclick: (e) => this.historyPop(e.currentTarget), text: tGrid("History") }),
      this.addBtn,
      el("button", { type: "button", title: tGrid("Export, save or import"), "aria-haspopup": "menu", onclick: (e) => { const b = e.currentTarget.getBoundingClientRect(), st = this.stage.getBoundingClientRect(); this.menu(this.fileItems(), b.left - st.left, b.bottom - st.top + 4, tGrid("File")); }, text: tGrid("File") }),
      el("button", { type: "button", class: "cmdk", title: tGrid("Every command by name"), "aria-haspopup": "dialog", "aria-keyshortcuts": "Control+K Meta+K", onclick: () => this.palette(), text: tGrid("Commands") }),
      el("span", { class: "grow" }), this.withText, this.countText));
    // Two layers: the cells, drawn again only when the data, the scroll or the layout change, and the marks over them (the
    // selection, the active cell, the fill handle, drag guides, the head's menu glyph), which a pointer move or a key draws alone.
    this.canvas = el("canvas", { "aria-hidden": "true" });
    this.marksLayer = el("canvas", { "aria-hidden": "true" });
    this.spacer = el("div", { class: "spacer" });
    this.mirror = el("div", { class: "sr" });
    this.scroller = el("div", { class: "scroll", tabindex: "0", role: "grid", "aria-multiselectable": "true", "aria-label": this.getAttribute("aria-label") || tGrid("Data grid") }, this.spacer, this.mirror);
    this.editor = el("textarea", { class: "editor", "aria-label": tGrid("Cell value"), spellcheck: "false", rows: "1" });
    this.panel = el("div", { class: "panel", hidden: true });
    this.cover = el("div", { class: "cover", hidden: true, role: "status" });
    this.stage = el("div", { class: "stage", part: "stage" }, this.canvas, this.marksLayer, this.scroller, this.editor, this.panel, this.cover);
    this.statusBar = el("div", { class: "status", part: "status", "aria-live": "polite" });
    this.announcer = el("div", { class: "sr", "aria-live": "assertive" });
    this.root.append(this.stage, this.statusBar, this.announcer);
    this.wire();
  }
  /** The view state: from `data-spec` (JSON: the layout, the Spec and the look), else what this person last left, else the defaults. */
  initial() {
    const rawSpec = this.dataset.spec || "";
    let given = null;
    try { given = JSON.parse(rawSpec || "null"); } catch {}
    // A transient grid (a drawer's) shows what it is given and keeps nothing; a changed server `data-spec` supersedes stale localStorage.
    const stored = this.hasAttribute("data-transient") ? null : store.get(this.storeKey());
    const kept = stored && (!rawSpec || stored._specKey === rawSpec) ? stored : null;
    const base = {
      layout: "grid", spec: { sort: [], filters: [], search: "", groups: [], measures: [], pivot: [] },
      hidden: [], order: [], widths: {}, pinned: 0, rules: {}, totals: {}, density: "normal", filterRow: false,
      board: {}, timeline: {}, calendar: {}, gallery: {}, chart: { kind: "bar", agg: "count" }, record: { at: 0 }, transpose: {}, pivotShow: {}, expanded: [],
      labels: {}, bands: {}, merge: {}, formats: {}, pinRows: [], paged: false, page: 0, pageSize: 100, pivotTrend: false, pivotSort: null,
    };
    const s = { ...base, ...(given || {}), ...(kept || {}) };
    delete s._specKey;
    s.spec = { ...base.spec, ...((given || {}).spec || {}), ...((kept || {}).spec || {}) };
    return s;
  }
  storeKey() { return "vok-grid:" + location.pathname + ":" + (this.dataset.src || this.id || "local"); }
  keep() { if (!this.hasAttribute("data-transient")) store.set(this.storeKey(), { ...this.state, _specKey: this.dataset.spec || "" }); }
  // The undo history keeps the last MOST_UNDO changes of a session.
  remember(changes) {
    changes.when = Date.now(); this.history.done.push(changes); this.history.undone = [];
    if (this.history.done.length > MOST_UNDO) this.history.done.shift();
  }
  pageSize() { return Math.max(10, Math.min(10000, this.state.pageSize || 100)); }

  // -- data --
  async start() {
    this.state = this.initial();
    // A drawer's grid may be handed its parent's source (`provided`): a pivot drills into the same rows.
    const source = this.provided || (this.dataset.src ? remote(this.dataset.src) : null);
    if (!source) return;
    // A change of rows makes every kept count and profile old (describe).
    this.seen = new Map();
    this.source = { ...source, apply: (changes) => { this.seen.clear(); return source.apply(changes); }, import: (ask, body, name) => { if (!ask.dry) this.seen.clear(); return source.import(ask, body, name); } };
    this.history = this.history || { done: [], undone: [] };
    this.sel = { ranges: [{ r0: 0, c0: 0, r1: 0, c1: 0 }], r: 0, c: 0 };
    this.flash = new Map();
    this.notes = new Map();
    this.markLayout();
    this.search.value = this.state.spec.search || "";
    this.theme();
    this.overlay(0);
    try {
      await this.describe();
    } catch (e) { this.fail(e); return; }
    // A view that only adds rows (a form) is its new-row form alone: no layouts, tools or count.
    if (this.meta.entry) { this.state.layout = "form"; this.toggleAttribute("data-entry", true); }
    this.reload();
  }
  /** The columns and the count of the asked Spec, and the profiles read for it: kept for each condition until the rows change, so a filter
   * set back costs no request. */
  async describe() {
    const spec = this.ask().spec, key = JSON.stringify([spec.filters, spec.where, spec.search, spec.computed]);
    let seen = this.seen.get(key);
    if (!seen) {
      seen = { meta: await this.source.describe(spec), profiles: new Map() };
      if (this.seen.size >= 32) this.seen.delete(this.seen.keys().next().value);
      this.seen.set(key, seen);
    }
    // A no-code field shows as its kind unless the person chose a format.
    this.meta = { ...seen.meta, columns: seen.meta.columns.map((c) => (c.kind && !c.format && kindFormat(c.kind) ? { ...c, format: kindFormat(c.kind) } : c)) };
    this.profiles = seen.profiles;
  }
  /** The Spec that is asked: the person's, with the filters that linked views give. */
  ask() {
    const spec = { ...this.state.spec, filters: [...(this.state.spec.filters || [])] };
    spec.filters.push(...this.linkedFilters());
    return { spec };
  }
  linkedFilters() { return ofFields([...this.linkFilters.values()].flat(), (this.meta?.columns || []).map((c) => c.name)); }
  columnsOf() {
    const all = this.meta.columns, order = this.state.order.filter((n) => all.some((c) => c.name === n));
    for (const c of all) if (!order.includes(c.name)) order.push(c.name);
    const labels = this.state.labels || {};
    return order.filter((n) => !this.state.hidden.includes(n)).map((n) => all.find((c) => c.name === n)).map((c) => (labels[c.name] ? { ...c, label: labels[c.name] } : c));
  }
  /** A new model of rows for the current state: the blocks of a flat grid, the tree of a grouped grid, or the pivot. */
  reload(keep) {
    if (!this.meta) return;
    this.cols = this.columnsOf();
    this.state.pinned = Math.min(this.state.pinned, this.cols.length);
    this.rowH = DENSITY[this.state.density] || 30;
    const groups = this.state.spec.groups || [];
    if (this.state.layout === "pivot") this.model = new PivotModel(this);
    else if (groups.length) this.model = new TreeModel(this, keep && this.model instanceof TreeModel ? this.model : null);
    else this.model = new FlatModel(this, keep && this.model instanceof FlatModel ? this.model : null);
    this.model.load();
    this.syncBar();
    this.showPanel();
    this.fit();
    this.loadTotals();
    this.loadProfiles();
    this.loadPinned();
  }
  /** A change in the light DOM (a live patch of the page): ask the visible rows again, keep drawing the old ones until they come. */
  live() {
    if (!this.meta) { this.start(); return; }
    if (!this.dataset.src) { this.start(); return; }
    this.debounce("live", 60, async () => {
      this.seen.clear();
      try { await this.describe(); } catch (e) { this.fail(e); return; }
      this.reload(true);
      this.panelReload?.();
    });
  }
  setSpec(patch, keepSelection) {
    this.state.spec = { ...this.state.spec, ...patch };
    this.state.page = 0;
    this.changed(keepSelection);
    this.publish();
  }
  /** A change of the state: kept for this person, told to the page (`viewchange`), and the rows asked again. */
  changed(keepSelection) {
    this.keep();
    this.dispatchEvent(new CustomEvent("viewchange", { bubbles: true, composed: true, detail: this.state }));
    // `data-state` names a page input that keeps the state, so the page saves the view with its form (Table.viewGrid).
    const into = this.dataset.state ? document.getElementById(this.dataset.state) : null;
    if (into) {
      const { expanded, ...kept } = this.state;
      into.value = JSON.stringify(kept);
      into.dispatchEvent(new Event("input", { bubbles: true }));
      into.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (!keepSelection) this.sel = { ranges: [{ r0: 0, c0: 0, r1: 0, c1: 0 }], r: 0, c: 0 };
    this.debounce("describe", 0, async () => {
      // Stale describe responses must not reload over a newer layout or spec switch.
      const gen = (this.describeGen = (this.describeGen || 0) + 1);
      try { await this.describe(); } catch (e) { if (this.describeGen === gen) this.fail(e); return; }
      if (this.describeGen !== gen) return;
      this.reload();
    });
  }
  setLayout(layout) {
    // An error of the view left behind is not an error of the view now chosen.
    this.error = null;
    // Document transitions belong to the page kernel; a nested view changes only its own state.
    this.state.layout = layout;
    this.changed();
  }
  markLayout() {
    for (const b of this.layoutPick.children) {
      const selected = b.dataset.layout === this.state.layout;
      b.setAttribute("aria-selected", String(selected));
      b.setAttribute("tabindex", selected ? "0" : "-1");
    }
  }
  fail(e) {
    this.error = e?.message || String(e);
    this.overlay(this.model?.count?.() ?? 0);
    this.status();
    this.announce(this.error);
  }
  debounce(name, ms, f) {
    this.timers = this.timers || {};
    clearTimeout(this.timers[name]);
    this.timers[name] = setTimeout(f, ms);
  }
  /** Says TEXT to a screen reader; SHOWN also shows it for a moment (a result the person waits for: a save, an import). */
  announce(text, shown = false) {
    this.announcer.textContent = ""; requestAnimationFrame(() => { this.announcer.textContent = text; });
    if (!shown) return;
    this.toast?.remove();
    this.toast = el("div", { class: "toast", "aria-hidden": "true", text });
    this.root.append(this.toast);
    const t = this.toast;
    setTimeout(() => t.remove(), 3500);
  }

  // -- linked views: each view tells the others its filters; each asks with the filters of the others --
  publish() { this.link?.tell(); }
  linked(from, filters) {
    if (!filters.length && !this.linkFilters.has(from)) return;
    if (filters.length) this.linkFilters.set(from, filters); else this.linkFilters.delete(from);
    this.debounce("describe", 30, async () => {
      try { await this.describe(); } catch (err) { this.fail(err); return; }
      this.reload();
    });
  }

  // -- the look: the page's tokens, read once and again when the color scheme changes --
  theme() {
    const s = getComputedStyle(this), v = (n) => s.getPropertyValue(n).trim();
    const forced = matchMedia("(forced-colors: active)").matches;
    this.colors = forced
      ? { bg: "Canvas", fg: "CanvasText", line: "GrayText", head: "Canvas", muted: "GrayText", accent: "Highlight", onAccent: "HighlightText", zebra: "Canvas", danger: "CanvasText", warning: "Highlight", select: "Highlight" }
      : {
        // The style sheet's tokens (:host), so the canvas and the controls are one look in either color scheme.
        bg: v("--g-bg"), fg: v("--g-fg"), line: v("--g-line"), head: v("--g-head"),
        muted: v("--g-muted"), accent: v("--g-accent"), onAccent: v("--g-on-accent"),
        zebra: v("--g-zebra"), danger: v("--g-danger"), warning: v("--color-warning") || "#a14706", select: v("--g-accent"),
      };
    this.font = `${v("--text-sm")} ${v("--font-sans")}`;
    this.mono = `${v("--text-sm")} ${v("--font-mono")}`;
    this.widthCache = new Map();
    this.rtl = s.direction === "rtl";
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
}

/** The rows of a grid without groups: windows of BLOCK rows, asked as the screen reaches them. */
class FlatModel {
  constructor(g, prev) {
    this.g = g;
    this.total = g.meta.total;
    const load = (from, count, signal) => {
      const spec = { ...g.ask().spec, fields: g.cols.map((c) => c.name) };
      return g.source.rows({ spec, from, count, ...this.start(from, spec) }, signal).then((r) => { g.readNotes(r); return r; });
    };
    if (prev) { this.blocks = prev.blocks; this.blocks.load = load; this.index = prev.index; this.blocks.clear(true); }
    else this.blocks = new Blocks(load);
    // In pages, line I is row BASE + I of the view.
    const size = g.pageSize(), pages = Math.max(1, Math.ceil(this.total / size));
    if (g.state.paged) g.state.page = Math.max(0, Math.min(pages - 1, g.state.page || 0));
    this.base = g.state.paged ? g.state.page * size : 0;
    this.pages = pages;
  }
  /** The order of the view as its rows carry it: the sort fields, then the keys (app/view.vok `orderList`); none without a key. */
  order(spec) {
    const keys = this.g.meta.columns.filter((c) => c.key).map((c) => c.name);
    if (!keys.length) return null;
    const names = [...new Set((spec.sort || []).map((s) => s.field))];
    return [...names, ...keys.filter((k) => !names.includes(k))];
  }
  /** Where the window at FROM starts: just after the last row of the block before it, else SKIP rows past the nearest mark before it, else
   * at FROM. A keyed view then never reads the rows before a window, however far down it is. */
  start(from, spec) {
    const order = from > 0 && this.order(spec);
    if (!order) return {};
    const prev = this.blocks.map.get(from / BLOCK - 1);
    if (prev && !prev.stale && prev.rows.length === BLOCK) {
      const at = order.map((n) => prev.names.indexOf(n));
      if (at.every((k) => k >= 0)) return { after: at.map((k) => wire(prev.rows[BLOCK - 1][k])) };
    }
    const m = this.marks;
    if (m?.rows) {
      const j = Math.min(m.rows.length - 1, Math.floor((from - 1) / m.step));
      if (j >= 0) return { after: m.rows[j].map(wire), skip: from - j * m.step - 1 };
    }
    // A jump far down asks the marks once: every STEP-th row's order values, at most 2048 of them.
    if (!m && from > 16 * BLOCK) {
      const step = Math.max(8 * BLOCK, Math.ceil(this.total / 2048));
      this.marks = { step };
      this.g.source.marks({ spec: { ...spec, fields: order }, count: step }).then((r) => { this.marks.rows = r.rows; }, () => {});
    }
    return {};
  }
  load() {}
  columns() { return this.g.cols; }
  count() { return this.g.state.paged ? Math.max(0, Math.min(this.g.pageSize(), this.total - this.base)) : this.total; }
  wake = (r, e) => {
    if (e) this.g.fail(e);
    if (r) {
      this.index = new Map(r.names.map((n, i) => [n, i]));
      this.keys = r.head.keys || [];
      this.diff();
    }
    this.g.paint();
  };
  /** The cells that a live change made different, which flash once. */
  diff() {
    const now = performance.now();
    for (const [k, b] of this.blocks.map) {
      if (!b.was) continue;
      for (let i = 0; i < Math.min(b.rows.length, b.was.length); i++) {
        for (let c = 0; c < b.rows[i].length; c++) if (b.rows[i][c] !== b.was[i][c] && !this.g.calm) this.g.flash.set(k * BLOCK + i - this.base + ":" + b.names[c], now);
      }
      b.was = null;
    }
    bounded(this.g.flash);
  }
  row(i) { return this.blocks.get(this.base + i, this.wake); }
  cell(i, c) {
    const row = this.row(i);
    if (!row || !this.index) return { kind: "loading" };
    return { kind: "row", v: row[this.index.get(this.columns()[c].name)] ?? null };
  }
  value(i, name) { const row = this.row(i); return row && this.index ? row[this.index.get(name)] ?? null : undefined; }
  rowKey(i) {
    const row = this.row(i);
    if (!row || !this.index || !this.keys?.length) return null;
    return this.keys.map((k) => wire(row[this.index.get(k)]));
  }
  async rangeRows(from, count) {
    await this.blocks.range(this.base + from, count);
    return Array.from({ length: count }, (_, k) => k + from);
  }
  editable(i) { return !!this.rowKey(i); }
}

/** The rows of a grouped grid: a tree of groups (each asked as one `aggregate` level when it opens) whose last level holds windows of rows. */
class TreeModel {
  constructor(g, prev) {
    this.g = g;
    this.groups = g.state.spec.groups;
    this.root = { path: [], depth: -1, open: true, children: null };
    this.open = new Set(g.state.expanded || []);
    this.prev = prev;
  }
  load() { this.expand(this.root); }
  columns() { return this.g.cols; }
  expand(node) {
    if (node.children || node.busy) return;
    node.busy = true;
    const g = this.g, by = [this.groups[node.depth + 1]];
    g.source.aggregate({ ...g.ask(), by, path: node.path, count: 10000 }).then((r) => {
      node.children = r.rows.map((row) => {
        const path = [...node.path, wire(row[0])];
        const child = { path, depth: node.depth + 1, key: row[0], count: row[1], measures: row.slice(2), open: this.open.has(JSON.stringify(path)), children: null };
        return child;
      });
      node.busy = false;
      for (const c of node.children) if (c.open && c.depth < this.groups.length - 1) this.expand(c);
      this.lay();
      g.fit();
    }, (e) => { node.busy = false; g.fail(e); });
  }
  toggle(node) {
    node.open = !node.open;
    const id = JSON.stringify(node.path);
    if (node.open) this.open.add(id); else this.open.delete(id);
    this.g.state.expanded = [...this.open];
    this.g.keep();
    if (node.open && node.depth < this.groups.length - 1) this.expand(node);
    this.lay();
    this.g.fit();
  }
  /** The visible lines as segments: a group's own line, or the rows of an open last-level group. */
  lay() {
    const segs = [];
    const walk = (node) => {
      if (!node.children) { if (node.busy) segs.push({ kind: "loading", n: 1 }); return; }
      for (const c of node.children) {
        segs.push({ kind: "group", node: c, n: 1 });
        if (!c.open) continue;
        if (c.depth < this.groups.length - 1) walk(c);
        else segs.push({ kind: "rows", node: c, n: c.count });
      }
    };
    walk(this.root);
    let at = 0;
    for (const s of segs) { s.at = at; at += s.n; }
    this.segs = segs;
    this.total = at;
  }
  count() { if (!this.segs) this.lay(); return this.total; }
  seg(i) {
    const s = this.segs;
    let lo = 0, hi = s.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (s[mid].at <= i) lo = mid; else hi = mid - 1; }
    return s[lo];
  }
  leaves(node) {
    if (!node.blocks) {
      const g = this.g;
      const filters = node.path.map((v, k) => (v === null ? { field: this.groups[k], op: "null" } : { field: this.groups[k], op: "eq", values: [v] }));
      node.blocks = new Blocks((from, count, signal) => {
        const spec = g.ask().spec;
        // A group's rows bring their notes, as the flat list's do.
        return g.source.rows({ spec: { ...spec, filters: [...spec.filters, ...filters], fields: g.cols.map((c) => c.name) }, from, count }, signal)
          .then((r) => { g.readNotes(r); return r; });
      });
    }
    return node.blocks;
  }
  wake = (r, e) => {
    if (e) this.g.fail(e);
    if (r) { this.index = new Map(r.names.map((n, i) => [n, i])); this.keys = r.head.keys || []; }
    this.g.paint();
  };
  line(i) {
    if (!this.segs || i >= this.total) return null;
    const s = this.seg(i);
    if (s.kind === "rows") return { kind: "row", node: s.node, row: this.leaves(s.node).get(i - s.at, this.wake), off: i - s.at };
    return s;
  }
  cell(i, c) {
    const l = this.line(i), col = this.columns()[c];
    if (!l || l.kind === "loading") return { kind: "loading" };
    if (l.kind === "group") {
      const n = l.node, ms = this.g.state.spec.measures || [];
      if (c === 0) return { kind: "group", depth: n.depth, open: n.open, v: n.key, count: n.count, field: this.groups[n.depth] };
      const k = ms.findIndex((m) => m.field === col.name);
      return { kind: "group", depth: n.depth, v: k >= 0 ? n.measures[k] : null, agg: k >= 0 ? ms[k].agg : null };
    }
    if (!l.row || !this.index) return { kind: "loading" };
    return { kind: "row", depth: this.groups.length, v: l.row[this.index.get(col.name)] ?? null };
  }
  value(i, name) { const l = this.line(i); return l?.kind === "row" && l.row && this.index ? l.row[this.index.get(name)] ?? null : undefined; }
  rowKey(i) {
    const l = this.line(i);
    if (l?.kind !== "row" || !l.row || !this.index || !this.keys?.length) return null;
    return this.keys.map((k) => wire(l.row[this.index.get(k)]));
  }
  async rangeRows(from, count) {
    for (let i = from; i < from + count; i++) {
      const l = this.line(i);
      if (l?.kind === "row" && !l.row) await this.leaves(l.node).range(l.off, 1);
    }
    return Array.from({ length: count }, (_, k) => k + from);
  }
  editable(i) { return !!this.rowKey(i); }
}

/** The ways a pivot measure can show its values, besides as they are. */
export const SHOW_AS = {
  row: "% of row", col: "% of column", total: "% of total", running: "Running total", rank: "Rank",
  diff: "Difference from previous column", change: "% change from previous column", moving: "Moving average (3 rows)",
};
/** The shows of SHOW_AS that are shares, drawn as percents. */
const PERCENT_AS = ["row", "col", "total", "change"];
/** The pivot ROWS (`[key, values]`) of N group levels in the order of a measure: at each level the groups by VALUE(prefix) (DESC first
 * when DESC; a group with no value last), and with TOP only the first TOP rows of each group of the level above. */
export function rankedRows(rows, n, value, desc, top) {
  const order = (a, b) => {
    for (let j = 0; j < n; j++) {
      if (String(a[1][j]) === String(b[1][j])) continue;
      const va = value(a[1].slice(0, j + 1)), vb = value(b[1].slice(0, j + 1));
      if (va === null && vb !== null) return 1;
      if (vb === null && va !== null) return -1;
      const d = compare(va, vb);
      return d ? (desc ? -d : d) : compare(a[1][j], b[1][j]);
    }
    return 0;
  };
  const out = [...rows].sort(order);
  if (!(top > 0)) return out;
  const seen = new Map();
  return out.filter(([, rv]) => { const p = JSON.stringify(rv.slice(0, n - 1)), c = (seen.get(p) || 0) + 1; seen.set(p, c); return c <= top; });
}
/** The lines of a pivot of ROWS (`[key, values]` sorted by their values) with N group levels: each row, after each group of a level above
 * the last its subtotal (`{ kind: "sub", depth, prefix }`), and at the end the grand total. */
export function pivotLines(rows, n, totals) {
  const out = [];
  let prev = null;
  const close = (upTo) => {
    for (let k = n - 1; k >= upTo; k--) out.push({ kind: "sub", depth: k, prefix: prev.slice(0, k) });
  };
  for (const [rk, rv] of rows) {
    if (prev && n > 1) {
      let same = 0;
      while (same < n - 1 && String(prev[same]) === String(rv[same])) same++;
      if (same < n - 1) close(same + 1);
    }
    out.push({ kind: "row", rk, rv });
    prev = rv;
  }
  if (prev && n > 1) close(1);
  if (totals && out.length) out.push({ kind: "grand", prefix: [] });
  return out;
}
/** The value V of a measure shown AS (SHOW_AS), given its row total, its column total, the grand total, the sum of the column's rows
 * above it (a running total), how many of the column's values are greater (a rank), its value in the previous column and the average of
 * it and the two rows above it. */
export function shownAs(as, v, { row, col, total, above, greater, prev, moving }) {
  if (v === null || v === undefined || !as) return v ?? null;
  const x = Number(v), part = (d) => (Number(d) ? x / Number(d) : null);
  if (as === "row") return part(row);
  if (as === "col") return part(col);
  if (as === "total") return part(total);
  if (as === "running") return above + x;
  if (as === "rank") return 1 + greater;
  if (as === "diff") return prev === null || prev === undefined ? null : x - Number(prev);
  if (as === "change") return Number(prev) ? (x - Number(prev)) / Math.abs(Number(prev)) : null;
  if (as === "moving") return moving ?? null;
  return v;
}

/** A pivot: one `aggregate` by the row groups and the pivot columns, laid out wide here. Each pivot key and measure is a column; each
 * measure also has a row total, each group above the last a subtotal line, and the view a grand total line, each asked of the database
 * (an average of a group is never an average of averages). A measure may show its values as a share, a running total or a rank. */
class PivotModel {
  constructor(g) {
    this.g = g;
    this.groups = g.state.spec.groups || [];
    this.pivot = g.state.spec.pivot || [];
    this.measures = (g.state.spec.measures || []).length ? g.state.spec.measures : [{ field: "*", agg: "count" }];
    this.cols = this.groups.map((n) => g.meta.columns.find((c) => c.name === n)).filter(Boolean);
    this.show = g.state.pivotShow || {};
  }
  load() {
    const g = this.g, G = this.groups.length, P = this.pivot.length;
    if (!G && !P) { this.ready = true; return; }
    const spec = { ...g.ask().spec, measures: this.measures, sort: [] };
    const ask = (by) => g.source.aggregate({ spec, by }).then((r) => r.rows.map((row) => [...row.slice(0, by.length), ...row.slice(by.length + 1)]));
    // Each level k of the groups (0 is the grand total) by the pivot columns, and without them for its total column.
    const levels = [];
    for (let k = 0; k <= G; k++) levels.push(ask([...this.groups.slice(0, k), ...this.pivot]), P ? ask(this.groups.slice(0, k)) : null);
    Promise.all(levels).then((got) => {
      const at = (k, wide) => got[2 * k + (wide ? 0 : 1)];
      const lay = pivotLayout(at(G, true), G, P, this.measures.length);
      this.lay = lay;
      this.level = [];
      for (let k = 0; k <= G; k++) {
        const cells = new Map(), totals = new Map();
        for (const r of at(k, true)) cells.set(JSON.stringify(r.slice(0, k)) + "\u0000" + JSON.stringify(r.slice(k, k + P)), r.slice(k + P));
        for (const r of at(k, false) || []) totals.set(JSON.stringify(r.slice(0, k)), r.slice(k));
        this.level.push({ cells, totals });
      }
      const keyCols = this.groups.map((n) => g.meta.columns.find((c) => c.name === n));
      const label = measureLabel;
      const typeOf = (m, k) => {
        const as = this.show[k];
        if (as === "rank") return "int";
        if (as && as !== "running") return "float";
        if (m.expr) return "float";
        return m.agg === "count" || m.agg === "distinct" ? "int" : m.agg === "min" || m.agg === "max" ? g.meta.columns.find((c) => c.name === m.field)?.type || "text" : "float";
      };
      const format = (k) => (PERCENT_AS.includes(this.show[k]) ? { percent: true } : undefined);
      this.cols = [...keyCols];
      const heads = P ? [...lay.cols, ["total", null]] : lay.cols;
      for (const [ck, cv] of heads) {
        this.measures.forEach((m, k) => {
          const head = cv === null ? "Total" : cv.map((v) => (v === null ? "(empty)" : display(v, "text"))).join(" · ");
          const as = this.show[k] ? ` (${SHOW_AS[this.show[k]]})` : "";
          this.cols.push({ name: `p:${ck}:${k}`, label: (head ? head + " — " : "") + label(m) + as, type: typeOf(m, k), format: format(k), ck, cv, k, total: cv === null, editable: false });
        });
      }
      // A trend column per measure: the line of its values across the pivot columns.
      if (P && g.state.pivotTrend) this.measures.forEach((m, k) => this.cols.push({ name: `trend:${k}`, label: `Trend — ${label(m)}`, type: "text", format: { spark: true }, trend: k, editable: false }));
      const by = g.state.pivotSort;
      const rows = by && by.k < this.measures.length ? rankedRows(lay.rows, G, (prefix) => this.raw(prefix, null, by.k, true), by.desc, by.top) : lay.rows;
      this.groupCount = rows.length;
      this.lines = pivotLines(rows, G, G > 0);
      this.ready = true;
      g.syncBar();
      g.fit();
    }, (e) => g.fail(e));
  }
  columns() { return this.cols; }
  count() { return this.lines ? this.lines.length : 0; }
  /** The raw measure K at group prefix PREFIX (all G values for a row) under pivot key CK, or its total column when TOTAL. */
  raw(prefix, ck, k, total) {
    const lv = this.level[prefix.length], pk = JSON.stringify(prefix);
    const r = total ? (this.pivot.length ? lv.totals.get(pk) : lv.cells.get(pk + "\u0000[]")) : lv.cells.get(pk + "\u0000" + ck);
    return r ? r[k] ?? null : null;
  }
  cell(i, c) {
    if (!this.lines) return { kind: "loading" };
    const line = this.lines[i], col = this.cols[c], G = this.groups.length;
    const prefix = line.kind === "row" ? line.rv : line.prefix;
    if (c < G) {
      if (line.kind === "row") return { kind: "row", v: line.rv[c] };
      if (line.kind === "grand") return { kind: "total", v: c === 0 ? "Total" : null };
      return { kind: "total", v: c === line.depth - 1 ? `${prefix[c] === null ? "(empty)" : display(prefix[c], "text")} total` : null };
    }
    const kind = line.kind === "row" ? "row" : "total";
    if (col.trend !== undefined) return { kind, v: this.lay.cols.map(([ck]) => this.raw(prefix, ck, col.trend, false)) };
    const v = this.raw(prefix, col.ck, col.k, col.total), as = this.show[col.k];
    if (!as) return { kind, v };
    if ((as === "running" || as === "rank" || as === "moving") && line.kind !== "row") return { kind, v: as === "running" ? v : null };
    const ctx = { row: this.raw(prefix, col.ck, col.k, true), col: this.raw([], col.ck, col.k, col.total), total: this.raw([], col.ck, col.k, true) };
    if (as === "diff" || as === "change") {
      const at = col.total ? -1 : this.lay.cols.findIndex(([ck]) => ck === col.ck);
      ctx.prev = at > 0 ? this.raw(prefix, this.lay.cols[at - 1][0], col.k, false) : null;
    }
    if (as === "running" || as === "rank" || as === "moving") {
      const s = this.series(col);
      ctx.above = s.sums[i];
      ctx.moving = s.moving[i];
      // The values in descending order: those greater than V come before its first place.
      let lo = 0, hi = s.desc.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (s.desc[mid] > Number(v)) lo = mid + 1; else hi = mid; }
      ctx.greater = lo;
    }
    return { kind, v: shownAs(as, v, ctx) };
  }
  /** For a running total, a rank and a moving average of COL: the sum of the rows above each line, the rows' values in descending order,
   * and the average of each row's value and the two values above it, once. */
  series(col) {
    this.cache = this.cache || new Map();
    if (!this.cache.has(col.name)) {
      const sums = [], vals = [], moving = [];
      let sum = 0;
      for (const l of this.lines) {
        sums.push(sum);
        moving.push(null);
        if (l.kind !== "row") continue;
        const v = this.raw(l.rv, col.ck, col.k, col.total);
        if (v !== null) {
          sum += Number(v) || 0;
          vals.push(Number(v));
          const last = vals.slice(-3);
          moving[moving.length - 1] = last.reduce((a, b) => a + b, 0) / last.length;
        }
      }
      this.cache.set(col.name, { sums, moving, desc: [...vals].sort((a, b) => b - a) });
    }
    return this.cache.get(col.name);
  }
  value(i, name) { const c = this.cols.findIndex((x) => x.name === name); return c < 0 ? undefined : this.cell(i, c).v; }
  rowKey() { return null; }
  async rangeRows(from, count) { return Array.from({ length: count }, (_, k) => k + from); }
  editable() { return false; }
}

// ---- painting: the canvas draws what the scroll box's position shows; nothing outside the screen is drawn or asked ----

const HEAD = 36, FILTER = 30, FOOT = 28, PAD = 8, BAND = 22;
// The mixins assign onto the element's prototype: a method named as an HTMLElement accessor (title, hidden, dir) calls its setter, and the module fails to load.
Object.assign(VokGrid.prototype, {
  widthOf(col) {
    const w = this.state.widths[col.name];
    if (w) return w;
    // The header must show its own label and sort mark; a boolean's 80 px cut "Completed".
    const need = Math.max(64, String(col.label || col.name).length * 7 + 36);
    if (NUMERIC.has(col.type)) return Math.max(120, need);
    if (col.type === "boolean") return Math.max(120, need);
    if (TEMPORAL.has(col.type)) return Math.max(col.type === "date" ? 116 : 170, need);
    return Math.max(180, need);
  },
  geometry() {
    const cols = this.model.columns(), P = Math.min(this.state.pinned, cols.length);
    const xs = [0];
    for (const c of cols) xs.push(xs[xs.length - 1] + this.widthOf(c));
    const n = this.model.count();
    const gutter = this.state.layout === "pivot" ? 0 : Math.max(44, String(n).length * 8 + 18);
    // Above the body: the header bands (when a visible column has one), the labels, the filter row, then the pinned rows.
    const band = this.state.layout === "grid" && cols.some((c) => this.state.bands?.[c.name]) ? BAND : 0;
    const pinTop = band + HEAD + (this.state.filterRow && this.state.layout !== "pivot" ? FILTER : 0);
    const pins = this.state.layout === "grid" ? this.pinnedRows?.length || 0 : 0;
    const headH = pinTop + pins * this.rowH;
    const footH = Object.keys(this.state.totals).length && this.state.layout !== "pivot" ? FOOT : 0;
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    const bodyH = Math.max(0, this.scroller.clientHeight - headH - footH);
    const full = n * this.rowH;
    const scaled = full > MAX_SCROLL;
    const sy = this.scroller.scrollTop;
    const top = !scaled ? sy / this.rowH : (sy / Math.max(1, MAX_SCROLL - bodyH)) * Math.max(0, n - bodyH / this.rowH);
    return { cols, P, xs, n, gutter, band, pinTop, pins, headH, footH, W, H, bodyH, full, scaled, top, pinnedW: xs[P], sl: this.scroller.scrollLeft };
  },
  /** The size of the stage and of the scroll box's content, then a paint. */
  fit() {
    if (!this.model) return;
    const panel = !["grid", "pivot"].includes(this.state.layout);
    if (!panel) {
      const n = this.model.count(), g0 = this.geometry();
      const want = g0.headH + g0.footH + Math.min(Math.max(n, 4), 18) * this.rowH + 18;
      this.stage.style.setProperty("--h", Math.max(180, Math.min(640, want)) + "px");
    } else this.stage.style.setProperty("--h", "560px");
    const dpr = devicePixelRatio || 1, W = this.stage.clientWidth, H = this.stage.clientHeight;
    for (const c of [this.canvas, this.marksLayer]) {
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
        c.style.width = W + "px"; c.style.height = H + "px";
      }
    }
    if (!panel) {
      const g = this.geometry();
      this.spacer.style.width = g.gutter + g.xs[g.xs.length - 1] + "px";
      this.spacer.style.height = g.headH + g.footH + Math.min(g.full, MAX_SCROLL) + "px";
    }
    this.placeFilters();
    this.paint();
  },
  /** A draw at the next frame: of both layers, or of the marks alone when only the selection, the hover or a drag changed. */
  paint(layer) {
    this.dirty = (this.dirty || 0) | (layer === "marks" ? 1 : 3);
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      const d = this.dirty; this.frame = 0; this.dirty = 0;
      if (d & 2) this.draw();
      this.drawMarks();
    });
  },
  /** A layer's context, cleared, with the device scale and the mirror of a right-to-left page. */
  layer(canvas) {
    const ctx = canvas.getContext("2d"), dpr = devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(this.rtl ? -dpr : dpr, 0, 0, dpr, this.rtl ? canvas.width : 0, 0);
    ctx.textBaseline = "middle"; ctx.direction = "ltr";
    return ctx;
  },
  /** Where things are on the screen in geometry G: the x of a column, the y of a row, the visible rows. */
  place(g) {
    const rh = this.rowH, scrollLeftX = g.gutter + g.pinnedW;
    const first = Math.max(0, Math.floor(g.top)), last = Math.min(g.n - 1, Math.floor(g.top + g.bodyH / rh) + 1);
    return {
      first, last, scrollLeftX,
      yOf: (i) => g.headH + (i - g.top) * rh,
      xOf: (c) => g.gutter + (c < g.P ? g.xs[c] : g.xs[c] - g.sl),
    };
  },
  text(ctx, s, x, y, max, align) {
    if (max <= 4) return;
    let t = s;
    const key = ctx.font + "\u0000" + t;
    let w = this.widthCache.get(key);
    if (w === undefined) { w = ctx.measureText(t).width; if (this.widthCache.size > 20000) this.widthCache.clear(); this.widthCache.set(key, w); }
    if (w > max) {
      let lo = 0, hi = t.length;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ctx.measureText(t.slice(0, mid) + "…").width <= max) lo = mid; else hi = mid - 1; }
      t = t.slice(0, lo) + "…";
      w = ctx.measureText(t).width;
    }
    const at = align === "right" ? x + max - w : align === "center" ? x + (max - w) / 2 : x;
    // Right to left, the canvas is mirrored: each text is drawn mirrored back in its place, so it reads the right way round.
    if (this.rtl) { ctx.save(); ctx.scale(-1, 1); ctx.fillText(t, -(at + w), y); ctx.restore(); } else ctx.fillText(t, at, y);
  },
  /** The choices of V as rounded pills, each in its choice's hue (choiceHue), as many as fit in W; then "+n" for the rest. */
  pills(ctx, col, v, x, y, w, h) {
    const items = col.kind === "multi_select" ? listOf(v) : [String(v)], ph = Math.min(20, h - 6), py = y + (h - ph) / 2, end = x + w - PAD;
    let at = x + PAD;
    ctx.font = this.font;
    for (let k = 0; k < items.length; k++) {
      const t = items[k], pw = Math.min(ctx.measureText(t).width + 16, end - at);
      if (pw < 28) { ctx.fillStyle = this.colors.muted; this.text(ctx, `+${items.length - k}`, at, y + h / 2 + 0.5, end - at); break; }
      ctx.fillStyle = `hsl(${choiceHue(col, t)} 75% 55% / .22)`; ctx.beginPath(); ctx.roundRect(at, py, pw, ph, ph / 2); ctx.fill();
      ctx.fillStyle = this.colors.fg; this.text(ctx, t, at + 8, y + h / 2 + 0.5, pw - 16);
      at += pw + 4;
    }
  },
  /** The rating V out of STARS as stars: the given ones gold, the rest faint. */
  stars(ctx, v, stars, x, y, w, h) {
    const n = Math.max(0, Math.min(stars, Math.round(v)));
    ctx.font = this.font;
    for (let k = 0; k < stars && PAD + (k + 1) * 15 <= w; k++) { ctx.fillStyle = k < n ? (this.colors.warning || "#a14706") : this.colors.line; this.text(ctx, "★", x + PAD + k * 15, y + h / 2 + 0.5, 16); }
  },
  /** A sparkline of the numbers of V (sparkNumbers) in the cell at X, Y of W by H, its last point marked. */
  spark(ctx, v, x, y, w, h) {
    const nums = sparkNumbers(v);
    if (nums.length < 2) { if (nums.length) this.text(ctx, display(nums[0], "float"), x + PAD, y + h / 2, w - 2 * PAD, "right"); return; }
    const lo = Math.min(...nums), hi = Math.max(...nums), dx = (w - 2 * PAD) / (nums.length - 1), span = Math.max(4, h - 10);
    const py = (n) => (hi > lo ? y + h - 5 - ((n - lo) / (hi - lo)) * span : y + h / 2);
    ctx.strokeStyle = this.colors.accent; ctx.lineWidth = 1.5; ctx.beginPath();
    nums.forEach((n, k) => { if (k) ctx.lineTo(x + PAD + k * dx, py(n)); else ctx.moveTo(x + PAD, py(n)); });
    ctx.stroke();
    ctx.fillStyle = this.colors.accent; ctx.beginPath(); ctx.arc(x + PAD + (nums.length - 1) * dx, py(nums[nums.length - 1]), 2.5, 0, 2 * Math.PI); ctx.fill();
  },
  /** What covers the body when it shows no rows: loading, an error with a retry, or no rows (with a way to clear the filters). */
  overlay(n) {
    const panel = this.state && !["grid", "pivot"].includes(this.state.layout);
    const loading = !this.meta || (this.model instanceof PivotModel && !this.model.ready);
    const kind = panel ? "" : this.error && !n ? "error" : loading ? "loading" : !n ? "empty" : "";
    const sp = this.state?.spec || {};
    const filtered = !!((sp.filters || []).length || (sp.search || "").trim() || (sp.where || "").trim() || this.linkedFilters().length);
    const sig = kind + (kind === "error" ? this.error : "") + filtered;
    if (sig === this.overlaySig) return;
    this.overlaySig = sig;
    this.cover.hidden = !kind;
    if (!kind) { this.cover.replaceChildren(); return; }
    this.cover.style.top = (this.model ? this.geometry().headH : 0) + "px";
    const button = (text, onclick) => el("button", { type: "button", text, onclick });
    const clear = () => { this.state.spec = { ...this.state.spec, filters: [], search: "", where: "" }; this.search.value = ""; this.changed(); this.publish(); };
    this.cover.replaceChildren(
      kind === "loading" ? el("div", { class: "spin", "aria-hidden": "true" }) : el("div", { class: "glyph", "aria-hidden": "true", text: kind === "error" ? "!" : "∅" }),
      el("b", { text: kind === "loading" ? "Loading…" : kind === "error" ? "The view could not load" : filtered ? "No rows match" : "No rows yet" }),
      kind === "loading" ? "" : el("span", { text: kind === "error" ? this.error : filtered ? "Change or clear the filters to see rows." : this.canEdit() ? "Add the first row." : "This view is empty." }),
      kind === "error" ? button("Retry", () => { this.error = null; this.start(); }) : kind === "empty" && filtered ? button("Clear filters", clear) : kind === "empty" && this.canEdit() ? button("+ Row", () => this.addRow()) : "");
  },
  stats(col) {
    const p = this.profiles.get(col.name);
    if (!p) return null;
    if (p.lo !== undefined) return { min: p.lo, max: p.hi };
    const a = numberOf(p.min, col.type), b = numberOf(p.max, col.type);
    return Number.isFinite(a) && Number.isFinite(b) ? { min: a, max: b } : null;
  },
  draw() {
    // The canvas inherits the page direction; the grid lays text out left to right and mirrors the whole canvas instead (layer).
    const ctx = this.layer(this.canvas), C = this.colors;
    if (!this.model || !["grid", "pivot"].includes(this.state.layout)) { this.overlay(1); return; }
    const g = this.geometry(), { cols, P, n, gutter, headH, footH, W, bodyH, top } = g;
    const rh = this.rowH, now = performance.now();
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, g.H);
    const { first, last, yOf, xOf, scrollLeftX } = this.place(g);
    const visibleCols = (from, to, left, right) => {
      const out = [];
      for (let c = from; c < to; c++) { const x = xOf(c); if (x + this.widthOf(cols[c]) >= left && x <= right) out.push(c); }
      return out;
    };
    let flashing = false;
    const cellAt = (i, c) => this.overridden(i, cols[c]) ?? this.model.cell(i, c);
    // Lines FROM..TO at YAT(i), with cells from CELLOF; LIVE lines (the body's) flash on a change and merge repeated values.
    const rowsAt = (list, from, to, yAt, cellOf, live) => {
      for (let i = from; i <= to; i++) {
        const y = yAt(i);
        for (const c of list) {
          const col = cols[c], x = xOf(c), w = this.widthOf(col);
          const cell = cellOf(i, c);
          const fmt = col.format || this.state.formats?.[col.name];
          // A merged column draws a run of equal values as one cell: its text once, at the run's first line on the screen, no lines inside.
          const merge = live && this.state.merge?.[col.name] && cell.kind === "row";
          const same = (j) => { const o = cellOf(j, c); return o.kind === "row" && String(o.v) === String(cell.v); };
          const joinUp = merge && i > 0 && same(i - 1), joinDown = merge && i < n - 1 && same(i + 1);
          if (i % 2 === 1 && !merge) { ctx.fillStyle = C.zebra; ctx.fillRect(x, y, w, rh); }
          if (cell.kind === "group" || cell.kind === "total") { ctx.fillStyle = C.head; ctx.fillRect(x, y, w, rh); }
          if (cell.kind === "loading") {
            ctx.fillStyle = C.line;
            const frac = 0.35 + (((i * 7 + c * 13) % 10) / 20);
            ctx.fillRect(x + PAD, y + rh / 2 - 4, (w - 2 * PAD) * frac, 8);
          } else {
            const look = cell.kind === "row" ? lookOf(this.state.rules[col.name], cell.v, col.type, this.stats(col)) : {};
            if (look.fill) { ctx.fillStyle = look.fill; ctx.fillRect(x, y, w, rh); }
            if (look.bar !== undefined) {
              ctx.globalAlpha = 0.28; ctx.fillStyle = look.barColor || C.accent;
              ctx.fillRect(x + 2, y + 4, (w - 4) * look.bar, rh - 8); ctx.globalAlpha = 1;
            }
            const f = live ? this.flash.get(i + ":" + col.name) : undefined;
            if (f !== undefined) {
              const t = (now - f) / 900;
              if (t < 1) { ctx.globalAlpha = 0.3 * (1 - t); ctx.fillStyle = C.accent; ctx.fillRect(x, y, w, rh); ctx.globalAlpha = 1; flashing = true; }
              else this.flash.delete(i + ":" + col.name);
            }
            // A cell with a note shows a corner, as a sheet does.
            if (live && this.notes.size && cell.kind === "row" && this.noteAt(i, col.name)) {
              ctx.fillStyle = C.accent; ctx.beginPath(); ctx.moveTo(x + w - 8, y + 1); ctx.lineTo(x + w - 1, y + 1); ctx.lineTo(x + w - 1, y + 8); ctx.fill();
            }
            ctx.fillStyle = look.ink || (cell.pending ? C.muted : C.fg);
            ctx.font = (look.bold || cell.kind === "group" || cell.kind === "total" ? "600 " : "") + (NUMERIC.has(col.type) ? this.mono : this.font);
            if (joinUp && i !== from) {
              // The run's text is drawn above.
            } else if (cell.kind === "group" && c === 0) {
              const indent = PAD + cell.depth * 16;
              ctx.fillStyle = C.muted; this.text(ctx, cell.open ? "▾" : "▸", x + indent, y + rh / 2, 14);
              ctx.fillStyle = C.fg;
              const label = (cell.v === null ? "(empty)" : display(cell.v, (this.meta.columns.find((m) => m.name === cell.field) || col).type)) + `  (${fmtN(cell.count)})`;
              this.text(ctx, label, x + indent + 14, y + rh / 2, w - indent - 14 - PAD);
            } else if (col.type === "boolean" && cell.kind === "row" && cell.v !== null) {
              const s = 14, bx = x + (w - s) / 2, by = y + (rh - s) / 2;
              ctx.strokeStyle = C.muted; ctx.lineWidth = 1.5; ctx.strokeRect(bx + 0.5, by + 0.5, s - 1, s - 1);
              if (cell.v === true || cell.v === "true") {
                ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.beginPath();
                ctx.moveTo(bx + 3, by + 7); ctx.lineTo(bx + 6, by + 10); ctx.lineTo(bx + 11, by + 4); ctx.stroke();
              }
            } else if ((col.kind === "select" || col.kind === "multi_select") && cell.kind === "row" && cell.v !== null && cell.v !== "") {
              this.pills(ctx, col, cell.v, x, y, w, rh);
            } else if (col.kind === "rating" && cell.kind === "row" && cell.v !== null && Number.isFinite(Number(cell.v))) {
              this.stars(ctx, Number(cell.v), fmt?.stars || 5, x, y, w, rh);
            } else if (fmt?.spark && cell.kind !== "loading") {
              this.spark(ctx, cell.v, x, y, w, rh);
            } else {
              if (col.kind === "percent" && cell.kind === "row" && Number.isFinite(Number(cell.v)) && cell.v !== null) {
                const f = Math.max(0, Math.min(1, Number(cell.v)));
                ctx.fillStyle = C.line; ctx.fillRect(x + PAD, y + rh - 6, w - 2 * PAD, 3);
                ctx.fillStyle = C.accent; ctx.fillRect(x + PAD, y + rh - 6, (w - 2 * PAD) * f, 3);
                ctx.fillStyle = look.ink || (cell.pending ? C.muted : C.fg);
              }
              const indent = cell.kind === "row" && c === 0 && cell.depth ? cell.depth * 16 : 0;
              const t = cell.kind === "group" && cell.agg ? display(cell.v, cell.agg === "count" || cell.agg === "distinct" ? "int" : col.type) : display(cell.v, col.type, col.format || this.state.formats?.[col.name]);
              this.text(ctx, t, x + PAD + indent, y + rh / 2 + 0.5, w - 2 * PAD - indent, NUMERIC.has(col.type) ? "right" : "left");
            }
          }
          ctx.fillStyle = C.line;
          ctx.fillRect(x + w - 1, y, 1, rh);
          if (!joinDown) ctx.fillRect(x, y + rh - 1, w, 1);
        }
      }
    };
    const body = (list) => rowsAt(list, first, last, yOf, cellAt, true);
    const clip = (x, y, w, h, f) => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); f(); ctx.restore(); };
    clip(scrollLeftX, headH, W - scrollLeftX, bodyH, () => body(visibleCols(P, cols.length, scrollLeftX, W)));
    clip(gutter, headH, g.pinnedW, bodyH, () => body(visibleCols(0, P, gutter, gutter + g.pinnedW)));
    if (P) { ctx.fillStyle = C.line; ctx.fillRect(scrollLeftX - 1, headH, 1, bodyH); ctx.globalAlpha = 0.08; ctx.fillStyle = C.fg; ctx.fillRect(scrollLeftX, headH, 4, bodyH); ctx.globalAlpha = 1; }
    // The gutter: row numbers, the selected rows marked.
    if (gutter) {
      ctx.fillStyle = C.head; ctx.fillRect(0, headH, gutter, bodyH);
      ctx.font = this.mono; ctx.fillStyle = C.muted;
      for (let i = first; i <= last; i++) {
        const y = yOf(i);
        ctx.fillStyle = C.muted;
        this.text(ctx, String((this.model.base || 0) + i + 1), 4, y + rh / 2, gutter - 10, "right");
        ctx.fillStyle = C.line; ctx.fillRect(0, y + rh - 1, gutter, 1);
      }
      ctx.fillStyle = C.line; ctx.fillRect(gutter - 1, headH, 1, bodyH);
    }
    // The head: the label, the sort, the filter mark, the profile's bars and the menu.
    const hy = g.band;
    const head = (list) => {
      if (hy) {
        for (const run of bandRuns(list.map((c) => this.state.bands[cols[c].name] || ""))) {
          const x0 = xOf(list[run.from]), x1 = xOf(list[run.to]) + this.widthOf(cols[list[run.to]]);
          ctx.fillStyle = C.head; ctx.fillRect(x0, 0, x1 - x0, hy);
          if (run.label) { ctx.font = "600 " + this.font; ctx.fillStyle = C.muted; this.text(ctx, run.label, x0 + PAD, hy / 2 + 1, x1 - x0 - 2 * PAD, "center"); ctx.fillStyle = C.line; ctx.fillRect(x0, hy - 1, x1 - x0, 1); }
          ctx.fillStyle = C.line; ctx.fillRect(x1 - 1, 0, 1, hy);
        }
      }
      for (const c of list) {
        const col = cols[c], x = xOf(c), w = this.widthOf(col);
        ctx.fillStyle = C.head; ctx.fillRect(x, hy, w, g.pinTop - hy);
        const sorts = this.state.layout === "pivot" ? [] : this.state.spec.sort || [];
        const s = sorts.findIndex((q) => q.field === col.name);
        const filtered = (this.state.spec.filters || []).some((f) => f.field === col.name);
        const p = this.profiles.get(col.name);
        if (p && p.bars.length) {
          const most = Math.max(...p.bars.map((b) => b.count)), bw = (w - 2 * PAD) / (p.lo !== undefined ? 24 : p.bars.length);
          ctx.globalAlpha = 0.35; ctx.fillStyle = C.accent;
          p.bars.forEach((b, k) => {
            const at = p.lo !== undefined ? Number(b.label) : k, bh = Math.max(1, (b.count / most) * 9);
            ctx.fillRect(x + PAD + at * bw, hy + HEAD - 3 - bh, Math.max(1, bw - 1), bh);
          });
          ctx.globalAlpha = 1;
        }
        ctx.font = this.font; ctx.fillStyle = C.muted;
        this.text(ctx, kindIcon(col), x + PAD, hy + HEAD / 2 - 3, 18);
        ctx.font = "600 " + this.font; ctx.fillStyle = C.fg;
        const marks = (s >= 0 ? (sorts[s].desc ? " ↓" : " ↑") + (sorts.length > 1 ? s + 1 : "") : "") + (filtered ? " ●" : "");
        this.text(ctx, (col.label || col.name) + marks, x + PAD + 20, hy + HEAD / 2 - 3, w - 2 * PAD - 20, NUMERIC.has(col.type) ? "right" : "left");
        ctx.fillStyle = C.line; ctx.fillRect(x + w - 1, hy, 1, g.pinTop - hy); ctx.fillRect(x, g.pinTop - 1, w, 1);
      }
    };
    clip(scrollLeftX, 0, W - scrollLeftX, g.pinTop, () => head(visibleCols(P, cols.length, scrollLeftX, W)));
    clip(gutter, 0, g.pinnedW, g.pinTop, () => head(visibleCols(0, P, gutter, gutter + g.pinnedW)));
    if (gutter) { ctx.fillStyle = C.head; ctx.fillRect(0, 0, gutter, g.pinTop); ctx.fillStyle = C.line; ctx.fillRect(gutter - 1, 0, 1, g.pinTop); ctx.fillRect(0, g.pinTop - 1, gutter, 1); }
    // The pinned rows: under the head, whatever the scroll, the filters or the sort.
    if (g.pins) {
      const pinAt = (k) => g.pinTop + k * rh, pinCell = (k, c) => ({ kind: "row", v: this.pinnedRows[k][cols[c].name] ?? null }), ph = g.pins * rh;
      ctx.fillStyle = C.bg; ctx.fillRect(0, g.pinTop, W, ph);
      clip(scrollLeftX, g.pinTop, W - scrollLeftX, ph, () => rowsAt(visibleCols(P, cols.length, scrollLeftX, W), 0, g.pins - 1, pinAt, pinCell, false));
      clip(gutter, g.pinTop, g.pinnedW, ph, () => rowsAt(visibleCols(0, P, gutter, gutter + g.pinnedW), 0, g.pins - 1, pinAt, pinCell, false));
      if (gutter) { ctx.fillStyle = C.head; ctx.fillRect(0, g.pinTop, gutter, ph); ctx.fillStyle = C.muted; ctx.font = this.font; for (let k = 0; k < g.pins; k++) this.text(ctx, "⊤", 4, pinAt(k) + rh / 2, gutter - 10, "right"); }
      ctx.fillStyle = C.accent; ctx.fillRect(0, headH - 2, W, 2);
    }
    // The foot: each column's total over every row of the view, computed by the database.
    if (footH) {
      const fy = headH + Math.min(bodyH, Math.max(0, (n - top) * rh));
      const foot = (list) => {
        for (const c of list) {
          const col = cols[c], x = xOf(c), w = this.widthOf(col), agg = this.state.totals[col.name];
          ctx.fillStyle = C.head; ctx.fillRect(x, fy, w, footH); ctx.fillStyle = C.line; ctx.fillRect(x, fy, w, 1); ctx.fillRect(x + w - 1, fy, 1, footH);
          if (!agg || !this.totalsRow) continue;
          const v = this.totalsRow[col.name];
          ctx.font = "600 " + this.mono; ctx.fillStyle = C.fg;
          this.text(ctx, `${agg} ${display(v, agg === "count" || agg === "distinct" ? "int" : agg === "min" || agg === "max" ? col.type : "float")}`, x + PAD, fy + footH / 2, w - 2 * PAD, "right");
        }
      };
      clip(scrollLeftX, fy, W - scrollLeftX, footH, () => foot(visibleCols(P, cols.length, scrollLeftX, W)));
      clip(gutter, fy, g.pinnedW, footH, () => foot(visibleCols(0, P, gutter, gutter + g.pinnedW)));
      if (gutter) { ctx.fillStyle = C.head; ctx.fillRect(0, fy, gutter, footH); ctx.fillStyle = C.muted; ctx.font = this.font; this.text(ctx, "Σ", 10, fy + footH / 2, 20); }
    }
    this.overlay(n);
    if (flashing) this.paint();
  },
  /** The marks layer: the selection over the cells (each range tinted, the active cell outlined, the fill handle at the last range's
   * corner), the selected rows in the gutter, the guides of a drag and the head's menu glyph. Then the screen reader's window. */
  drawMarks() {
    const ctx = this.layer(this.marksLayer), C = this.colors;
    if (!this.model || !["grid", "pivot"].includes(this.state.layout)) return;
    const g = this.geometry(), { cols, P, n, gutter, headH, W, bodyH } = g, rh = this.rowH;
    const { first, last, yOf, xOf, scrollLeftX } = this.place(g);
    const clip = (x, y, w, h, f) => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); f(); ctx.restore(); };
    const rect = (r) => {
      const x0 = xOf(r.c0), x1 = xOf(r.c1) + this.widthOf(cols[r.c1] || cols[0]);
      return { x: x0, y: yOf(r.r0), w: x1 - x0, h: (r.r1 - r.r0 + 1) * rh };
    };
    const body = (f) => {
      clip(scrollLeftX, headH, W - scrollLeftX, bodyH, f);
      if (P) clip(gutter, headH, g.pinnedW, bodyH, f);
    };
    if (cols.length && n) body(() => {
      for (const r0 of this.sel.ranges) {
        const b = rect(norm(r0));
        ctx.globalAlpha = 0.1; ctx.fillStyle = C.select; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.globalAlpha = 1;
        ctx.strokeStyle = C.select; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      }
      const a = rect({ r0: this.sel.r, c0: this.sel.c, r1: this.sel.r, c1: this.sel.c });
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.strokeRect(a.x + 1, a.y + 1, a.w - 2, a.h - 2);
      const lb = rect(norm(this.sel.ranges[this.sel.ranges.length - 1]));
      if (this.canEdit()) { ctx.fillStyle = C.accent; ctx.fillRect(lb.x + lb.w - 4, lb.y + lb.h - 4, 7, 7); ctx.fillStyle = C.bg; ctx.fillRect(lb.x + lb.w - 4, lb.y + lb.h - 4, 7, 1); }
      if (this.drag?.kind === "fill" && this.drag.to) {
        const t = rect(norm(this.drag.to));
        ctx.setLineDash([4, 3]); ctx.strokeStyle = C.accent; ctx.strokeRect(t.x + 0.5, t.y + 0.5, t.w - 1, t.h - 1); ctx.setLineDash([]);
      }
    });
    if (gutter) clip(0, headH, gutter, bodyH, () => {
      ctx.globalAlpha = 0.14; ctx.fillStyle = C.accent;
      for (let i = first; i <= last; i++) {
        if (this.sel.ranges.some((r) => { const q = norm(r); return i >= q.r0 && i <= q.r1; })) ctx.fillRect(0, yOf(i), gutter - 1, rh - 1);
      }
      ctx.globalAlpha = 1;
    });
    const d = this.drag;
    // A row being dragged to a new place: the line where it lands.
    if (d?.kind === "reorder" && (d.to < d.from.r0 || d.to > d.from.r1)) {
      const ly = yOf(d.to > d.from.r1 ? d.to + 1 : d.to);
      if (ly >= headH && ly <= headH + bodyH) { ctx.fillStyle = C.accent; ctx.fillRect(0, ly - 1, W, 3); }
    }
    // A column being dragged to a new place: the edge where it lands.
    if (d?.kind === "move" && d.moved && d.to >= 0 && cols[d.to]) {
      const x = xOf(d.to), w = this.widthOf(cols[d.to]);
      ctx.fillStyle = C.accent; ctx.fillRect(d.to > d.c ? x + w - 2 : x, 0, 3, g.H);
    }
    // The hovered head's menu glyph, on the head's color so it covers the label's end.
    const h = this.hover;
    if (h?.area === "head" && h.c >= 0 && cols[h.c]) {
      const x = xOf(h.c), w = this.widthOf(cols[h.c]), hy = g.band;
      const left = h.c < P ? gutter : scrollLeftX, right = h.c < P ? gutter + g.pinnedW : W;
      clip(left, hy, right - left, HEAD, () => {
        ctx.fillStyle = C.head; ctx.fillRect(x + w - 18, hy + 1, 17, HEAD - 2);
        ctx.font = this.font; ctx.fillStyle = C.muted; this.text(ctx, "⋮", x + w - 13, hy + HEAD / 2 - 2, 10);
      });
    }
    const selKey = `${this.sel.r}:${this.sel.c}:${this.sel.ranges.length}`;
    if (selKey !== this.mirroredSel) {
      this.mirroredSel = selKey;
      this.mirrorWindow(g, first, last);
    } else {
      this.debounce("mirror", 60, () => { if (this.isConnected && this.model) this.mirrorWindow(this.geometry(), first, last); });
    }
    this.status();
  },
  /** The ARIA grid of the window that is drawn: its rows and cells name their place in the whole view, and the active cell is the
   * grid's active descendant, so a screen reader moves through what the canvas shows. */
  mirrorWindow(g, first, last) {
    const lo = Math.max(first, this.sel.r - 30), hi = Math.min(last, lo + 60);
    const cells = [];
    for (let i = lo; i <= hi; i++) cells.push(g.cols.map((col, c) => this.model.cell(i, c)));
    // The window is built again when what it says changes: its place, the selection, or a cell (rows that came, a group that opened).
    const sig = JSON.stringify([lo, g.n, g.cols.map((c) => c.label || c.name), this.sel, cells]);
    if (sig === this.mirrored) return;
    this.mirrored = sig;
    this.scroller.setAttribute("aria-rowcount", String(g.n + 1));
    this.scroller.setAttribute("aria-colcount", String(g.cols.length));
    const sorts = this.state.spec.sort || [];
    const headRow = el("div", { role: "row", "aria-rowindex": "1" }, ...g.cols.map((col, c) => {
      const s = sorts.find((q) => q.field === col.name);
      return el("div", { role: "columnheader", "aria-colindex": String(c + 1), "aria-sort": s ? (s.desc ? "descending" : "ascending") : undefined, text: col.label || col.name });
    }));
    const rows = [];
    for (let i = lo; i <= hi; i++) {
      rows.push(el("div", { role: "row", "aria-rowindex": String(i + 2) }, ...g.cols.map((col, c) => {
        const cell = cells[i - lo][c];
        const active = i === this.sel.r && c === this.sel.c;
        return el("div", {
          role: cell.kind === "group" && c === 0 ? "rowheader" : "gridcell", id: active ? "vok-active" : undefined, "aria-colindex": String(c + 1),
          "aria-selected": this.sel.ranges.some((r) => inRange(norm(r), i, c)) ? "true" : "false",
          "aria-expanded": cell.kind === "group" && c === 0 ? String(!!cell.open) : undefined,
          "aria-readonly": col.editable && this.canEdit() ? undefined : "true",
          "aria-description": cell.kind === "row" && this.notes.size ? (this.noteAt(i, col.name)?.body ?? undefined) : undefined,
          text: cell.kind === "loading" ? "Loading" : cell.kind === "group" && c === 0 ? `${cell.v ?? "(empty)"}, ${cell.count} rows` : display(cell.v, col.type, col.format),
        });
      })));
    }
    this.mirror.replaceChildren(headRow, ...rows);
    if (this.sel.r >= lo && this.sel.r <= hi) this.scroller.setAttribute("aria-activedescendant", "vok-active");
    else this.scroller.removeAttribute("aria-activedescendant");
  },
});

// ---- interaction ----

Object.assign(VokGrid.prototype, {
  canEdit() { return !!(this.meta?.writable && this.hasAttribute("data-edit") && this.state.layout === "grid"); },
  hit(x, y) {
    const g = this.geometry(), { cols, P, gutter, headH, footH, bodyH, top } = g, { xOf } = this.place(g);
    let c = -1, cx = 0;
    for (let k = 0; k < cols.length; k++) {
      const left = xOf(k), w = this.widthOf(cols[k]);
      if (k >= P && left < gutter + g.pinnedW) continue;
      if (x >= left && x < left + w) { c = k; cx = x - left; break; }
    }
    const w = c >= 0 ? this.widthOf(cols[c]) : 0;
    if (y < g.band) return { area: "band", c };
    if (y < g.band + HEAD) {
      if (x < gutter) return { area: "corner" };
      return { area: "head", c, edge: c >= 0 && w - cx <= 5, menu: c >= 0 && w - cx > 5 && w - cx <= 18 };
    }
    if (y < g.pinTop) return { area: "filter", c };
    if (y < headH) return { area: "pinned", c, k: Math.floor((y - g.pinTop) / this.rowH) };
    const r = Math.floor(top + (y - headH) / this.rowH);
    const fy = headH + Math.min(bodyH, Math.max(0, (g.n - top) * this.rowH));
    if (footH && y >= fy && y < fy + footH) return { area: "foot", c };
    if (r >= g.n || y > headH + bodyH) return { area: "none", c };
    if (x < gutter) return { area: "gutter", r };
    const last = norm(this.sel.ranges[this.sel.ranges.length - 1]);
    const handle = this.canEdit() && r === last.r1 && c === last.c1 && w - cx <= 7 && ((y - headH) + (top % 1) * this.rowH) % this.rowH >= this.rowH - 8;
    return { area: "body", r, c, cx, handle };
  },
  point(e) { const b = this.scroller.getBoundingClientRect(), x = e.clientX - b.left; return [this.rtl ? b.width - x : x, e.clientY - b.top]; },
  /** The left edge on the screen of a box at X of width W in the grid's own (left to right) places. */
  screenX(x, w) { return this.rtl ? this.stage.clientWidth - x - w : x; },
  wire() {
    const s = this.scroller;
    s.addEventListener("scroll", () => { this.placeFilters(); this.closeEditor(true); this.paint(); });
    s.addEventListener("pointermove", (e) => this.move(e));
    s.addEventListener("pointerdown", (e) => this.down(e));
    s.addEventListener("pointerup", (e) => this.up(e));
    s.addEventListener("pointerleave", () => { this.hover = null; this.tip?.remove(); this.paint("marks"); });
    s.addEventListener("dblclick", (e) => this.double(e));
    s.addEventListener("contextmenu", (e) => this.context(e));
    s.addEventListener("keydown", (e) => this.key(e));
    this.root.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); e.stopPropagation(); this.palette(); } });
    s.addEventListener("copy", (e) => this.copy(e));
    s.addEventListener("cut", (e) => { this.copy(e); this.clear(); });
    s.addEventListener("paste", (e) => this.paste(e));
    this.editor.addEventListener("keydown", (e) => this.editorKey(e));
    this.editor.addEventListener("input", () => this.growEditor());
    this.editor.addEventListener("blur", () => { if (this.editing && !this.editor.matches(":focus")) this.commit(); });
    this.editor.addEventListener("paste", (e) => e.stopPropagation());
  },
  move(e) {
    const [x, y] = this.point(e), h = this.hit(x, y), d = this.drag;
    if (d) {
      if (d.kind === "select" && h.area === "body") {
        const r = this.sel.ranges[this.sel.ranges.length - 1];
        if (r.r1 !== h.r || r.c1 !== h.c) { r.r1 = h.r; r.c1 = h.c; this.paint("marks"); }
        this.edgeScroll(x, y);
      } else if (d.kind === "reorder" && (h.area === "gutter" || h.area === "body")) {
        if (d.to !== h.r) { d.to = h.r; this.paint("marks"); }
        this.edgeScroll(x, y);
      } else if (d.kind === "rows" && (h.area === "gutter" || h.area === "body")) {
        const r = this.sel.ranges[this.sel.ranges.length - 1]; r.r1 = h.r; this.paint("marks"); this.edgeScroll(x, y);
      } else if (d.kind === "resize") {
        this.state.widths[d.name] = Math.max(48, Math.round(d.w + x - d.x)); this.fit();
      } else if (d.kind === "move") {
        if (Math.abs(x - d.x) > 4) d.moved = true;
        if (d.moved && h.c >= 0) { d.to = h.c; this.paint("marks"); }
      } else if (d.kind === "fill" && h.area === "body") {
        const r = norm(d.from);
        const down = h.r > r.r1 ? h.r - r.r1 : h.r < r.r0 ? h.r - r.r0 : 0, right = h.c > r.c1 ? h.c - r.c1 : h.c < r.c0 ? h.c - r.c0 : 0;
        d.to = Math.abs(down) >= Math.abs(right) && down !== 0 ? { ...r, r0: Math.min(r.r0, h.r), r1: Math.max(r.r1, h.r) } : right !== 0 ? { ...r, c0: Math.min(r.c0, h.c), c1: Math.max(r.c1, h.c) } : null;
        this.paint("marks"); this.edgeScroll(x, y);
      }
      return;
    }
    const was = this.hover;
    this.hover = h;
    this.scroller.style.cursor = h.area === "head" && h.edge ? "col-resize" : h.handle ? "crosshair" : h.area === "head" ? "pointer" : "default";
    if (h.area === "head" && h.c >= 0 && (!was || was.c !== h.c || was.area !== "head")) this.headTip(h.c, x);
    if (h.area !== "head") this.tip?.remove();
    if (was?.area !== h.area || was?.c !== h.c) this.paint("marks");
  },
  edgeScroll(x, y) {
    const s = this.scroller, g = this.geometry();
    if (y > s.clientHeight - 24) s.scrollTop += this.rowH; else if (y < g.headH + 8) s.scrollTop -= this.rowH;
    if (x > s.clientWidth - 24) s.scrollLeft += 40; else if (x < g.gutter + g.pinnedW + 8 && s.scrollLeft > 0) s.scrollLeft -= 40;
  },
  down(e) {
    if (e.button !== 0) return;
    const [x, y] = this.point(e), h = this.hit(x, y);
    this.closePop();
    if (this.editing) this.commit();
    this.scroller.focus({ preventScroll: true });
    if (h.area === "head" && h.c >= 0) {
      const col = this.model.columns()[h.c];
      if (h.edge) this.drag = { kind: "resize", name: col.name, x, w: this.widthOf(col) };
      else if (h.menu) { this.columnMenu(h.c, x, this.geometry().band + HEAD); return; }
      else this.drag = { kind: "move", c: h.c, x, shift: e.shiftKey };
    } else if (h.area === "corner") { this.selectAll(); return; }
    else if (h.area === "gutter") {
      const cols = this.model.columns().length - 1, q = norm(this.sel.ranges[this.sel.ranges.length - 1]);
      // A press on selected whole rows of a view sorted by its order column (`data-order`) drags them to a new place.
      if (this.orderColumn() && !e.shiftKey && !e.ctrlKey && !e.metaKey && this.sel.ranges.length === 1 && h.r >= q.r0 && h.r <= q.r1 && q.c0 === 0 && q.c1 === cols) {
        this.drag = { kind: "reorder", from: q, to: h.r };
        this.scroller.setPointerCapture(e.pointerId);
        return;
      }
      if (e.shiftKey) { const r = this.sel.ranges[this.sel.ranges.length - 1]; r.r1 = h.r; r.c0 = 0; r.c1 = cols; }
      else { const range = { r0: h.r, c0: 0, r1: h.r, c1: cols }; this.sel = { ranges: e.ctrlKey || e.metaKey ? [...this.sel.ranges, range] : [range], r: h.r, c: 0 }; }
      this.drag = { kind: "rows" };
    } else if (h.area === "body") {
      if (h.handle) { this.drag = { kind: "fill", from: { ...this.sel.ranges[this.sel.ranges.length - 1] } }; }
      else {
        const cell = this.model.cell(h.r, h.c);
        if (cell.kind === "group" && h.c === 0 && h.cx < PAD + cell.depth * 16 + 16) { this.toggleAt(h.r); return; }
        if (e.shiftKey) { const r = this.sel.ranges[this.sel.ranges.length - 1]; r.r1 = h.r; r.c1 = h.c; }
        else {
          const range = { r0: h.r, c0: h.c, r1: h.r, c1: h.c };
          this.sel = { ranges: e.ctrlKey || e.metaKey ? [...this.sel.ranges, range] : [range], r: h.r, c: h.c };
        }
        this.drag = { kind: "select" };
      }
    } else return;
    this.scroller.setPointerCapture(e.pointerId);
    this.paint("marks");
  },
  up(e) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === "move") {
      const cols = this.model.columns();
      if (!d.moved) { if (this.state.layout !== "pivot") this.sortBy(cols[d.c].name, d.shift); return; }
      if (d.to !== undefined && d.to !== d.c && this.state.layout !== "pivot") {
        const order = this.columnsOf().map((c) => c.name), [name] = order.splice(d.c, 1);
        order.splice(d.to, 0, name);
        this.state.order = [...order, ...this.state.hidden];
        this.cols = this.columnsOf();
        this.changed(true);
      }
      this.paint();
    } else if (d.kind === "resize") { this.keep(); this.fit(); }
    else if (d.kind === "fill" && d.to) { this.fill(norm(d.from), d.to); }
    else if (d.kind === "reorder" && (d.to < d.from.r0 || d.to > d.from.r1)) { this.reorder(d.from.r0, d.from.r1, d.to); }
    else this.status();
    this.paint();
  },
  double(e) {
    const [x, y] = this.point(e), h = this.hit(x, y);
    if (h.area === "gutter" && this.model instanceof FlatModel) { this.openRecord(this.model.base + h.r); return; }
    if (h.area === "head" && h.edge) { this.autosize(h.c); return; }
    if (h.area === "body") {
      const cell = this.model.cell(h.r, h.c);
      if (cell.kind === "group") { this.toggleAt(h.r); return; }
      if (this.model instanceof PivotModel) { this.drill(h.r, h.c); return; }
      this.startEdit();
    }
  },
  toggleAt(r) { const l = this.model.line?.(r); if (l?.kind === "group") this.model.toggle(l.node); },
  sortBy(name, add) {
    let sort = [...(this.state.spec.sort || [])];
    const at = sort.findIndex((s) => s.field === name);
    const next = at < 0 ? { field: name, desc: false } : !sort[at].desc ? { field: name, desc: true } : null;
    if (add) { if (at >= 0) sort.splice(at, 1, ...(next ? [next] : [])); else sort.push(next); }
    else sort = next ? [next] : [];
    this.setSpec({ sort }, true);
    this.announce(next ? `Sorted by ${name}, ${next.desc ? "descending" : "ascending"}` : `Sort by ${name} removed`);
  },
  autosize(c) {
    const col = this.model.columns()[c], ctx = this.canvas.getContext("2d");
    ctx.font = "600 " + this.font;
    let w = ctx.measureText(col.label || col.name).width + 36;
    ctx.font = NUMERIC.has(col.type) ? this.mono : this.font;
    const g = this.geometry();
    for (let i = Math.floor(g.top); i < Math.min(g.n, g.top + 200); i++) {
      const cell = this.model.cell(i, c);
      if (cell.kind !== "loading") w = Math.max(w, ctx.measureText(display(cell.v, col.type)).width + 2 * PAD + 4 + (cell.depth || 0) * 16 + (cell.kind === "group" ? 80 : 0));
    }
    this.state.widths[col.name] = Math.min(600, Math.ceil(w));
    this.keep();
    this.fit();
  },
  selectAll() {
    const n = this.model.count(), m = this.model.columns().length;
    this.sel = { ranges: [{ r0: 0, c0: 0, r1: Math.max(0, n - 1), c1: Math.max(0, m - 1) }], r: this.sel.r, c: this.sel.c };
    this.paint("marks");
  },
  /** Scroll so that the active cell shows. */
  reveal() {
    const g = this.geometry(), s = this.scroller, rh = this.rowH, r = this.sel.r;
    if (!g.scaled) {
      const y = r * rh;
      if (y < s.scrollTop) s.scrollTop = y;
      else if (y + rh > s.scrollTop + g.bodyH) s.scrollTop = y + rh - g.bodyH;
    } else if (r < g.top || r > g.top + g.bodyH / rh - 1) {
      s.scrollTop = (Math.max(0, r - 2) / Math.max(1, g.n - g.bodyH / rh)) * (MAX_SCROLL - g.bodyH);
    }
    const c = this.sel.c;
    if (c >= g.P && g.cols[c]) {
      const x = g.xs[c], w = this.widthOf(g.cols[c]), room = s.clientWidth - g.gutter - g.pinnedW;
      if (x - g.pinnedW < s.scrollLeft) s.scrollLeft = x - g.pinnedW;
      else if (x + w - g.pinnedW > s.scrollLeft + room) s.scrollLeft = x + w - g.pinnedW - room;
    }
  },
  key(e) {
    if (e.target !== this.scroller || !this.model || !["grid", "pivot"].includes(this.state.layout)) return;
    const n = this.model.count(), m = this.model.columns().length, mod = e.ctrlKey || e.metaKey;
    if (!n || !m) return;
    const page = Math.max(1, Math.floor(this.geometry().bodyH / this.rowH) - 1);
    const go = (r, c, extend) => {
      r = Math.max(0, Math.min(n - 1, r)); c = Math.max(0, Math.min(m - 1, c));
      if (extend) { const q = this.sel.ranges[this.sel.ranges.length - 1]; q.r1 = r; q.c1 = c; this.sel.edge = { r, c }; }
      else { this.sel = { ranges: [{ r0: r, c0: c, r1: r, c1: c }], r, c }; }
      const at = extend ? this.sel.edge : this.sel;
      const keep = { r: this.sel.r, c: this.sel.c };
      this.sel.r = at.r; this.sel.c = at.c; this.reveal();
      if (extend) { this.sel.r = keep.r; this.sel.c = keep.c; }
      this.paint("marks");
      e.preventDefault();
    };
    const from = e.shiftKey && this.sel.edge ? this.sel.edge : { r: this.sel.r, c: this.sel.c };
    if (!e.shiftKey) this.sel.edge = null;
    switch (e.key) {
      case "ArrowDown": return go(mod ? n - 1 : from.r + 1, from.c, e.shiftKey);
      case "ArrowUp": return go(mod ? 0 : from.r - 1, from.c, e.shiftKey);
      case "ArrowRight": return go(from.r, mod ? m - 1 : from.c + 1, e.shiftKey);
      case "ArrowLeft": {
        const cell = this.model.cell(from.r, 0);
        if (!e.shiftKey && cell.kind === "group" && cell.open && from.c === 0) { this.toggleAt(from.r); e.preventDefault(); return; }
        return go(from.r, mod ? 0 : from.c - 1, e.shiftKey);
      }
      case "PageDown": return go(from.r + page, from.c, e.shiftKey);
      case "PageUp": return go(from.r - page, from.c, e.shiftKey);
      case "Home": return go(mod ? 0 : from.r, 0, e.shiftKey);
      case "End": return go(mod ? n - 1 : from.r, m - 1, e.shiftKey);
      case "Tab": return go(this.sel.r, this.sel.c + (e.shiftKey ? -1 : 1), false);
      case "Escape": this.closePop(); this.sel = { ranges: [{ r0: this.sel.r, c0: this.sel.c, r1: this.sel.r, c1: this.sel.c }], r: this.sel.r, c: this.sel.c }; this.paint("marks"); return;
      case "ContextMenu": e.preventDefault(); this.cellMenu(); return;
      case "F10": if (e.shiftKey) { e.preventDefault(); this.cellMenu(); } return;
      case "Enter": case "F2": {
        const cell = this.model.cell(this.sel.r, this.sel.c);
        e.preventDefault();
        if (e.key === "F2" && e.shiftKey) { this.notePop(); return; }
        if (cell.kind === "group") { this.toggleAt(this.sel.r); return; }
        if (this.model instanceof PivotModel) { this.drill(this.sel.r, this.sel.c); return; }
        if (e.shiftKey && this.dataset.detail) { this.openDetail(this.sel.r); return; }
        this.startEdit();
        return;
      }
      case " ": {
        const cell = this.model.cell(this.sel.r, this.sel.c), col = this.model.columns()[this.sel.c];
        if (cell.kind === "group") { e.preventDefault(); this.toggleAt(this.sel.r); return; }
        if (e.shiftKey) { e.preventDefault(); this.sel.ranges = [{ r0: this.sel.r, c0: 0, r1: this.sel.r, c1: m - 1 }]; this.paint("marks"); return; }
        if (mod) { e.preventDefault(); this.sel.ranges = [{ r0: 0, c0: this.sel.c, r1: n - 1, c1: this.sel.c }]; this.paint("marks"); return; }
        if (col.type === "boolean" && this.editableCell(this.sel.r, this.sel.c)) {
          e.preventDefault();
          const v = this.model.value(this.sel.r, col.name);
          this.write([{ r: this.sel.r, name: col.name, value: v === true || v === "true" ? "false" : "true" }]);
          return;
        }
        break;
      }
      case "Delete": case "Backspace": e.preventDefault(); this.clear(); return;
    }
    if (mod) {
      const k = e.key.toLowerCase();
      if (k === "a") { e.preventDefault(); this.selectAll(); return; }
      if (k === "z") { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
      if (k === "y") { e.preventDefault(); this.redo(); return; }
      if (k === "f") { e.preventDefault(); this.search.focus(); return; }
      return;
    }
    // Typing starts an edit: the focus moves to the editor before the key's text arrives, so an IME composes there.
    if ((e.key.length === 1 || e.key === "Process" || e.isComposing || e.keyCode === 229) && !e.altKey) this.startEdit("");
  },

  // -- editing --
  editableCell(r, c) {
    const col = this.model.columns()[c];
    return this.canEdit() && col?.editable && this.model.editable(r) && this.model.cell(r, c).kind === "row";
  },
  startEdit(initial) {
    const r = this.sel.r, c = this.sel.c;
    if (!this.editableCell(r, c)) { if (initial === undefined) this.announce("This cell is read-only."); return; }
    const g = this.geometry(), col = g.cols[c];
    const at = this.place(g), x = at.xOf(c), y = at.yOf(r);
    const v = this.model.value(r, col.name);
    this.editing = { r, c, name: col.name, before: v };
    const ed = this.editorFor(initial === undefined ? col : null);
    Object.assign(ed.style, { display: "block", left: this.screenX(x, this.widthOf(col)) - 1 + "px", top: y - 1 + "px", minWidth: this.widthOf(col) + 2 + "px", height: this.rowH + 2 + "px", font: NUMERIC.has(col.type) ? this.mono : this.font, textAlign: NUMERIC.has(col.type) ? "right" : "left" });
    ed.value = initial ?? toInput(wire(v), ed.dataset?.kind || ed.type) ?? "";
    ed.focus({ preventScroll: true });
    if (ed !== this.editor) return;
    if (initial === undefined) ed.setSelectionRange(ed.value.length, ed.value.length);
    this.growEditor();
  },
  /** The editor of a cell of COL: a choice of its declared values, a date, time or clock picker, a number that steps (Alt+Up, Alt+Down),
   * a slider for a percent; else (and when typing starts the edit, so an IME composes) the text editor. */
  editorFor(col) {
    this.typed?.remove();
    this.typed = null;
    this.active = this.editor;
    const typed = { url: "url", email: "email", phone: "tel", multi_select: "text", rating: "number" }[col?.kind];
    if (!col || col.type === "boolean" || (col.type === "text" && !col.values?.length && !typed)) return this.editor;
    const fmt = col.format || this.state.formats?.[col.name] || {};
    let ed;
    if (col.kind === "multi_select") { ed = el("input", { type: "text", placeholder: (col.values || []).slice(0, 3).join(", ") || "a, b" }); ed.dataset.kind = "multi"; }
    else if (col.kind === "rating") ed = el("input", { type: "number", min: "0", max: String(fmt.stars || 5), step: "1" });
    else if (typed && col.type === "text") ed = el("input", { type: typed });
    else if (col.values?.length) ed = el("select", {}, ...(col.nullable === false ? [] : [el("option", { value: "", text: "" })]), ...col.values.map((o) => el("option", { value: o, text: o })));
    else if (col.type === "date") ed = el("input", { type: "date" });
    else if (col.type === "time") ed = el("input", { type: "datetime-local", step: "1" });
    else if (col.type === "clock") ed = el("input", { type: "time", step: "1" });
    else if (NUMERIC.has(col.type) && fmt.percent) ed = el("input", { type: "range", min: "0", max: "1", step: "0.01" });
    else if (NUMERIC.has(col.type)) ed = el("input", { type: "number", step: col.type === "int" ? "1" : "any" });
    else return this.editor;
    ed.className = "editor typed";
    ed.setAttribute("aria-label", `${col.label || col.name} value`);
    ed.addEventListener("keydown", (e) => this.editorKey(e));
    ed.addEventListener("blur", () => { if (this.editing && this.active === ed) this.commit(); });
    if (ed.type === "range") ed.addEventListener("input", () => { ed.title = display(Number(ed.value), "float", { percent: true }); });
    this.stage.append(ed);
    this.typed = ed;
    this.active = ed;
    return ed;
  },
  growEditor() {
    const ed = this.editor;
    ed.style.width = "auto";
    ed.style.width = Math.min(480, Math.max(parseFloat(ed.style.minWidth) || 0, ed.scrollWidth + 4)) + "px";
    ed.style.height = "auto";
    ed.style.height = Math.max(this.rowH + 2, Math.min(200, ed.scrollHeight + 4)) + "px";
  },
  editorKey(e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") { e.preventDefault(); this.closeEditor(); this.scroller.focus(); return; }
    const a = this.active;
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && (a.type === "number" || a.type === "range")) {
      e.preventDefault();
      if (e.key === "ArrowUp") a.stepUp(); else a.stepDown();
      return;
    }
    const move = (dr, dc) => {
      e.preventDefault();
      this.commit();
      const n = this.model.count(), m = this.model.columns().length;
      this.sel.r = Math.max(0, Math.min(n - 1, this.sel.r + dr)); this.sel.c = Math.max(0, Math.min(m - 1, this.sel.c + dc));
      this.sel.ranges = [{ r0: this.sel.r, c0: this.sel.c, r1: this.sel.r, c1: this.sel.c }];
      this.reveal(); this.scroller.focus({ preventScroll: true }); this.paint("marks");
    };
    if (e.key === "Enter" && !e.altKey) return move(e.shiftKey ? -1 : 1, 0);
    if (e.key === "Tab") return move(0, e.shiftKey ? -1 : 1);
  },
  closeEditor(keep) {
    if (!this.editing) return;
    if (keep) { this.commit(); return; }
    this.editing = null;
    this.editor.style.display = "none";
    this.typed?.remove(); this.typed = null; this.active = this.editor;
  },
  commit() {
    const ed = this.editing;
    if (!ed) return;
    this.editing = null;
    const input = this.active || this.editor, type = input === this.editor ? "text" : input.dataset.kind || input.type || "select";
    this.editor.style.display = "none";
    const raw = input.value;
    this.typed?.remove(); this.typed = null; this.active = this.editor;
    if (raw === (toInput(wire(ed.before), type) ?? "")) return;
    this.write([{ r: ed.r, name: ed.name, value: type === "text" ? raw : fromInput(raw, type) }]);
  },
  /** CELLS (`{ r, name, value }`, a value of null is NULL) written as one transaction of the view: shown at once as pending, then the
   * server's rows. A refused change (a conflict, a rule of the model) takes every cell of the batch back and says why. */
  async write(cells, record = true) {
    if (!cells.length) return;
    const changes = [];
    for (const cell of cells) {
      const key = this.model.rowKey(cell.r);
      if (!key) continue;
      const before = this.model.value(cell.r, cell.name);
      changes.push({ op: "set", key, name: cell.name, value: cell.value ?? undefined, before: wire(before) ?? undefined, check: true });
    }
    if (!changes.length) return;
    this.pending = this.pending || new Map();
    cells.forEach((c) => this.pending.set(c.r + ":" + c.name, c.value));
    this.paint();
    try {
      await this.source.apply(changes);
      if (record) { this.remember(changes); }
      const now = performance.now();
      if (!this.calm) { cells.forEach((c) => this.flash.set(c.r + ":" + c.name, now)); bounded(this.flash); }
      this.announce(`${changes.length} ${changes.length === 1 ? "cell" : "cells"} saved`);
      this.error = null;
    } catch (e) { this.fail(e); }
    cells.forEach((c) => this.pending.delete(c.r + ":" + c.name));
    this.refresh();
  },
  /** Ask the rows again (after a write); the page's live patch may come too, and both end in the same rows. */
  refresh() {
    this.model.blocks?.clear(true);
    if (this.model instanceof TreeModel) { const keep = this.model; this.model = new TreeModel(this, keep); this.model.load(); }
    this.loadTotals();
    this.syncBar();
    this.paint();
  },
  overridden(r, col) {
    const k = r + ":" + col.name;
    if (!this.pending?.has(k)) return null;
    return { kind: "row", v: this.pending.get(k), pending: true };
  },
  async undo() {
    const changes = this.history.done.pop();
    if (!changes) return;
    try { await this.source.apply(invert(changes)); this.history.undone.push(changes); this.announce("Undone"); } catch (e) { this.fail(e); this.history.done.push(changes); }
    this.refresh();
  },
  async redo() {
    const changes = this.history.undone.pop();
    if (!changes) return;
    try { await this.source.apply(changes); this.history.done.push(changes); this.announce("Redone"); } catch (e) { this.fail(e); }
    this.refresh();
  },
  /** The cells of the selection that may change, each set to NULL (a text that may not be NULL becomes empty). */
  async clear() {
    const cells = [];
    for (const q of this.sel.ranges.map(norm)) {
      if ((q.r1 - q.r0 + 1) * (q.c1 - q.c0 + 1) > CHANGES) { this.announce("Select fewer cells to clear."); return; }
      await this.model.rangeRows(q.r0, q.r1 - q.r0 + 1);
      for (let r = q.r0; r <= q.r1; r++) for (let c = q.c0; c <= q.c1; c++) {
        if (!this.editableCell(r, c)) continue;
        const col = this.model.columns()[c];
        cells.push({ r, name: col.name, value: col.nullable === false ? (col.type === "text" ? "" : undefined) : null });
      }
    }
    this.write(cells.filter((c) => c.value !== undefined));
  },
  /** The selection's cells as text: the last range (a copy of several ranges would not paste back as one block). */
  async matrix(withHead) {
    const q = norm(this.sel.ranges[this.sel.ranges.length - 1]), cols = this.model.columns();
    if ((q.r1 - q.r0 + 1) * (q.c1 - q.c0 + 1) > 500000) throw new Error("Select fewer than 500,000 cells to copy, or export the view.");
    await this.model.rangeRows(q.r0, q.r1 - q.r0 + 1);
    const rows = [];
    for (let r = q.r0; r <= q.r1; r++) {
      const row = [];
      for (let c = q.c0; c <= q.c1; c++) { const cell = this.model.cell(r, c); row.push(cell.kind === "loading" ? "" : wire(cell.v) ?? ""); }
      rows.push(row);
    }
    const head = cols.slice(q.c0, q.c1 + 1).map((c) => c.label || c.name);
    return withHead ? { rows, head } : { rows };
  },
  copy(e, withHead) {
    const q = norm(this.sel.ranges[this.sel.ranges.length - 1]);
    let ready = true;
    for (let r = q.r0; r <= Math.min(q.r1, q.r0 + 50000) && ready; r++) if (this.model.cell(r, q.c0).kind === "loading") ready = false;
    if (ready && e?.clipboardData && (q.r1 - q.r0) <= 50000) {
      e.preventDefault();
      const rows = [];
      for (let r = q.r0; r <= q.r1; r++) { const row = []; for (let c = q.c0; c <= q.c1; c++) row.push(wire(this.model.cell(r, c).v) ?? ""); rows.push(row); }
      const head = withHead ? this.model.columns().slice(q.c0, q.c1 + 1).map((c) => c.label || c.name) : null;
      e.clipboardData.setData("text/plain", toTSV(head ? [head, ...rows] : rows));
      e.clipboardData.setData("text/html", toHTML(rows, head));
      // The same cells as JSON (an array of objects by column name) for an app that reads it; a paste here reads it back.
      const names = this.model.columns().slice(q.c0, q.c1 + 1).map((c) => c.name), objects = [];
      for (let r = q.r0; r <= q.r1; r++) objects.push(Object.fromEntries(names.map((n, j) => [n, this.model.cell(r, q.c0 + j).v ?? null])));
      e.clipboardData.setData("application/json", JSON.stringify(objects));
      this.announce(`${rows.length * (q.c1 - q.c0 + 1)} cells copied`);
      return;
    }
    // Rows that are not here yet are read first; the clipboard is written when they come.
    e?.preventDefault();
    this.matrix(withHead).then(({ rows, head }) => {
      const text = toTSV(head ? [head, ...rows] : rows);
      if (navigator.clipboard && window.isSecureContext) {
        const item = typeof ClipboardItem !== "undefined" ? new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([toHTML(rows, head)], { type: "text/html" }) }) : null;
        return item ? navigator.clipboard.write([item]) : navigator.clipboard.writeText(text);
      }
      if (!execCopyText(text)) throw new Error("Copy blocked by browser.");
    }).then(() => this.announce("Copied"), (err) => this.fail(err));
  },
  paste(e) {
    if (!this.canEdit()) return;
    e.preventDefault();
    const text = e.clipboardData?.getData("application/json") || e.clipboardData?.getData("text/plain") || "";
    this.pasteText(text);
  },
  /** The selection's rows as JSON, an array of objects by column name, on the clipboard. */
  async copyJSON() {
    const q = norm(this.sel.ranges[this.sel.ranges.length - 1]), cols = this.model.columns().slice(q.c0, q.c1 + 1);
    if ((q.r1 - q.r0 + 1) * cols.length > 500000) { this.announce("Select fewer than 500,000 cells to copy, or export the view."); return; }
    await this.model.rangeRows(q.r0, q.r1 - q.r0 + 1);
    const out = [];
    for (let r = q.r0; r <= q.r1; r++) out.push(Object.fromEntries(cols.map((c, j) => [c.name, this.model.cell(r, q.c0 + j).v ?? null])));
    const json = JSON.stringify(out, null, 2);
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(json); }
      else if (!execCopyText(json)) { throw new Error("Copy blocked by browser."); }
      this.announce(`${out.length} ${out.length === 1 ? "row" : "rows"} copied as JSON`);
    } catch (e) { this.fail(e); }
  },
  async pasteText(text) {
    const objects = jsonRows(text);
    if (objects) { await this.pasteObjects(objects); return; }
    let grid = parseTSV(text);
    if (!grid.length) return;
    const n = this.model.count(), cols = this.model.columns();
    const q = norm(this.sel.ranges[this.sel.ranges.length - 1]);
    // One value over a selection fills it; a block pastes at the active cell, and a selection that is a multiple of it repeats it.
    let r0 = this.sel.r, c0 = this.sel.c, h = grid.length, w = Math.max(...grid.map((r) => r.length));
    const selH = q.r1 - q.r0 + 1, selW = q.c1 - q.c0 + 1;
    if (selH % h === 0 && selW % w === 0 && selH * selW > 1) { r0 = q.r0; c0 = q.c0; h = selH; w = selW; }
    h = Math.min(h, n - r0); w = Math.min(w, cols.length - c0);
    if (h * w > CHANGES) { this.announce(`Paste fewer than ${CHANGES.toLocaleString("en")} cells at once.`); return; }
    await this.model.rangeRows(r0, h);
    const cells = [];
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
      const r = r0 + i, c = c0 + j;
      if (!this.editableCell(r, c)) continue;
      const row = grid[i % grid.length], v = row[j % row.length] ?? "";
      cells.push({ r, name: cols[c].name, value: v === "" && cols[c].type !== "text" ? null : v });
    }
    this.sel.ranges = [{ r0, c0, r1: r0 + h - 1, c1: c0 + w - 1 }];
    this.write(cells);
  },
  /** Rows of named values (a JSON paste) from the active row down: each value goes to the column of its name (or label). */
  async pasteObjects(objects) {
    const n = this.model.count(), cols = this.model.columns(), r0 = this.sel.r, h = Math.min(objects.length, n - r0);
    if (h * cols.length > CHANGES) { this.announce(`Paste fewer than ${CHANGES.toLocaleString("en")} cells at once.`); return; }
    await this.model.rangeRows(r0, h);
    const at = (k) => cols.findIndex((c) => c.name === k || c.label === k);
    const cells = [];
    let c0 = cols.length, c1 = 0;
    for (let i = 0; i < h; i++) for (const [k, v] of Object.entries(objects[i])) {
      const c = at(k);
      if (c < 0 || !this.editableCell(r0 + i, c)) continue;
      c0 = Math.min(c0, c); c1 = Math.max(c1, c);
      cells.push({ r: r0 + i, name: cols[c].name, value: v === null ? null : typeof v === "object" ? JSON.stringify(v) : wire(v) });
    }
    if (!cells.length) { this.announce("No column of the paste is editable here."); return; }
    this.sel.ranges = [{ r0, c0, r1: r0 + h - 1, c1 }];
    this.write(cells);
  },
  /** The order column of a view whose rows may be dragged to a new place: `data-order` names it, and the view is sorted by it only. */
  orderColumn() {
    const name = this.dataset.order, sort = this.state.spec.sort || [];
    if (!name || !this.canEdit() || !(this.model instanceof FlatModel) || sort.length !== 1 || sort[0].field !== name || sort[0].desc) return null;
    return this.meta.columns.some((c) => c.name === name && c.editable) ? name : null;
  },
  /** Rows LO..HI moved after row TO (or before it, upward): the order values of the rows between are dealt again (moveRows), one batch. */
  async reorder(lo, hi, to) {
    const name = this.orderColumn();
    if (!name) return;
    const a = Math.min(lo, to), b = Math.max(hi, to);
    if (b - a >= 2000) { this.announce("Move rows at most 2,000 rows away at once."); return; }
    await this.model.rangeRows(a, b - a + 1);
    const vals = [];
    for (let r = a; r <= b; r++) vals.push(this.model.value(r, name));
    const next = moveRows(vals, lo - a, hi - a, to - a);
    const cells = [];
    next.forEach((v, k) => { if (wire(v) !== wire(vals[k])) cells.push({ r: a + k, name, value: wire(v) }); });
    const m = hi - lo, top = to > hi ? to - m : to;
    this.sel = { ranges: [{ r0: top, c0: 0, r1: top + m, c1: this.model.columns().length - 1 }], r: top, c: 0 };
    await this.write(cells);
    this.announce(`${m + 1} ${m ? "rows" : "row"} moved`);
  },
  /** The fill handle dragged from FROM to TO: each column (or row) of FROM continues as a series (fillSeries). */
  async fill(from, to) {
    const cols = this.model.columns(), cells = [];
    await this.model.rangeRows(to.r0, to.r1 - to.r0 + 1);
    if (to.r0 !== from.r0 || to.r1 !== from.r1) {
      const down = to.r1 > from.r1;
      for (let c = from.c0; c <= from.c1; c++) {
        const col = cols[c];
        let seed = [];
        for (let r = from.r0; r <= from.r1; r++) seed.push(this.model.value(r, col.name));
        if (!down) seed = seed.reverse();
        const count = down ? to.r1 - from.r1 : from.r0 - to.r0;
        fillSeries(seed, count, col.type).forEach((v, k) => {
          const r = down ? from.r1 + 1 + k : from.r0 - 1 - k;
          if (this.editableCell(r, c)) cells.push({ r, name: col.name, value: wire(v) });
        });
      }
    } else {
      const right = to.c1 > from.c1;
      for (let r = from.r0; r <= from.r1; r++) {
        let seed = [];
        for (let c = from.c0; c <= from.c1; c++) seed.push(this.model.value(r, cols[c].name));
        if (!right) seed = seed.reverse();
        const count = right ? to.c1 - from.c1 : from.c0 - to.c0;
        const types = new Set(cols.slice(Math.min(to.c0, from.c0), Math.max(to.c1, from.c1) + 1).map((c) => c.type));
        fillSeries(seed, count, types.size === 1 ? [...types][0] : "text").forEach((v, k) => {
          const c = right ? from.c1 + 1 + k : from.c0 - 1 - k;
          if (this.editableCell(r, c)) cells.push({ r, name: cols[c].name, value: wire(v) });
        });
      }
    }
    this.sel.ranges = [{ ...to }];
    this.write(cells);
  },
  async addRow() {
    if (!this.meta?.writable || !this.hasAttribute("data-edit")) return;
    const cols = this.meta.columns.filter((c) => c.editable || (c.key && c.type !== "text"));
    const form = el("form", { class: "pop", style: "right:8px;top:44px", "aria-label": "Add a row" });
    const fields = [];
    for (const c of cols) {
      const input = this.fieldInput(c, null, true);
      fields.push({ c, input });
      form.append(el("label", {}, el("span", { text: c.label || c.name, style: "min-width:7rem" }), input));
    }
    form.append(el("div", { class: "row" }, el("button", { type: "submit", text: "Add" }), el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() })));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = fields.map(({ c, input }) => ({ name: c.name, value: valueOf(input) ?? undefined })).filter((cell) => cell.value !== undefined);
      try { await this.source.apply([{ op: "insert", row }]); this.error = null; this.closePop(); this.announce("Row added"); this.live(); } catch (err) { this.fail(err); }
    });
    this.openPop(form);
    form.querySelector("input")?.focus();
  },
  async removeRows() {
    const rows = new Set();
    for (const q of this.sel.ranges.map(norm)) for (let r = q.r0; r <= q.r1 && rows.size <= 10000; r++) rows.add(r);
    await this.model.rangeRows(Math.min(...rows), Math.max(...rows) - Math.min(...rows) + 1);
    const changes = [...rows].map((r) => this.model.rowKey(r)).filter(Boolean).map((key) => ({ op: "delete", key }));
    if (!changes.length || !confirm(`Delete ${changes.length} ${changes.length === 1 ? "row" : "rows"}?`)) return;
    try { await this.source.apply(changes); this.announce(`${changes.length} rows deleted`); this.live(); } catch (e) { this.fail(e); }
  },
  exportItems() {
    const server = { disabled: !this.dataset.src };
    return [
      "Export",
      ["CSV", () => this.exportAs({ format: "csv" })],
      ["Excel workbook", () => this.exportAs({ format: "xlsx" }), server],
      ["Excel workbook, read-only", () => this.exportAs({ format: "xlsx", protect: true }), server],
      ["Parquet", () => this.exportAs({ format: "parquet" }), server],
      ["PDF report", () => this.exportAs({ format: "pdf", title: this.viewName() }), server],
    ];
  },
  /** The File menu: the exports, saving the view as a file where the host keeps files, and an import of a file into the relation. */
  fileItems() {
    return [
      ...this.exportItems(),
      "-",
      ...(this.meta?.keeps ? [["Save to Drive…", () => this.savePop()]] : []),
      ["Import CSV or Excel…", () => this.importPop(), { disabled: !(this.meta?.writable && this.hasAttribute("data-edit")) }],
    ];
  },
  viewName() { return this.getAttribute("aria-label") || "View"; },
  /** The view (its filters, sort, columns and calculated columns, every row) as a file the database writes. */
  async exportAs(options) {
    try {
      const blob = await this.source.export({ spec: this.ask().spec, ...options });
      const a = el("a", { href: URL.createObjectURL(blob), download: this.viewName() + "." + options.format });
      this.root.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      this.announce(`Exported ${options.format.toUpperCase()}`);
    } catch (e) { this.fail(e); }
  },
  /** Saves the view as a file where the host keeps files (the Desk's Drive): the server streams it there, the rows never pass through the page. */
  savePop() {
    const name = el("input", { "aria-label": "File name", value: this.viewName(), required: true, style: "width:16rem" });
    const format = el("select", { "aria-label": "Format" }, ...[["xlsx", "Excel workbook"], ["csv", "CSV"], ["parquet", "Parquet"], ["pdf", "PDF report"]].map(([v, t]) => el("option", { value: v, text: t })));
    const protect = el("input", { type: "checkbox", "aria-label": "Read-only sheet" });
    const lock = el("label", { class: "row" }, protect, " Read-only sheet");
    format.addEventListener("change", () => { lock.hidden = format.value !== "xlsx"; });
    const err = el("p", { role: "alert", class: "err" });
    const go = el("button", { type: "submit", class: "pri", text: "Save" });
    const form = el("form", { class: "pop", "aria-label": "Save to Drive" }, el("h3", { text: "Save to Drive" }),
      el("label", { class: "field" }, el("span", { text: "Name" }), name), el("label", { class: "field" }, el("span", { text: "Format" }), format), lock,
      el("p", { class: "hint", text: "Saved in the Exports folder. The server writes every row of this view." }), err,
      el("div", { class: "row end" }, el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() }), go));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      go.disabled = true; go.textContent = "Saving…"; err.textContent = "";
      try {
        const kept = await this.source.save({ spec: this.ask().spec, format: format.value, protect: protect.checked, title: this.viewName(), save: name.value.trim() });
        this.closePop();
        this.announce(`Saved ${kept.rows.toLocaleString()} rows to ${kept.saved}`, true);
      } catch (ex) { err.textContent = ex?.message || String(ex); go.disabled = false; go.textContent = "Save"; }
    });
    this.dialogPop(form);
    name.select();
  },
  /** Imports a CSV or Excel file: the server previews its first rows (from the start of a CSV file) with the column each file column
   * fills, then the file itself goes up as the request body and its rows go in as they arrive. */
  importPop() {
    const file = el("input", { type: "file", accept: ".csv,.tsv,.txt,.gz,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "aria-label": "File" });
    const preview = el("div", { class: "preview" });
    const err = el("p", { role: "alert", class: "err" });
    const go = el("button", { type: "submit", class: "pri", text: "Import", disabled: true });
    const form = el("form", { class: "pop wide", "aria-label": "Import" }, el("h3", { text: "Import CSV or Excel" }),
      el("label", { class: "drop" }, file, el("span", { text: "Choose a file, or drop it here. Its first row names the columns." })), preview, err,
      el("div", { class: "row end" }, el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() }), go));
    let chosen = null, xlsx = false, picks = [];
    const read = async (f) => {
      err.textContent = ""; preview.replaceChildren(el("p", { class: "hint", text: `Reading ${f.name}…` })); go.disabled = true;
      chosen = f; xlsx = /\.xlsx$/i.test(f.name);
      try {
        // A preview needs only the start of a CSV file; a workbook is read whole.
        const got = await this.source.import({ dry: true }, xlsx ? f : f.slice(0, 4 << 20), f.name);
        const targets = this.meta.columns.filter((c) => c.editable || c.key);
        picks = got.columns.map((name) => el("select", { "aria-label": "Column" }, el("option", { value: "", text: "Skip" }),
          ...targets.map((c) => el("option", { value: c.name, text: c.label, selected: c.name === name }))));
        preview.replaceChildren(el("p", { class: "hint", text: "The first rows. Choose the column each file column fills." }),
          el("div", { class: "table" }, el("table", {},
            el("thead", {}, el("tr", {}, ...got.head.map((h) => el("th", { text: h }))), el("tr", {}, ...picks.map((p) => el("th", {}, p)))),
            el("tbody", {}, ...got.rows.map((r) => el("tr", {}, ...got.head.map((_, i) => el("td", { text: r[i] ?? "" }))))))));
        go.disabled = got.rows.length === 0; go.textContent = `Import ${f.name}`;
      } catch (ex) { preview.replaceChildren(); err.textContent = ex?.message || String(ex); }
    };
    file.addEventListener("change", () => file.files[0] && read(file.files[0]));
    form.addEventListener("dragover", (e) => { e.preventDefault(); form.classList.add("over"); });
    form.addEventListener("dragleave", () => form.classList.remove("over"));
    form.addEventListener("drop", (e) => { e.preventDefault(); form.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) read(f); });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!chosen) return;
      go.disabled = true; go.textContent = "Importing…";
      try {
        const done = await this.source.import({ columns: picks.map((p) => p.value) }, chosen, chosen.name);
        this.closePop();
        this.announce(`${done.applied.toLocaleString()} rows imported`, true);
        this.live();
      } catch (ex) { err.textContent = ex?.message || String(ex); go.disabled = false; go.textContent = "Import"; }
    });
    this.dialogPop(form);
    file.focus();
  },
});

// ---- menus, filters, totals, profiles and the bars ----

Object.assign(VokGrid.prototype, {
  openPop(pop, anchor) {
    this.closePop();
    this.pop = pop;
    this.root.append(pop);
    const host = this.getBoundingClientRect();
    if (anchor) {
      const b = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
      pop.style.left = Math.max(4, Math.min(b.left - host.left, host.width - pop.offsetWidth - 4)) + "px";
      const below = b.bottom + pop.offsetHeight + 8 <= window.innerHeight;
      const top = below || b.top - pop.offsetHeight - 4 < 4
        ? b.bottom - host.top + 4
        : b.top - host.top - pop.offsetHeight - 4;
      pop.style.top = Math.max(4, top) + "px";
    }
    const away = (e) => { if (!e.composedPath().includes(pop) && !e.composedPath().includes(anchor)) this.closePop(); };
    this.popAway = away;
    this.popTimer = setTimeout(() => {
      this.popTimer = 0;
      if (this.pop === pop && this.isConnected) document.addEventListener("pointerdown", away);
    }, 0);
    pop.addEventListener("keydown", (e) => {
      const items = [...pop.querySelectorAll("[role^=menuitem]:not([aria-disabled=true])")];
      const at = items.indexOf(this.root.activeElement);
      if (e.key === "Escape") { e.preventDefault(); this.closePop(); this.scroller.focus(); }
      else if (e.key === "ArrowDown" && items.length) { e.preventDefault(); items[(at + 1) % items.length].focus(); }
      else if (e.key === "ArrowUp" && items.length) { e.preventDefault(); items[(at - 1 + items.length) % items.length].focus(); }
    });
    return pop;
  },
  /** Opens FORM as a dialog in the middle of the grid. */
  dialogPop(form) {
    form.classList.add("dialog");
    form.setAttribute("role", "dialog");
    this.openPop(form);
    const host = this.getBoundingClientRect();
    form.style.left = Math.max(8, (host.width - form.offsetWidth) / 2) + "px";
    form.style.top = Math.max(8, Math.min(56, host.height - form.offsetHeight - 8)) + "px";
  },
  closePop() {
    if (this.popTimer) { clearTimeout(this.popTimer); this.popTimer = 0; }
    if (!this.pop) return;
    this.pop.remove();
    this.pop = null;
    if (this.popAway) { document.removeEventListener("pointerdown", this.popAway); this.popAway = null; }
  },
  /** A menu of ITEMS (`[label, action, { key, disabled, checked }]`, or "-") at the point X, Y of the stage. */
  menu(items, x, y, label) {
    const pop = el("div", { class: "pop", role: "menu", "aria-label": label || "Menu" });
    for (const it of items) {
      if (it === "-") { pop.append(el("hr")); continue; }
      if (typeof it === "string") { pop.append(el("h3", { text: it })); continue; }
      const [text, act, o = {}] = it;
      pop.append(el("button", {
        type: "button", role: o.checked === undefined ? "menuitem" : "menuitemradio", "aria-checked": o.checked === undefined ? undefined : String(!!o.checked),
        "aria-disabled": o.disabled ? "true" : undefined,
        onclick: () => { this.closePop(); this.scroller.focus({ preventScroll: true }); act(); },
      }, (o.checked ? "✓ " : o.checked === false ? "   " : "") + text, o.key ? el("span", { class: "kbd", text: o.key }) : null));
    }
    this.openPop(pop);
    const st = this.stage.getBoundingClientRect(), host = this.getBoundingClientRect();
    if (this.rtl) x = this.stage.clientWidth - x - pop.offsetWidth;
    pop.style.left = Math.max(4, Math.min(x + st.left - host.left, host.width - pop.offsetWidth - 4)) + "px";
    pop.style.top = Math.max(4, Math.min(y + st.top - host.top, host.height - pop.offsetHeight - 4)) + "px";
    pop.querySelector("[role^=menuitem]:not([aria-disabled=true])")?.focus();
  },
  context(e) {
    e.preventDefault();
    const [x, y] = this.point(e), h = this.hit(x, y);
    if (h.area === "head" && h.c >= 0) { this.columnMenu(h.c, x, y); return; }
    if (h.area === "body" && !this.sel.ranges.some((r) => inRange(norm(r), h.r, h.c))) {
      this.sel = { ranges: [{ r0: h.r, c0: h.c, r1: h.r, c1: h.c }], r: h.r, c: h.c };
      this.paint("marks");
    }
    if (h.area === "body" || h.area === "gutter") this.cellMenu(x, y);
  },
  cellMenu(x, y) {
    const g = this.geometry();
    if (x === undefined) { const c = this.sel.c; const at = this.place(g); x = at.xOf(c) + 20; y = at.yOf(this.sel.r + 1); }
    const col = this.model.columns()[this.sel.c], v = this.model.value(this.sel.r, col?.name);
    const edit = this.canEdit(), pivot = this.state.layout === "pivot";
    const flat = !pivot && v !== undefined, keyed = !pivot && !!this.model.rowKey(this.sel.r);
    this.menu([
      ["Copy", () => this.copy(null), { key: "Ctrl+C" }],
      ["Copy with headers", () => this.copy(null, true)],
      ["Copy as JSON", () => this.copyJSON()],
      ["Paste", () => (navigator.clipboard?.readText && window.isSecureContext ? navigator.clipboard.readText() : Promise.reject(new Error("Clipboard paste requires HTTPS or localhost."))).then((t) => this.pasteText(t), (err) => this.fail(err)), { key: "Ctrl+V", disabled: !edit }],
      ["Clear", () => this.clear(), { key: "Del", disabled: !edit }],
      ["Undo", () => this.undo(), { key: "Ctrl+Z", disabled: !this.history.done.length }],
      ["Redo", () => this.redo(), { key: "Ctrl+Shift+Z", disabled: !this.history.undone.length }],
      "-",
      ["Filter by this value", () => this.addFilter(col.name, v === null ? { op: "null" } : { op: "eq", values: [wire(v)] }), { disabled: !flat }],
      ["Exclude this value", () => this.addFilter(col.name, v === null ? { op: "notnull" } : { op: "out", values: [wire(v)] }), { disabled: !flat }],
      ["Chart the selection", () => this.chartSelection(), { disabled: pivot }],
      "-",
      ["Add a row", () => this.addRow(), { disabled: !edit }],
      ["Delete rows", () => this.removeRows(), { disabled: !edit }],
      ["Open record", () => this.openRecord((this.model.base || 0) + this.sel.r), { disabled: !(this.model instanceof FlatModel) }],
      ...(this.dataset.detail ? [["Open detail", () => this.openDetail(this.sel.r), { key: "Shift+Enter", disabled: !keyed }]] : []),
      ...(pivot ? [["Show the rows behind this cell", () => this.drill(this.sel.r, this.sel.c), { key: "Enter" }]] : []),
      ["Pin row to the top", () => this.pinRow(this.sel.r), { disabled: !keyed || this.state.layout !== "grid" }],
      ["Unpin all rows", () => { this.state.pinRows = []; this.keep(); this.loadPinned(); }, { disabled: !(this.state.pinRows || []).length }],
      "-",
      [this.noteAt(this.sel.r, col?.name) ? "Edit note…" : "Add a note…", () => this.notePop(), { key: "Shift+F2", disabled: !this.meta?.notes || !keyed }],
      ["History of changes…", () => this.historyPop({ getBoundingClientRect: () => this.stage.getBoundingClientRect() })],
      ...this.exportItems(),
    ], x, y, "Cell menu");
  },
  /** Asks the notes of the rows R, a window of a view whose host keeps notes, and draws their corners once they come. */
  readNotes(r) {
    if (!this.meta?.notes) return;
    const at = this.meta.columns.filter((c) => c.key).map((c) => r.names.indexOf(c.name));
    if (!at.length || at.some((k) => k < 0) || !r.rows.length) return;
    this.source.notes(r.rows.map((row) => at.map((k) => wire(row[k])))).then((got) => {
      for (const n of got.notes) this.notes.set(noteOf(n.key, n.field), n);
      bounded(this.notes);
      if (got.notes.length) this.paint();
    }, () => {});
  },
  /** The note on the cell of line I and the column FIELD, if it has one. */
  noteAt(i, field) {
    const key = this.notes.size && field ? this.model.rowKey(i) : null;
    return key ? this.notes.get(noteOf(key, field)) : undefined;
  },
  /** Writes, changes or removes the note on the active cell; the host keeps it, with who wrote it and when. */
  notePop() {
    const col = this.model.columns()[this.sel.c], key = this.model.rowKey(this.sel.r);
    if (!this.meta?.notes || !key || !col) return;
    const had = this.notes.get(noteOf(key, col.name));
    const body = el("textarea", { "aria-label": "Note", rows: "4", maxlength: "10000", style: "width:22rem", text: had?.body || "" });
    const err = el("p", { role: "alert", class: "err" });
    const go = el("button", { type: "submit", class: "pri", text: "Save" });
    const keep = async (text) => {
      go.disabled = true; err.textContent = "";
      try {
        const n = await this.source.note(key, col.name, text);
        if (n.body) this.notes.set(noteOf(key, col.name), n); else this.notes.delete(noteOf(key, col.name));
        this.closePop(); this.paint(); this.scroller.focus();
        this.announce(n.body ? "Note saved" : "Note removed");
      } catch (ex) { err.textContent = ex?.message || String(ex); go.disabled = false; }
    };
    const form = el("form", { class: "pop", "aria-label": "Note" }, el("h3", { text: `Note on ${col.label || col.name}` }), body,
      ...(had ? [el("p", { class: "hint", text: `${had.author || "Someone"}, ${new Date(had.at).toLocaleString()}` })] : []), err,
      el("div", { class: "row end" }, ...(had ? [el("button", { type: "button", text: "Remove", onclick: () => keep("") })] : []),
        el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() }), go));
    form.addEventListener("submit", (e) => { e.preventDefault(); keep(body.value.trim()); });
    this.dialogPop(form);
    body.focus();
  },
  columnMenu(c, x, y) {
    if (this.state.layout === "pivot") { this.pivotMenu(c, x, y); return; }
    const col = this.model.columns()[c];
    this.menu(this.columnItems(c, x, y), x, y, `Column ${col.label || col.name}`);
  },
  /** The items of the menu of the column C (its pops open at X, Y of the stage): the column menu and the palette run the same ones. */
  columnItems(c, x, y) {
    const col = this.model.columns()[c], name = col.name, s = this.state;
    const calc = (s.spec.computed || []).find((q) => q.name === name);
    const sorted = (s.spec.sort || []).find((q) => q.field === name);
    const grouped = (s.spec.groups || []).includes(name);
    const total = s.totals[name];
    const numeric = NUMERIC.has(col.type);
    const rules = s.rules[name] || [];
    return [
      col.label || name,
      ["Sort ascending", () => this.setSpec({ sort: [{ field: name, desc: false }] }, true), { checked: sorted ? !sorted.desc : false }],
      ["Sort descending", () => this.setSpec({ sort: [{ field: name, desc: true }] }, true), { checked: sorted ? !!sorted.desc : false }],
      ["Clear sort", () => this.setSpec({ sort: (s.spec.sort || []).filter((q) => q.field !== name) }, true), { disabled: !sorted }],
      "-",
      ["Filter…", () => this.filterPop(c, x, y)],
      ["Advanced filter…", () => this.wherePop(x, y), { checked: (s.spec.where || "") !== "" ? true : undefined }],
      ["Clear filter", () => this.setSpec({ filters: (s.spec.filters || []).filter((f) => f.field !== name) }), { disabled: !(s.spec.filters || []).some((f) => f.field === name) }],
      ["Profile…", () => this.profilePop(c, x, y)],
      "-",
      [grouped ? "Ungroup" : "Group by this column", () => (grouped ? this.ungroup(name) : this.groupBy(name))],
      ...(TEMPORAL.has(col.type) && col.type !== "clock" ? ["year", "quarter", "month", "day"].map((unit) => [`Group by ${unit}`, () => this.groupByPeriod(name, unit)]) : []),
      ["Pivot by this column", () => { s.spec.pivot = [...(s.spec.pivot || []).filter((p) => p !== name), name]; if (!s.spec.groups.length) s.spec.groups = [this.columnsOf().find((q) => q.name !== name)?.name].filter(Boolean); this.setLayout("pivot"); }],
      ["Chart this column", () => { s.chart = { ...s.chart, x: name, kind: numeric ? "histogram" : "bar" }; this.setLayout("chart"); }],
      "Total",
      ...["none", ...AGGS].filter((a) => numeric || ["none", "count", "distinct", "min", "max"].includes(a)).map((a) => [a === "none" ? "No total" : a, () => {
        if (a === "none") delete s.totals[name]; else s.totals[name] = a;
        this.keep(); this.loadTotals(); this.fit();
      }, { checked: a === "none" ? !total : total === a }]),
      ...(numeric ? ["Format",
        ["Data bars", () => this.setRules(name, [...rules.filter((r) => r.kind !== "bar"), { kind: "bar" }]), { checked: rules.some((r) => r.kind === "bar") }],
        ["Color scale", () => this.setRules(name, [...rules.filter((r) => r.kind !== "scale"), { kind: "scale" }]), { checked: rules.some((r) => r.kind === "scale") }],
        ["Highlight values…", () => this.rulePop(name, x, y)],
        ["Clear formats", () => this.setRules(name, []), { disabled: !rules.length }]] : ["Format", ["Highlight values…", () => this.rulePop(name, x, y)],
        ["Show as sparkline", () => this.setFormat(name, s.formats?.[name]?.spark ? null : { spark: true }), { checked: !!s.formats?.[name]?.spark }],
        ["Clear formats", () => { this.setRules(name, []); this.setFormat(name, null); }, { disabled: !rules.length && !s.formats?.[name] }]]),
      ["Merge repeated values", () => { s.merge = { ...s.merge, [name]: !s.merge?.[name] }; this.keep(); this.paint(); }, { checked: !!s.merge?.[name] }],
      "-",
      [c < s.pinned ? "Unpin" : "Pin to the left", () => { s.pinned = c < s.pinned ? c : c + 1; this.changed(true); }],
      ["Autosize", () => this.autosize(c)],
      ["Rename header…", () => this.namePop("Header label", s.labels?.[name] || col.label || name, (t) => { s.labels = { ...s.labels }; if (t && t !== name) s.labels[name] = t; else delete s.labels[name]; this.changed(true); }, x, y)],
      ["Header band…", () => this.namePop("Band over this column (the same band joins neighbors)", s.bands?.[name] || "", (t) => { s.bands = { ...s.bands }; if (t) s.bands[name] = t; else delete s.bands[name]; this.changed(true); }, x, y)],
      ["Hide column", () => { s.hidden = [...s.hidden, name]; this.changed(true); }],
      "-",
      ["Add calculated column…", () => this.calcPop(null, x, y)],
      ...(calc ? [["Edit calculation…", () => this.calcPop(calc, x, y)], ["Remove calculated column", () => this.setCalc(calc, null)]] : []),
    ];
  },
  /** Every command of the grid by name (Ctrl+K or ⌘K): the layouts, the toolbar, the File menu and each column's menu, which a few
   * letters narrow. It runs the menus' own items, so a command has one definition. */
  palette() {
    const items = [], tools = this.layoutPick;
    const add = (group, list) => { for (const it of list) if (Array.isArray(it) && !it[2]?.disabled) items.push({ text: group ? `${group} › ${it[0]}` : it[0], act: it[1] }); };
    add("", LAYOUTS.map((l) => [`Show as ${l}`, () => this.setLayout(l), { disabled: l === this.state.layout }]));
    add("", [
      ["Add a row", () => this.addRow(), { disabled: this.addBtn.hidden }], ["Undo", () => this.undo(), { disabled: this.undoBtn.disabled }],
      ["Redo", () => this.redo(), { disabled: this.redoBtn.disabled }], ["Search rows", () => this.search.focus()],
      ["Filter row", () => { this.state.filterRow = !this.state.filterRow; this.changed(); }], ["History of changes", () => this.historyPop(tools)],
      ["Show or hide columns", () => this.columnsMenu(tools)], ["Row height", () => this.densityMenu(tools)], ["Add a measure", () => this.measurePop(tools)],
    ]);
    add("File", this.fileItems());
    if (this.model && this.state.layout === "grid") this.model.columns().forEach((col, c) => add(col.label || col.name, this.columnItems(c, 24, 24)));
    const input = el("input", { type: "search", placeholder: "Type a command or a column", "aria-label": "Command", autocomplete: "off", spellcheck: "false" });
    const list = el("div", { class: "commands", role: "listbox", "aria-label": "Commands" });
    let shown = [], at = 0;
    const run = (it) => { this.closePop(); this.scroller.focus({ preventScroll: true }); it.act(); };
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      shown = items.map((it) => ({ it, s: fuzzy(q, it.text.toLowerCase()) })).filter((m) => m.s >= 0).sort((a, b) => a.s - b.s).slice(0, 80).map((m) => m.it);
      at = Math.min(at, Math.max(0, shown.length - 1));
      list.replaceChildren(...(shown.length ? shown.map((it, k) => el("div", { role: "option", "aria-selected": String(k === at), onpointerdown: (e) => { e.preventDefault(); run(it); }, text: it.text }))
        : [el("p", { class: "empty", text: "No command has this name." })]));
      list.children[at]?.scrollIntoView?.({ block: "nearest" });
    };
    input.addEventListener("input", () => { at = 0; draw(); });
    input.addEventListener("keydown", (e) => {
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && shown.length) { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; draw(); }
      else if (e.key === "Enter" && shown[at]) { e.preventDefault(); run(shown[at]); }
    });
    this.dialogPop(el("div", { class: "pop palette" }, input, list));
    draw();
    input.focus();
  },
  /** A pivot measure column: how it shows its values (as they are, a share of its row, column or the total, a running total or a rank). */
  pivotMenu(c, x, y) {
    const col = this.model.columns()[c];
    if (!col) return;
    const show = this.state.pivotShow || {};
    const set = (as) => { const next = { ...show }; if (as) next[col.k] = as; else delete next[col.k]; this.state.pivotShow = next; this.changed(true); };
    const trend = ["Trend", ["Show a trend column", () => { this.state.pivotTrend = !this.state.pivotTrend; this.changed(true); }, { checked: !!this.state.pivotTrend, disabled: !(this.state.spec.pivot || []).length }]];
    if (col.k === undefined) { this.menu(trend, x, y, `Column ${col.label || col.name}`); return; }
    const by = this.state.pivotSort;
    const sort = (next) => { this.state.pivotSort = next; this.changed(true); };
    const mine = by && by.k === col.k;
    this.menu(["Show values as", ["As they are", () => set(null), { checked: !show[col.k] }],
      ...Object.entries(SHOW_AS).map(([as, label]) => [label, () => set(as), { checked: show[col.k] === as }]),
      "Sort rows", ["By this measure, largest first", () => sort({ k: col.k, desc: true, top: by?.top || 0 }), { checked: mine && by.desc }],
      ["By this measure, smallest first", () => sort({ k: col.k, desc: false, top: by?.top || 0 }), { checked: mine && !by.desc }],
      ["Keep the top N of each group…", () => this.namePop("Rows to keep in each group (0 keeps all)", String(by?.top || ""), (t) => sort({ k: col.k, desc: mine ? by.desc : true, top: Math.max(0, parseInt(t, 10) || 0) }), x, y)],
      ["By the groups' values", () => sort(null), { checked: !by }], ...trend], x, y, `Measure ${col.label}`);
  },
  /** The rows behind the pivot cell at line R, column C (its groups' and pivot columns' values under the view's filters), in a drawer. */
  drill(r, c) {
    const m = this.model;
    if (!(m instanceof PivotModel) || !m.lines?.[r]) return;
    const line = m.lines[r], col = m.cols[c], prefix = line.kind === "row" ? line.rv : line.prefix;
    const eq = (field, v) => (v === null ? { field, op: "null" } : { field, op: "eq", values: [wire(v)] });
    const cv = col?.cv || [];
    const filters = [...this.ask().spec.filters, ...prefix.map((v, k) => eq(m.groups[k], v)), ...cv.map((v, k) => eq(m.pivot[k], v))];
    const title = [...prefix, ...cv].map((v) => (v === null ? "(empty)" : display(v, "text"))).join(" · ") || "All rows";
    this.drawer(title, { provided: this.source, spec: { ...this.state.spec, filters, groups: [], pivot: [], measures: [] } });
  },
  /** The detail rows of the row R: `data-detail` is "SRC FIELD=COLUMN[,FIELD=COLUMN]", the detail view and how its fields match this
   * row's columns (an order's lines by its id). */
  async openDetail(r) {
    const [src, ...rest] = (this.dataset.detail || "").trim().split(/\s+/);
    const pairs = rest.join(",").split(",").filter(Boolean).map((p) => p.split("="));
    if (!src || !pairs.length) return;
    const row = await this.rowOf(r, pairs.map(([, column]) => column));
    if (!row) { this.announce("This row has no key."); return; }
    const filters = pairs.map(([field, column]) => (row[column] === null ? { field, op: "null" } : { field, op: "eq", values: [wire(row[column])] }));
    this.drawer(pairs.map(([, column]) => `${column} ${display(row[column], "text")}`).join(" · "), { src, spec: { filters } });
  },
  /** The values of NAMES in the row R of a flat view: those on the screen, else the row asked again by its key. */
  async rowOf(r, names) {
    const known = names.map((n) => this.model.value(r, n));
    if (known.every((v) => v !== undefined)) return Object.fromEntries(names.map((n, k) => [n, known[k]]));
    const key = this.model.rowKey(r), keys = this.model.keys || [];
    if (!key) return null;
    const res = await this.source.rows({ spec: { fields: names, computed: this.state.spec.computed, filters: keys.map((k, j) => ({ field: k, op: "eq", values: [key[j]] })) }, from: 0, count: 1 });
    return res.rows[0] ? Object.fromEntries(res.names.map((n, j) => [n, res.rows[0][j]])) : null;
  },
  /** A side drawer over the stage with a second grid: the rows behind a pivot cell, or the detail rows of a row. Escape closes it. */
  drawer(title, { src, provided, spec }) {
    this.drawerEl?.remove();
    const grid = document.createElement("vok-grid");
    grid.setAttribute("data-transient", "");
    grid.setAttribute("aria-label", title);
    if (src) grid.setAttribute("data-src", src);
    if (provided) grid.provided = provided;
    if (this.hasAttribute("data-edit")) grid.setAttribute("data-edit", "");
    grid.dataset.spec = JSON.stringify({ layout: "grid", spec });
    grid.style.setProperty("--vok-grid-height", Math.max(160, this.stage.clientHeight - 140) + "px");
    const close = () => { this.drawerEl?.remove(); this.drawerEl = null; this.scroller.focus({ preventScroll: true }); };
    const aside = el("aside", { class: "drawer", role: "dialog", "aria-label": title, onkeydown: (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } } },
      el("header", {}, el("b", { text: title }), el("button", { type: "button", "aria-label": "Close", text: "×", onclick: close })), grid);
    this.stage.append(aside);
    this.drawerEl = aside;
    aside.querySelector("button").focus();
  },
  /** Pin the row R to the top: kept by its key, asked again on each load, shown whatever the filters and the scroll. */
  pinRow(r) {
    const key = this.model.rowKey(r), keys = this.model.keys || [];
    if (!key) return;
    const pins = (this.state.pinRows || []).filter((p) => JSON.stringify(p.key) !== JSON.stringify(key));
    this.state.pinRows = [...pins, { keys, key }].slice(-8);
    this.keep();
    this.loadPinned();
  },
  async loadPinned() {
    const pins = this.state.pinRows || [];
    if (!pins.length || this.state.layout !== "grid" || !this.cols) { if (this.pinnedRows?.length) { this.pinnedRows = []; this.fit(); } return; }
    const names = this.cols.map((c) => c.name);
    try {
      const got = await Promise.all(pins.map(async (p) => {
        const filters = p.keys.map((k, j) => (p.key[j] === null ? { field: k, op: "null" } : { field: k, op: "eq", values: [p.key[j]] }));
        const r = await this.source.rows({ spec: { fields: names, computed: this.state.spec.computed, filters }, from: 0, count: 1 });
        return r.rows[0] ? Object.fromEntries(r.names.map((n, j) => [n, r.rows[0][j]])) : null;
      }));
      this.pinnedRows = got.filter(Boolean);
    } catch (e) { this.pinnedRows = []; this.fail(e); }
    this.fit();
  },
  setFormat(name, format) {
    const next = { ...(this.state.formats || {}) };
    if (format) next[name] = format; else delete next[name];
    this.state.formats = next;
    this.keep();
    this.paint();
  },
  /** A column grouped by the period (year, quarter, month or day) of its time: a calculated column PERIOD(column, unit), grouped. */
  async groupByPeriod(name, unit) {
    const calc = `${name} ${unit}`;
    try {
      if (!(this.state.spec.computed || []).some((q) => q.name === calc)) await this.setCalc(null, { name: calc, expr: `PERIOD([${name}], '${unit}')` });
      this.groupBy(calc);
    } catch (e) { this.fail(e); }
  },
  /** A one-line form: TITLE, the text VALUE, SET with the new text (empty clears). */
  namePop(title, value, set, x, y) {
    const input = el("input", { "aria-label": title, value, maxlength: "80" });
    const form = el("form", { class: "pop", "aria-label": title }, el("h3", { text: title }), el("div", { class: "row" }, input),
      el("div", { class: "row" }, el("button", { type: "submit", text: "Save" }), el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() })));
    form.addEventListener("submit", (e) => { e.preventDefault(); this.closePop(); set(input.value.trim()); });
    this.menuAt(form, x, y);
    input.select();
  },
  /** The advanced filter: a condition in the expression language over the columns (Spec.where), checked by the view before it is kept. */
  wherePop(x, y) {
    const expr = el("textarea", { class: "expr ui-grid-expr", "aria-label": "Condition", rows: "3", spellcheck: "false", placeholder: "amount > 100 and (region = 'EU' or ISBLANK(owner))" });
    expr.value = this.state.spec.where || "";
    const err = el("p", { class: "err", role: "alert" });
    const form = el("form", { class: "pop", "aria-label": "Advanced filter" }, el("h3", { text: "Rows where" }), el("div", { class: "row" }, expr),
      el("p", { class: "hint", text: EXPR_HELP }), err,
      el("div", { class: "row" }, el("button", { type: "submit", text: "Apply" }),
        el("button", { type: "button", text: "Clear", onclick: () => { this.closePop(); this.setSpec({ where: "" }); } }),
        el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() })));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const where = expr.value.trim();
      try { await this.source.describe({ ...this.ask().spec, where }); this.closePop(); this.setSpec({ where }); } catch (ex) { err.textContent = ex?.message || String(ex); }
    });
    this.menuAt(form, x, y);
    expr.focus();
  },
  /** The changes of this session, newest first: each batch with its time and cells, and a revert (refused when a cell changed since). */
  historyPop(anchor) {
    const line = (ch) => (ch.op === "insert" ? "Row added" : ch.op === "delete" ? "Row deleted" : `${ch.name}: ${ch.before ?? "∅"} → ${ch.value ?? "∅"}`);
    const done = this.history?.done || [];
    const entry = (changes) => el("div", { class: "hist" },
      el("div", { class: "row" }, el("b", { text: `${changes.length} ${changes.length === 1 ? "change" : "changes"}` }), el("span", { class: "n", text: changes.when ? new Date(changes.when).toLocaleTimeString() : "" }),
        el("button", { type: "button", text: "Revert", disabled: changes.some((ch) => (ch.op || "set") !== "set"), onclick: async () => {
          try { await this.source.apply(invert(changes)); this.history.done = this.history.done.filter((c) => c !== changes); this.announce("Reverted"); this.error = null; } catch (e) { this.fail(e); }
          this.closePop(); this.refresh(); this.panelReload?.();
        } })),
      ...changes.slice(0, 6).map((ch) => el("small", { text: line(ch) })), changes.length > 6 ? el("small", { text: `and ${changes.length - 6} more` }) : null);
    const pop = el("div", { class: "pop hist-pop", role: "dialog", "aria-label": "History of changes" }, el("h3", { text: "Changes in this session" }),
      ...(done.length ? [...done].reverse().slice(0, 50).map(entry) : [el("p", { class: "empty", text: "No changes yet." })]));
    this.openPop(pop, anchor);
  },
  /** Add (WAS null), change or remove (NOW null) a calculated column; the view checks the expression before the grid keeps it. */
  async setCalc(was, now) {
    const list = (this.state.spec.computed || []).filter((q) => q !== was);
    if (now) list.splice(was ? (this.state.spec.computed || []).indexOf(was) : list.length, 0, now);
    await this.source.describe({ ...this.ask().spec, computed: list });
    if (was && (!now || now.name !== was.name)) {
      const gone = (n) => n !== was.name;
      const sp = this.state.spec;
      this.state.spec = { ...sp, sort: (sp.sort || []).filter((q) => gone(q.field)), filters: (sp.filters || []).filter((q) => gone(q.field)), groups: (sp.groups || []).filter(gone), pivot: (sp.pivot || []).filter(gone), measures: (sp.measures || []).filter((m) => gone(m.field)) };
    }
    this.setSpec({ computed: list }, true);
    this.announce(now ? `Column ${now.name} calculated` : "Calculated column removed");
  },
  calcPop(was, x, y) {
    const name = el("input", { name: "name", "aria-label": "Name", placeholder: "Name", required: true, maxlength: "64", value: was?.name || "" });
    const expr = el("textarea", { class: "expr ui-grid-expr", name: "expr", "aria-label": "Expression", rows: "3", required: true, spellcheck: "false", placeholder: "price * quantity" });
    expr.value = was?.expr || "";
    const err = el("p", { class: "err", role: "alert" });
    const cols = el("p", { class: "hint", text: EXPR_HELP });
    const form = el("form", { class: "pop", "aria-label": was ? "Edit calculated column" : "Add calculated column" },
      el("h3", { text: was ? "Edit calculated column" : "Add calculated column" }), el("div", { class: "row" }, name), el("div", { class: "row" }, expr), cols, err,
      el("div", { class: "row" }, el("button", { type: "submit", text: was ? "Save" : "Add" }), el("button", { type: "button", text: "Cancel", onclick: () => this.closePop() })));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await this.setCalc(was, { name: name.value.trim(), expr: expr.value }); this.closePop(); } catch (ex) { err.textContent = ex?.message || String(ex); }
    });
    this.menuAt(form, x, y);
    name.focus();
  },
  setRules(name, rules) {
    this.state.rules = { ...this.state.rules, [name]: rules };
    this.keep();
    this.loadProfiles(true);
    this.paint();
  },
  rulePop(name, x, y) {
    const op = el("select", {}, ...[["gt", ">"], ["ge", "≥"], ["lt", "<"], ["le", "≤"], ["eq", "="], ["ne", "≠"], ["contains", "contains"], ["null", "is empty"]].map(([v, t]) => el("option", { value: v, text: t })));
    const value = el("input", { "aria-label": "Value" }), fill = el("input", { type: "color", value: "#ffe08a", "aria-label": "Fill" });
    const form = el("form", { class: "pop", "aria-label": "Highlight values" },
      el("h3", { text: "Highlight cells where the value" }), el("div", { class: "row" }, op, value), el("div", { class: "row" }, el("span", { text: "Fill" }), fill),
      el("div", { class: "row" }, el("button", { type: "submit", text: "Apply" })));
    form.addEventListener("submit", (e) => { e.preventDefault(); this.setRules(name, [...(this.state.rules[name] || []), { kind: "when", op: op.value, value: value.value, fill: fill.value }]); this.closePop(); });
    this.menuAt(form, x, y);
    value.focus();
  },
  menuAt(pop, x, y) {
    this.openPop(pop);
    const st = this.stage.getBoundingClientRect(), host = this.getBoundingClientRect();
    if (this.rtl) x = this.stage.clientWidth - x - pop.offsetWidth;
    pop.style.left = Math.max(4, Math.min(x + st.left - host.left, host.width - pop.offsetWidth - 4)) + "px";
    pop.style.top = Math.max(4, y + st.top - host.top) + "px";
  },
  addFilter(name, f) { this.setSpec({ filters: [...(this.state.spec.filters || []).filter((q) => q.field !== name || q.by === "row"), { field: name, ...f }] }); },
  groupBy(name) {
    const groups = this.state.spec.groups || [];
    if (groups.includes(name)) return;
    this.state.expanded = [];
    this.setSpec({ groups: [...groups, name] });
  },
  ungroup(name) { this.state.expanded = []; this.setSpec({ groups: (this.state.spec.groups || []).filter((g) => g !== name) }); },
  /** The set filter of a column: its values with their counts (the database's, under the other filters), a search among them, and a
   * condition; OK keeps the checked values, or the condition. */
  async filterPop(c, x, y) {
    const col = this.model.columns()[c], name = col.name;
    const current = (this.state.spec.filters || []).find((f) => f.field === name && f.by !== "row");
    const list = el("div", { role: "group", "aria-label": "Values", style: "max-height:16rem;overflow:auto" });
    const find = el("input", { type: "search", placeholder: "Search values", "aria-label": "Search values" });
    const op = el("select", { "aria-label": "Condition" }, ...OPS.map(([v, t]) => el("option", { value: v, text: t })));
    // A date, time or number column takes its values in a picker of its kind.
    const kind = col.type === "date" ? "date" : col.type === "time" ? "datetime-local" : col.type === "clock" ? "time" : NUMERIC.has(col.type) ? "number" : "text";
    const a = el("input", { "aria-label": "Value", type: kind, step: "any" }), b = el("input", { "aria-label": "Second value", type: kind, step: "any", hidden: true });
    op.value = current && !["in", "out"].includes(current.op) ? current.op : NUMERIC.has(col.type) || TEMPORAL.has(col.type) ? (TEMPORAL.has(col.type) ? "between" : "gt") : "contains";
    if (current && !["in", "out"].includes(current.op)) { a.value = toInput(current.values?.[0] ?? "", kind); b.value = toInput(current.values?.[1] ?? "", kind); }
    // A number column with a profile has a range: two sliders between its least and greatest value set a between condition.
    const st = NUMERIC.has(col.type) ? this.stats(col) : null;
    let range = null;
    if (st && st.max > st.min) {
      const step = col.type === "int" ? "1" : String((st.max - st.min) / 200);
      const lo = el("input", { type: "range", "aria-label": "Least", min: String(st.min), max: String(st.max), step, value: a.value && op.value === "between" ? a.value : String(st.min) });
      const hi = el("input", { type: "range", "aria-label": "Greatest", min: String(st.min), max: String(st.max), step, value: b.value && op.value === "between" ? b.value : String(st.max) });
      const slide = () => { const x = Math.min(+lo.value, +hi.value), y = Math.max(+lo.value, +hi.value); op.value = "between"; a.value = String(x); b.value = String(y); op.onchange(); };
      lo.oninput = slide; hi.oninput = slide;
      range = el("div", { class: "row", style: "flex-direction:column;align-items:stretch" }, lo, hi);
    }
    op.onchange = () => { b.hidden = op.value !== "between"; a.hidden = ["null", "notnull"].includes(op.value); };
    op.onchange();
    let checked = null, shown = [];
    const load = async () => {
      try {
        const r = await this.source.values({ ...this.ask(), field: name, like: find.value, count: 500 });
        shown = r.rows;
        if (!checked) {
          checked = new Set(current?.op === "in" ? current.values : current?.op === "out" ? shown.map((v) => (v[0] === null ? "\u0000" : wire(v[0]))).filter((v) => !current.values.includes(v)) : shown.map((v) => (v[0] === null ? "\u0000" : wire(v[0]))));
        }
        list.replaceChildren(...shown.map(([v, n]) => {
          const id = v === null ? "\u0000" : wire(v);
          const box = el("input", { type: "checkbox", checked: checked.has(id), onchange: () => (box.checked ? checked.add(id) : checked.delete(id)) });
          return el("label", {}, box, el("span", { text: v === null ? "(empty)" : display(v, col.type) }), el("span", { class: "n", text: fmtN(n) }));
        }));
      } catch (e) { list.replaceChildren(el("p", { text: e.message })); }
    };
    find.oninput = () => this.debounce("values", 200, load);
    const all = el("label", {}, el("input", { type: "checkbox", checked: true, onchange: (e) => { for (const [v] of shown) { const id = v === null ? "\u0000" : wire(v); if (e.target.checked) checked.add(id); else checked.delete(id); } load(); } }), el("b", { text: "Select all" }));
    const form = el("form", { class: "pop", "aria-label": `Filter ${col.label || name}`, style: "width:20rem" },
      el("h3", { text: "Condition" }), el("div", { class: "row" }, op, a, b), range,
      el("h3", { text: "Values" }), el("div", { class: "row" }, find), all, list,
      el("div", { class: "row" }, el("button", { type: "submit", text: "Apply" }), el("button", { type: "button", text: "Clear", onclick: () => { this.closePop(); this.setSpec({ filters: (this.state.spec.filters || []).filter((f) => f.field !== name || f.by === "row") }); } }),
        el("button", { type: "button", text: "Advanced…", onclick: () => this.wherePop(x, y) })));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.closePop();
      const others = (this.state.spec.filters || []).filter((f) => f.field !== name || f.by === "row");
      const conditioned = ["null", "notnull"].includes(op.value) || a.value !== "";
      const ids = shown.map(([v]) => (v === null ? "\u0000" : wire(v)));
      const allChecked = ids.every((id) => checked.has(id)) && !find.value;
      let f = null;
      const w = (i) => fromInput(i.value, kind) ?? "";
      if (conditioned) f = { field: name, op: op.value, values: op.value === "between" ? [w(a), w(b)] : ["null", "notnull"].includes(op.value) ? [] : [w(a)] };
      else if (!allChecked) f = shown.length >= 500 && checked.size > ids.length / 2 ? { field: name, op: "out", values: ids.filter((id) => !checked.has(id)) } : { field: name, op: "in", values: [...checked] };
      this.setSpec({ filters: f ? [...others, f] : others });
    });
    this.menuAt(form, x, y);
    load();
    find.focus();
  },
  async profilePop(c, x, y) {
    const col = this.model.columns()[c];
    const pop = el("div", { class: "pop", role: "dialog", "aria-label": `Profile of ${col.label || col.name}`, style: "width:20rem" }, el("p", { text: "Loading…" }));
    this.menuAt(pop, x, y);
    try {
      const [p] = await this.source.profile({ ...this.ask(), columns: [col.name] });
      this.profiles.set(col.name, p);
      const most = Math.max(1, ...p.bars.map((b) => b.count));
      const barLabel = (b) => (p.lo !== undefined ? display(asType(p.lo + ((p.hi - p.lo) / 24) * Number(b.label), NUMERIC.has(col.type) ? "float" : col.type), NUMERIC.has(col.type) ? "float" : col.type) : b.label === "\u0000" ? "(empty)" : b.label);
      pop.replaceChildren(
        el("h3", { text: col.label || col.name }),
        ...[["Values", fmtN(p.count)], ["Empty", fmtN(p.nulls)], ["Distinct", fmtN(p.distinct)], ["Least", p.min], ["Greatest", p.max], ...(p.mean !== undefined ? [["Mean", fmtN(p.mean)]] : [])]
          .map(([k, v]) => el("div", { class: "row" }, el("span", { text: k }), el("span", { class: "n", text: v }))),
        el("h3", { text: p.lo !== undefined ? "Distribution" : "Most frequent" }),
        ...p.bars.map((b) => el("div", { class: "row", style: "gap:8px" },
          el("span", { text: barLabel(b), style: "flex:0 0 7rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" }),
          el("span", { style: `flex:none;height:10px;width:${Math.round((b.count / most) * 9)}rem;background:var(--g-accent);opacity:.45;border-radius:2px` }),
          el("span", { class: "n", text: fmtN(b.count) }))));
      this.paint();
    } catch (e) { pop.replaceChildren(el("p", { text: e.message })); }
  },
  headTip(c, x) {
    this.tip?.remove();
    const col = this.model.columns()[c], p = this.profiles.get(col.name);
    const lines = [`${col.label || col.name} · ${col.type}${col.key ? " · key" : ""}${col.editable && this.canEdit() ? " · editable" : ""}`];
    if (p) lines.push(`${fmtN(p.count)} values · ${fmtN(p.nulls)} empty · ${fmtN(p.distinct)} distinct`, `${p.min} … ${p.max}${p.mean !== undefined ? ` · mean ${fmtN(p.mean)}` : ""}`);
    lines.push("Click to sort · Shift+click adds · drag to move · right-click for more");
    this.tip = el("div", { class: "tip", role: "tooltip", text: lines.join("\n") });
    this.root.append(this.tip);
    const st = this.stage.getBoundingClientRect(), host = this.getBoundingClientRect();
    this.tip.style.left = Math.max(4, Math.min((this.rtl ? this.stage.clientWidth - x - this.tip.offsetWidth : x) + st.left - host.left, host.width - this.tip.offsetWidth - 4)) + "px";
    this.tip.style.top = st.top - host.top + this.geometry().band + HEAD + 4 + "px";
  },
  columnsMenu(anchor) {
    const s = this.state, all = this.meta?.columns || [];
    const pop = el("div", { class: "pop", role: "dialog", "aria-label": "Columns" }, el("h3", { text: "Columns" }),
      ...all.map((c) => el("label", {}, el("input", { type: "checkbox", checked: !s.hidden.includes(c.name), onchange: (e) => {
        s.hidden = e.target.checked ? s.hidden.filter((n) => n !== c.name) : [...s.hidden, c.name];
        this.changed(true);
      } }), el("span", { text: c.label || c.name }), el("span", { class: "n", text: c.type }))),
      el("div", { class: "row" }, el("button", { type: "button", text: "Show all", onclick: () => { s.hidden = []; this.closePop(); this.changed(true); } }),
        el("button", { type: "button", text: "Add calculated column…", onclick: () => this.calcPop(null, 40, 40) }),
        el("button", { type: "button", text: "Reset layout", onclick: () => { Object.assign(s, { hidden: [], order: [], widths: {}, pinned: 0, rules: {} }); this.closePop(); this.changed(true); } })));
    this.openPop(pop, anchor);
  },
  densityMenu(anchor) {
    const pop = el("div", { class: "pop", role: "menu", "aria-label": "Row height" }, ...Object.keys(DENSITY).map((d) => el("button", {
      type: "button", role: "menuitem", text: (this.state.density === d ? "✓ " : "   ") + d[0].toUpperCase() + d.slice(1),
      onclick: () => { this.state.density = d; this.closePop(); this.keep(); this.reload(true); },
    })), el("hr"), el("button", { type: "button", role: "menuitem", text: (this.state.paged ? "✓ " : "   ") + "Pages instead of scrolling", onclick: () => { this.state.paged = !this.state.paged; this.state.page = 0; this.closePop(); this.keep(); this.reload(true); } }),
    el("button", { type: "button", role: "menuitem", text: (this.state.profilesOn !== false ? "✓ " : "   ") + "Profiles in headers", onclick: () => { this.state.profilesOn = this.state.profilesOn === false; this.closePop(); this.keep(); this.loadProfiles(true); } }));
    this.openPop(pop, anchor);
    pop.querySelector("button").focus();
  },
  /** The filter row: an input for each column; `>10`, `<=5`, `=x`, `!=x`, `a..b`, `empty` and `!empty` are conditions, other text is
   * contained. */
  placeFilters() {
    const on = this.state?.filterRow && this.state.layout === "grid" && this.model;
    this.filterInputs = this.filterInputs || new Map();
    if (!on) { for (const i of this.filterInputs.values()) i.remove(); this.filterInputs.clear(); return; }
    const g = this.geometry(), seen = new Set();
    g.cols.forEach((col, c) => {
      const x = this.place(g).xOf(c), w = this.widthOf(col);
      const hiddenNow = x + w < g.gutter + (c < g.P ? 0 : g.pinnedW) || x > g.W;
      let input = this.filterInputs.get(col.name);
      if (hiddenNow) { if (input) { input.remove(); this.filterInputs.delete(col.name); } return; }
      seen.add(col.name);
      if (!input) {
        const f = (this.state.spec.filters || []).find((q) => q.field === col.name && q.by === "row");
        if (col.type === "boolean") {
          input = el("select", { class: "filter", "aria-label": `Filter ${col.label || col.name}` },
            el("option", { value: "", text: "Any" }), el("option", { value: "=true", text: "Yes" }), el("option", { value: "=false", text: "No" }));
          input.value = f?.text === "true" ? "=true" : f?.text === "false" ? "=false" : f?.text ?? "";
          input.addEventListener("change", () => this.rowFilter(col, input.value));
        } else if (col.values?.length) {
          input = el("select", { class: "filter", "aria-label": `Filter ${col.label || col.name}` },
            el("option", { value: "", text: "Any" }), ...col.values.map((v) => el("option", { value: "=" + v, text: v })));
          input.value = f?.text ?? "";
          input.addEventListener("change", () => this.rowFilter(col, input.value));
        } else {
          input = el("input", { class: "filter", "aria-label": `Filter ${col.label || col.name}`, placeholder: NUMERIC.has(col.type) ? "> 5, 1..10" : "Contains", title: ">10, <=5, =x, !=x, a..b, empty", value: f?.text ?? "" });
          input.addEventListener("input", () => this.debounce("f:" + col.name, 300, () => this.rowFilter(col, input.value)));
        }
        this.stage.append(input);
        this.filterInputs.set(col.name, input);
      }
      Object.assign(input.style, { left: this.screenX(x, w) + 3 + "px", top: g.band + HEAD + 3 + "px", width: w - 6 + "px" });
    });
    for (const [n, i] of this.filterInputs) if (!seen.has(n)) { i.remove(); this.filterInputs.delete(n); }
  },
  rowFilter(col, text) {
    const t = text.trim();
    let f = null;
    const m = /^(>=|<=|!=|<>|>|<|=)\s*(.*)$/.exec(t), between = /^(.+?)\s*\.\.\s*(.+)$/.exec(t);
    if (!t) f = null;
    else if (t === "empty") f = { op: "null" };
    else if (t === "!empty") f = { op: "notnull" };
    else if (between) f = { op: "between", values: [between[1], between[2]] };
    else if (m) f = { op: { ">=": "ge", "<=": "le", "!=": "ne", "<>": "ne", ">": "gt", "<": "lt", "=": "eq" }[m[1]], values: [m[2]] };
    else f = NUMERIC.has(col.type) && Number.isFinite(Number(t)) ? { op: "eq", values: [t] } : { op: "contains", values: [t] };
    const others = (this.state.spec.filters || []).filter((q) => !(q.field === col.name && q.by === "row"));
    this.setSpec({ filters: f ? [...others, { field: col.name, ...f, by: "row", text: t }] : others });
  },
  async loadTotals() {
    const entries = Object.entries(this.state.totals || {}).filter(([n]) => this.meta?.columns.some((c) => c.name === n));
    if (!entries.length || this.state.layout === "pivot") { this.totalsRow = null; return; }
    try {
      const r = await this.source.aggregate({ spec: { ...this.ask().spec, measures: entries.map(([field, agg]) => ({ field, agg })) }, by: [] });
      const row = r.rows[0] || [];
      this.totalsRow = Object.fromEntries(entries.map(([n], k) => [n, row[k + 1] ?? null]));
      this.paint();
    } catch (e) { this.fail(e); }
  },
  /** The profiles of the visible columns, in one ask that the view answers in one scan: the head's bars and its tip. A view of more than
   * a million rows profiles a column only when asked (its menu), unless the person turned the head profiles on. */
  async loadProfiles(force) {
    if (!this.meta || this.state.layout !== "grid") return;
    const on = this.state.profilesOn ?? this.meta.total <= 1000000;
    const wanted = on ? this.cols.slice(0, 40) : this.cols.filter((c) => (this.state.rules[c.name] || []).some((r) => r.kind !== "when"));
    const gen = (this.profileGen = (this.profileGen || 0) + 1);
    if (force) this.profiles.clear();
    const profiles = this.profiles, columns = wanted.map((c) => c.name).filter((n) => !profiles.has(n));
    if (!columns.length) return;
    try {
      for (const p of await this.source.profile({ ...this.ask(), columns })) profiles.set(p.name, p);
      if (gen === this.profileGen) this.paint();
    } catch {}
  },
  syncBar() {
    const s = this.state;
    this.filterBtn.setAttribute("aria-pressed", String(!!s.filterRow));
    this.markLayout();
    this.undoBtn.disabled = !this.history?.done.length;
    this.redoBtn.disabled = !this.history?.undone.length;
    this.addBtn.hidden = !(this.meta?.writable && this.hasAttribute("data-edit"));
    const chips = (s.spec.groups || []).map((g) => el("span", { class: "chip" }, (this.meta?.columns.find((c) => c.name === g)?.label) || g,
      el("button", { type: "button", "aria-label": `Ungroup ${g}`, text: "×", onclick: () => this.ungroup(g) })));
    if (s.layout === "pivot") chips.push(...(s.spec.pivot || []).map((p) => el("span", { class: "chip" }, "↦ " + p, el("button", { type: "button", "aria-label": `Remove pivot ${p}`, text: "×", onclick: () => { s.spec.pivot = s.spec.pivot.filter((q) => q !== p); this.changed(); } }))));
    const measures = (s.spec.measures || []).map((m, k) => el("span", { class: "chip", title: m.expr || "" }, measureLabel(m), el("button", { type: "button", "aria-label": "Remove measure", text: "×", onclick: () => { s.spec.measures = s.spec.measures.filter((_, j) => j !== k); this.changed(); } })));
    const add = el("button", { type: "button", class: "more", text: tGrid("+ Measure"), onclick: (e) => this.measurePop(e.currentTarget) });
    const where = (s.spec.where || "").trim();
    const whereChip = where ? el("span", { class: "chip", title: where }, el("button", { type: "button", style: "width:auto;padding:0 2px", "aria-label": "Edit the advanced filter", text: "ƒ " + (where.length > 32 ? where.slice(0, 31) + "…" : where), onclick: (e) => { const b = e.currentTarget.getBoundingClientRect(), st = this.stage.getBoundingClientRect(); this.wherePop(b.left - st.left, b.bottom - st.top + 4); } }),
      el("button", { type: "button", "aria-label": "Clear the advanced filter", text: "×", onclick: () => this.setSpec({ where: "" }) })) : null;
    this.chips.replaceChildren(...(chips.length ? chips : [el("span", { text: tGrid("Drop a column to group") })]), ...measures, add, ...(whereChip ? [whereChip] : []));
    const filters = (where ? 1 : 0) + (s.spec.filters || []).length + this.linkedFilters().length;
    const n = this.state.layout === "pivot" ? this.model?.groupCount ?? 0 : this.meta?.total ?? 0;
    this.countText.textContent = isKo()
      ? `${fmtN(n)}개 ${this.state.layout === "pivot" ? "그룹" : "행"}${filters ? ` · 필터 ${filters}개` : ""}`
      : `${fmtN(n)} ${this.state.layout === "pivot" ? "groups" : n === 1 ? "row" : "rows"}${filters ? ` · ${filters} filter${filters > 1 ? "s" : ""}` : ""}`;
  },
  measurePop(anchor) {
    const field = el("select", { "aria-label": tGrid("Column") }, el("option", { value: "*", text: tGrid("Rows") }), ...(this.meta?.columns || []).map((c) => el("option", { value: c.name, text: c.label || c.name })));
    const agg = el("select", { "aria-label": tGrid("Aggregate") }, ...AGGS.map((a) => el("option", { value: a, text: a })));
    // A measure expression over aggregates, such as sum(amount) / total(sum(amount)); with one, the aggregate and column are not used.
    const expr = el("input", { type: "text", "aria-label": "Measure expression", placeholder: tGrid("or an expression: sum(amount) / count()"), spellcheck: "false" });
    const name = el("input", { type: "text", "aria-label": "Measure name", placeholder: tGrid("Name (optional)") });
    const form = el("form", { class: "pop", "aria-label": tGrid("Add a measure") }, el("div", { class: "row" }, agg, field), el("div", { class: "row" }, expr), el("div", { class: "row" }, name), el("div", { class: "row" }, el("button", { type: "submit", text: tGrid("Add") })));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.closePop();
      const x = expr.value.trim(), label = name.value.trim();
      const m = x ? { field: "", agg: "", expr: x } : { field: field.value, agg: field.value === "*" ? "count" : agg.value };
      if (label) m.name = label;
      this.state.spec.measures = [...(this.state.spec.measures || []), m];
      this.changed();
    });
    this.openPop(form, anchor);
  },
  status() {
    if (!this.statusBar) return;
    const parts = [];
    if (this.error) parts.push(el("span", { class: "err", role: "alert", text: this.error }));
    if (this.model && ["grid", "pivot"].includes(this.state.layout)) {
      const q = this.sel.ranges.map(norm), cells = q.reduce((a, r) => a + (r.r1 - r.r0 + 1) * (r.c1 - r.c0 + 1), 0);
      if (cells > 1) {
        const vals = [];
        for (const r of q) for (let i = r.r0; i <= Math.min(r.r1, r.r0 + 20000); i++) for (let c = r.c0; c <= r.c1; c++) { const cell = this.model.cell(i, c); if (cell.kind === "row") vals.push(cell.v); }
        const s = summarize(vals);
        const exact = this.exact && this.exact.sig === JSON.stringify(q) ? this.exact : null;
        parts.push(el("span", {}, "Cells ", el("b", { text: fmtN(cells) })));
        if (exact) parts.push(...["sum", "avg", "min", "max"].map((k) => el("span", {}, k[0].toUpperCase() + k.slice(1) + " ", el("b", { text: fmtN(exact[k]) }))));
        else {
          parts.push(el("span", {}, "Count ", el("b", { text: fmtN(s.count) })));
          if (s.numbers) parts.push(el("span", {}, "Sum ", el("b", { text: fmtN(s.sum) })), el("span", {}, "Avg ", el("b", { text: fmtN(s.avg) })), el("span", {}, "Min ", el("b", { text: fmtN(s.min) })), el("span", {}, "Max ", el("b", { text: fmtN(s.max) })));
          this.exactTotals(q);
        }
      } else {
        const col = this.model.columns()[this.sel.c];
        if (col) parts.push(el("span", {}, `Row ${fmtN((this.model.base || 0) + this.sel.r + 1)} · ${col.label || col.name}`));
      }
    }
    if (this.state.paged && this.model instanceof FlatModel && this.state.layout === "grid") {
      const m = this.model, p = this.state.page || 0;
      const go = (to) => { this.state.page = Math.max(0, Math.min(m.pages - 1, to)); this.keep(); this.reload(true); };
      const size = el("select", { "aria-label": "Rows per page", onchange: () => { this.state.pageSize = Number(size.value); go(0); } }, ...[25, 50, 100, 250, 1000].map((n) => el("option", { value: String(n), text: `${n} per page` })));
      size.value = String(this.pageSize());
      parts.push(el("span", { class: "grow" }), el("span", { class: "pager" },
        el("button", { type: "button", "aria-label": "First page", text: "«", disabled: p === 0, onclick: () => go(0) }),
        el("button", { type: "button", "aria-label": "Previous page", text: "‹", disabled: p === 0, onclick: () => go(p - 1) }),
        el("span", { text: `Page ${fmtN(p + 1)} of ${fmtN(m.pages)}` }),
        el("button", { type: "button", "aria-label": "Next page", text: "›", disabled: p >= m.pages - 1, onclick: () => go(p + 1) }),
        el("button", { type: "button", "aria-label": "Last page", text: "»", disabled: p >= m.pages - 1, onclick: () => go(m.pages - 1) }), size));
    }
    const sig = parts.map((p) => p.textContent).join("|");
    if (sig !== this.statusSig) { this.statusSig = sig; this.statusBar.replaceChildren(...parts); }
  },
  /** A selection of whole numeric columns of a flat view: its sum, mean, least and greatest over every row, asked of the database. */
  exactTotals(q) {
    if (q.length !== 1 || !(this.model instanceof FlatModel)) return;
    const r = q[0], n = this.model.count();
    if (r.r0 !== 0 || r.r1 !== n - 1 || r.c0 !== r.c1 || n <= BLOCK) return;
    const col = this.model.columns()[r.c0];
    if (!NUMERIC.has(col.type)) return;
    const sig = JSON.stringify(q);
    if (this.exactAsked === sig) return;
    this.exactAsked = sig;
    this.source.aggregate({ spec: { ...this.ask().spec, measures: ["sum", "avg", "min", "max"].map((agg) => ({ field: col.name, agg })) }, by: [] }).then((res) => {
      const row = res.rows[0] || [];
      this.exact = { sig, sum: Number(row[1]), avg: Number(row[2]), min: Number(row[3]), max: Number(row[4]) };
      this.statusSig = null; this.status();
    }, () => {});
  },
});

// ---- the chart's reduction ----

const RANGED = (type) => NUMERIC.has(type) || TEMPORAL.has(type);
/** What a chart of MARK over X (and Y, SERIES, AGG) asks, given the column TYPES and the row count TOTAL: never more points than a screen
 * shows. Bars and pies group (the most frequent first), lines over a number or a time bucket into 800 steps (the raw values reduce by M4),
 * histograms bin, heat maps, maps and dense scatters bin in two dimensions, candles step a time axis, box plots take the quartiles of the largest
 * categories, treemaps and sankeys group, and a scatter of up to 20,000 rows reads them. */
export function reduceOf(c, types, total) {
  const xt = types[c.x], yt = types[c.y], agg = c.agg || "count", y = agg === "count" && !c.y ? "*" : c.y || "*";
  if (c.mark === "histogram") return { op: "reduce", reduce: { kind: "bin", x: c.x, buckets: 48 } };
  if (c.mark === "map") return { op: "reduce", reduce: { kind: "bin2", x: c.x, y: c.y, buckets: 160, ybuckets: 100 } };
  if (c.mark === "candle") return { op: "reduce", reduce: { kind: "ohlc", x: c.x, y: c.y, buckets: 200 } };
  if (c.mark === "box") return { op: "reduce", reduce: { kind: "box", x: c.x, y: c.y, top: 30 } };
  if (c.mark === "sankey") return { op: "reduce", reduce: { kind: "group", x: c.x, series: c.series, y, agg: agg === "raw" ? "sum" : agg, expr: c.expr } };
  // A gauge and a KPI are one measure of all the rows.
  if (c.mark === "gauge" || c.mark === "kpi") return { op: "aggregate", measures: [c.expr ? { field: "", agg: "", expr: c.expr } : { field: y, agg: agg === "raw" ? "sum" : agg }] };
  if (c.mark === "heatmap" || (c.mark === "scatter" && total > 20000)) {
    if (RANGED(xt) && RANGED(yt)) return { op: "reduce", reduce: { kind: "bin2", x: c.x, y: c.y, buckets: 64, ybuckets: 40 } };
    // Two categories: each cell is the measure (its expr, or AGG of the series column, the cell's value), else a count.
    const value = c.expr ? { y: "*", agg: "sum", expr: c.expr } : c.series ? { y: c.series, agg: agg === "raw" || agg === "count" ? "sum" : agg } : { y: "*", agg: "count" };
    return { op: "reduce", reduce: { kind: "group", x: c.x, series: c.y, ...value } };
  }
  if (c.mark === "scatter") return { op: "rows", fields: [c.x, c.y, ...(c.series ? [c.series] : [])], count: 20000 };
  if ((c.mark === "line" || c.mark === "area") && RANGED(xt)) {
    if (agg === "raw") return { op: "reduce", reduce: { kind: "m4", x: c.x, y: c.y, series: c.series || undefined, buckets: 800 } };
    return { op: "reduce", reduce: { kind: "group", x: c.x, y, agg, series: c.series || undefined, buckets: 800 } };
  }
  const top = c.mark === "pie" || c.mark === "funnel" || c.mark === "radar" ? 12 : c.mark === "treemap" ? 50 : c.series ? undefined : 200;
  return { op: "reduce", reduce: { kind: "group", x: c.x, y, agg: agg === "raw" ? "sum" : agg, expr: c.expr || undefined, series: c.series || undefined, top } };
}
/** The reference lines REFS (`data-ref`: a comma list of avg, median, min, max, pNN and numbers, a number being a target) over the
 * values a chart shows, as [{ name, value }]: the lines are of what the plot draws, such as the average of its bars. */
export function referenceLines(values, refs) {
  const xs = values.filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number).sort((a, b) => a - b);
  const at = (q) => (xs.length ? xs[Math.floor((xs.length - 1) * q)] : null);
  const out = [];
  for (const raw of String(refs || "").split(",")) {
    const r = raw.trim().toLowerCase();
    if (!r) continue;
    const n = Number(r), p = /^p(\d\d)$/.exec(r);
    const value = Number.isFinite(n) ? n : r === "avg" ? (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null) : r === "median" ? at(0.5)
      : r === "min" ? at(0) : r === "max" ? at(1) : p ? at(Number(p[1]) / 100) : null;
    if (value === null) continue;
    out.push({ name: Number.isFinite(n) ? "Target" : r === "avg" ? "Average" : r[0].toUpperCase() + r.slice(1), value });
  }
  return out;
}
/** The least-squares line of POINTS ([x, y], y may be null) as [a, b] of y = a + b·x, or null with fewer than two points. */
export function trendOf(points) {
  const ps = points.filter(([x, y]) => y !== null && y !== undefined && Number.isFinite(Number(x)) && Number.isFinite(Number(y)));
  if (ps.length < 2) return null;
  const n = ps.length, mx = ps.reduce((a, [x]) => a + Number(x), 0) / n, my = ps.reduce((a, [, y]) => a + Number(y), 0) / n;
  let sxy = 0, sxx = 0;
  for (const [x, y] of ps) { sxy += (Number(x) - mx) * (Number(y) - my); sxx += (Number(x) - mx) ** 2; }
  if (!sxx) return null;
  const b = sxy / sxx;
  return [my - b * mx, b];
}
/** The bars of a waterfall of the steps VALUES: each floats from the running total before it, and a last bar is the total. */
export function waterfallOf(values) {
  const base = [], up = [], down = [];
  let run = 0;
  for (const v of values) {
    const x = Number(v) || 0;
    base.push(x >= 0 ? run : run + x);
    up.push(x >= 0 ? x : null);
    down.push(x < 0 ? -x : null);
    run += x;
  }
  base.push(Math.min(0, run)); up.push(run >= 0 ? run : null); down.push(run < 0 ? -run : null);
  return { base, up, down, total: run };
}
/** The Web Mercator Y of LATITUDE, in degrees: a tile row of zoom z spans 360 / 2^z of it, as a column spans that much longitude. */
export const mercator = (latitude) => (Math.log(Math.tan(Math.PI / 4 + (Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 360)) * 180) / Math.PI;
export const latitudeOf = (y) => (Math.atan(Math.exp((y * Math.PI) / 180)) * 360) / Math.PI - 90;
/** The tiles [x, y, z] of zoom Z that cover longitudes LO..HI and Mercator Ys YLO..YHI, at most 64. */
export function tilesOf(lo, hi, ylo, yhi, z) {
  const n = 2 ** z, col = (lon) => Math.floor(((lon + 180) / 360) * n), row = (y) => Math.floor(((180 - y) / 360) * n);
  const out = [];
  for (let x = Math.max(0, col(lo)); x <= Math.min(n - 1, col(hi)); x++)
    for (let y = Math.max(0, row(yhi)); y <= Math.min(n - 1, row(ylo)); y++) if (out.length < 64) out.push([x, y, z]);
  return out;
}
/** The X of bucket B of a reduction's axes, at the bucket's middle. */
export const bucketX = (axes, b, y) => {
  const lo = y ? axes.ylo : axes.lo, hi = y ? axes.yhi : axes.hi, n = y ? axes.ybuckets : axes.buckets;
  return lo + ((hi - lo) / n) * (Number(b) + 0.5);
};
/** The most steps of a brush\x27s cube, and the most cells the server answers (app/view.vok CUBE_CELLS). */
export const CUBE_STEPS = 512;
const CUBE_CELLS = 50000;
/** REDUCE (a chart\x27s reduction, of GROUPS groups) as the cube of a brush of FIELD over LO..HI, or null: only bins and measures that add
 * up have one. Its steps fit the server\x27s cells: a bar of 1,000 categories brushes in 50 steps, a histogram in 512. */
export function cubeOf(reduce, field, lo, hi, groups) {
  if (!reduce || !(reduce.kind === "bin" || (reduce.kind === "group" && ADDITIVE.includes(reduce.agg || "count") && !reduce.expr)) || !(hi > lo)) return null;
  const steps = Math.min(CUBE_STEPS, Math.floor(CUBE_CELLS / Math.max(1, groups)));
  return steps < 8 ? null : { ...reduce, cube: { x: field, lo, hi, buckets: steps } };
}
/** The answer of REDUCE (with its cube) to the brush FROM..TO, from CUBE (the server\x27s answer of REDUCE), as the server answers the
 * reduction with that filter, to a step of the cube: a sum of its cells, so a brush costs no request and no scan of the rows. */
export function fromCube(cube, reduce, from, to) {
  const { lo, hi, buckets } = reduce.cube, w = (hi - lo) / buckets;
  const step = (v) => Math.max(0, Math.min(buckets - 1, Math.floor((v - lo) / w)));
  const s0 = step(from), s1 = step(to), names = cube.names.slice(1);
  const kinds = names.filter((n) => n.startsWith("vok_")).map((n) => n.slice(4)), keys = names.length - kinds.length;
  const groups = new Map();
  const fold = (acc, part, v) => {
    if (v === null || v === undefined) return acc;
    if (acc === null) return part === "count" || part === "sum" ? Number(v) : v;
    if (part === "count" || part === "sum") return acc + Number(v);
    return (compare(v, acc) < 0) === (part === "min") ? v : acc;
  };
  for (const r of cube.rows) {
    if (r[0] < s0 || r[0] > s1) continue;
    const k = r.slice(1, 1 + keys), id = JSON.stringify(k);
    if (!groups.has(id)) groups.set(id, { k, acc: kinds.map(() => null) });
    const g = groups.get(id);
    kinds.forEach((p, i) => { g.acc[i] = fold(g.acc[i], p, r[1 + keys + i]); });
  }
  const value = (acc) => {
    if (reduce.kind === "bin") return acc[0];
    if (reduce.agg === "avg") return acc[1] ? acc[0] / acc[1] : null;
    return reduce.agg === "count" || reduce.agg === "sum" ? acc[0] ?? 0 : acc[0];
  };
  let list = [...groups.values()];
  const axes = { ...(cube.head?.axes || {}) };
  delete axes.others;
  const top = reduce.kind === "group" && reduce.top > 0 && !reduce.series && !(axes.buckets > 0) ? reduce.top : 0;
  if (top) {
    list.sort((a, b) => (Number(value(b.acc)) - Number(value(a.acc))) || compare(a.k[0], b.k[0]));
    const rest = list.slice(top);
    list = list.slice(0, top).map((g) => [...g.k, value(g.acc)]);
    if (rest.length) {
      const acc = kinds.map((p, i) => rest.reduce((a, g) => fold(a, p, g.acc[i]), null));
      list.push([null, value(acc)]);
      axes.others = rest.length;
    }
  } else list = list.sort((a, b) => compareKeys(a.k, b.k)).map((g) => [...g.k, value(g.acc)]);
  return { head: { ...cube.head, axes }, names: reduce.kind === "bin" ? names : [...names.slice(0, keys), "value"], rows: list };
}

// ---- panels: board, timeline, calendar, gallery and chart ----

const IMAGE = /^(https:\/\/|\/(?!\/))[^\s"'<>]*$/;
Object.assign(VokGrid.prototype, {
  /** The panel of a layout that is not drawn on the canvas; the canvas and its scroller hide behind it. */
  showPanel() {
    // Advance panelGen on every layout switch so an in-flight async panel fetch cannot overwrite a newer layout.
    this.panelGen = (this.panelGen || 0) + 1;
    const panelled = !["grid", "pivot"].includes(this.state.layout);
    this.panel.hidden = !panelled;
    this.scroller.hidden = panelled;
    this.canvas.hidden = panelled;
    this.placeFilters();
    if (!panelled) { this.panelReload = null; this.galleryWatch?.disconnect(); this.panel.replaceChildren(); return; }
    const draw = { record: this.record, form: this.entry, transpose: this.transpose, board: this.board, timeline: this.timeline, calendar: this.calendar, gallery: this.gallery, chart: this.chartPanel }[this.state.layout];
    this.panelReload = () => {
      const gen = (this.panelGen = (this.panelGen || 0) + 1);
      return draw.call(this, gen).catch((e) => { if (this.panelGen === gen) this.fail(e); });
    };
    this.panelReload();
  },
  /** A select of the columns that pass WANT, bound to CONF[KEY]. */
  pick(label, conf, key, want, none) {
    const cols = (this.meta?.columns || []).filter(want);
    // A saved choice whose column is gone (or of the wrong kind) is no choice: keep the view honest.
    if (conf[key] !== undefined && !cols.some((c) => c.name === conf[key])) conf[key] = undefined;
    const s = el("select", { "aria-label": label, onchange: () => { conf[key] = s.value || undefined; this.changed(true); } },
      ...(none || conf[key] === undefined ? [el("option", { value: "", text: none || "None" })] : []), ...cols.map((c) => el("option", { value: c.name, text: c.label || c.name })));
    s.value = conf[key] || "";
    return el("label", {}, el("span", { text: label }), s);
  },
  first(want, not) { return (this.meta?.columns || []).find((c) => want(c) && c.name !== not)?.name; },
  /** The field a card, bar or event names itself by: a title-like text, then a text that is not its key. */
  titleName() {
    const named = (c) => !RANGED(c.type) && c.type !== "boolean" && c.type !== "blob";
    return this.first((c) => named(c) && !c.key && /title|name|label|subject/i.test(c.name)) || this.first((c) => named(c) && !c.key) || this.first(named) || this.meta.columns[0]?.name;
  },
  /** COUNT rows of the view with FIELDS and the keys, under the extra filters MORE. */
  async panelRows(fields, count, more = []) {
    const keys = (this.meta?.columns || []).filter((c) => c.key).map((c) => c.name);
    const spec = { ...this.ask().spec, filters: [...this.ask().spec.filters, ...more], fields: [...new Set([...keys, ...fields.filter(Boolean)])] };
    const r = await this.source.rows({ spec, from: 0, count, total: true });
    const at = new Map(r.names.map((n, i) => [n, i]));
    return { rows: r.rows, at, keys, total: r.head.total, get: (row, n) => (at.has(n) ? row[at.get(n)] ?? null : null), key: (row) => (keys.length ? keys.map((k) => wire(row[at.get(k)])) : null) };
  },
  /** Set NAME of the row with KEY to VALUE (a drag in a panel), as an edit of the grid: undoable, refused when the row changed. */
  async setField(key, name, value, before) {
    if (!key || !this.meta?.writable || !this.hasAttribute("data-edit")) { this.announce("This view is read-only."); return; }
    const changes = [{ op: "set", key, name, value: value ?? undefined, before: wire(before) ?? undefined, check: true }];
    try {
      await this.source.apply(changes);
      this.remember(changes);
      this.announce("Saved"); this.error = null;
    } catch (e) { this.fail(e); }
    this.syncBar();
    this.panelReload?.();
  },
  card(p, row, title, lines, drag) {
    const k = p.key(row);
    const c = el("div", { class: "card", tabindex: "0", role: "listitem", draggable: drag ? "true" : undefined },
      el("b", { text: display(p.get(row, title), this.meta.columns.find((q) => q.name === title)?.type) || "(untitled)" }),
      ...lines.filter((n) => {
        const col = this.meta.columns.find((q) => q.name === n), v = p.get(row, n);
        return n && n !== title && col && !col.key && v !== null && v !== undefined && v !== "";
      }).slice(0, 4).map((n) => {
        const col = this.meta.columns.find((q) => q.name === n);
        return el("small", {}, el("span", { class: "k", text: col?.label || n }), this.cardValue(col, p.get(row, n)));
      }));
    if (drag) c.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/x-giz-row", JSON.stringify(k)); e.dataTransfer.effectAllowed = "move"; });
    return c;
  },
  /** The value V of the column COL as a card shows it: choices as pills in the hue the grid gives them (choiceHue), the rest as text. */
  cardValue(col, v) {
    if ((col?.kind === "select" || col?.kind === "multi_select") && v !== null && v !== "") {
      return el("span", {}, ...(col.kind === "multi_select" ? listOf(v) : [String(v)]).map((t) => el("span", { class: "pill", style: `--h:${choiceHue(col, t)}`, text: t })));
    }
    if (col?.type === "boolean") { return el("span", { text: v === true || v === 1 || v === "1" || v === "true" ? "Yes" : "No" }); }
    return el("span", { text: display(v, col?.type, col?.format) });
  },
  /** Lanes by a column (its declared values, else its most frequent ones); dropping a card in a lane sets the column. Keyboard: a card's
   * Alt+Left and Alt+Right move it between lanes. */
  async board(gen) {
    const conf = this.state.board, text = (c) => !RANGED(c.type) && c.type !== "blob";
    conf.lane = conf.lane && this.meta.columns.some((c) => c.name === conf.lane) ? conf.lane : this.first((c) => c.values?.length > 0) || this.first((c) => text(c) && /done|status|state|stage|group|type|priority/i.test(c.name)) || this.first((c) => text(c) && !c.key) || this.first(text);
    conf.title = conf.title || this.titleName();
    const head = el("div", { class: "ui-toolbar", "aria-label": "Board settings" }, this.pick("Lanes", conf, "lane", text), this.pick("Title", conf, "title", () => true));
    if (!conf.lane) { this.panel.replaceChildren(head, el("p", { class: "empty", text: "A board needs a text column." })); return; }
    const col = this.meta.columns.find((c) => c.name === conf.lane);
    const counted = await this.source.values({ ...this.ask(), field: conf.lane, count: 24 });
    if (this.panelGen !== gen) return;
    const lanes = col.values?.length ? [...col.values.map((v) => [v, counted.rows.find((r) => r[0] === v)?.[1] || 0]), ...counted.rows.filter((r) => r[0] === null)] : counted.rows;
    const shown = this.visibleNames();
    const box = el("div", { class: "lanes", role: "list" });
    const drop = async (lane, e) => {
      e.preventDefault();
      const k = JSON.parse(e.dataTransfer.getData("text/x-giz-row") || "null");
      if (k) await this.setField(k, conf.lane, lane === null ? null : wire(lane), e.dataTransfer.getData("text/x-giz-before") || undefined);
    };
    const all = await Promise.all(lanes.map(async ([v, n]) => {
      const p = await this.panelRows([conf.title, conf.lane, ...shown], 50, [v === null ? { field: conf.lane, op: "null" } : { field: conf.lane, op: "eq", values: [wire(v)] }]);
      return { v, n, p };
    }));
    if (this.panelGen !== gen) return;
    all.forEach(({ v, n, p }, li) => {
      const lane = el("section", { class: "lane", role: "group", "aria-label": `${v ?? "(empty)"}, ${n} rows`,
        ondragover: (e) => { e.preventDefault(); lane.classList.add("over"); }, ondragleave: () => lane.classList.remove("over"), ondrop: (e) => { lane.classList.remove("over"); drop(v, e); } },
      el("h3", {}, v === null ? "(empty)" : col.type === "boolean" ? (v === true || v === 1 || v === "1" || v === "true" ? "Yes" : "No") : display(v, col.type) || "(empty)", el("span", { text: fmtN(n) })));
      for (const row of p.rows) {
        const c = this.card(p, row, conf.title, shown.filter((n) => n !== conf.lane), true);
        c.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/x-giz-before", v === null ? "" : wire(v)));
        c.addEventListener("keydown", (e) => {
          const to = e.key === "ArrowRight" ? li + 1 : e.key === "ArrowLeft" ? li - 1 : -1;
          if (!e.altKey || to < 0 || to >= all.length) return;
          e.preventDefault();
          this.setField(p.key(row), conf.lane, all[to].v === null ? null : wire(all[to].v), v);
        });
        lane.append(c);
      }
      if (n > p.rows.length) lane.append(el("button", { type: "button", class: "more", text: `${fmtN(n - p.rows.length)} more in the grid`, onclick: () => { this.addFilter(conf.lane, v === null ? { op: "null" } : { op: "eq", values: [wire(v)] }); this.setLayout("grid"); } }));
      box.append(lane);
    });
    this.panel.replaceChildren(head, box);
  },
  visibleNames() { return this.columnsOf().slice(0, 6).map((c) => c.name); },
  /** Bars from a start time to an end time (or one day), in lanes by a column (a resource: the rows of a schedule); dragging a bar moves both
   * ends, its right edge the end. DEPENDS names a column of the keys a row waits for (comma-separated): an arrow joins each one's end to
   * the row's start, marked late when the row starts first. */
  async timeline(gen) {
    const conf = this.state.timeline, time = (c) => TEMPORAL.has(c.type), text = (c) => !RANGED(c.type);
    conf.start = conf.start || this.first(time);
    conf.end = conf.end || this.first(time, conf.start);
    conf.title = conf.title || this.titleName();
    const head = el("div", { class: "ui-toolbar", "aria-label": "Timeline settings" }, this.pick("Start", conf, "start", time), this.pick("End", conf, "end", time, "None"), this.pick("Lane", conf, "lane", text, "None"), this.pick("Title", conf, "title", () => true), this.pick("Depends on", conf, "depends", text, "None"));
    if (!conf.start) { this.panel.replaceChildren(head, el("p", { class: "empty", text: "A timeline needs a date or time column." })); return; }
    const p = await this.panelRows([conf.start, conf.end, conf.lane, conf.title, conf.depends], 2000, [{ field: conf.start, op: "notnull" }]);
    if (this.panelGen !== gen) return;
    const st = this.meta.columns.find((c) => c.name === conf.start).type;
    const t = (v) => numberOf(v, st);
    const spans = p.rows.map((row) => { const a = t(p.get(row, conf.start)), b = conf.end ? t(p.get(row, conf.end)) : NaN; return { row, a, b: Number.isFinite(b) && b > a ? b : a + 86400000 }; });
    if (!spans.length) { this.panel.replaceChildren(head, el("p", { class: "empty", text: "No rows." })); return; }
    const lo = Math.min(...spans.map((s) => s.a)), hi = Math.max(...spans.map((s) => s.b));
    const W = Math.max(this.panel.clientWidth - 40, 600) * (conf.zoom || 1), px = W / Math.max(1, hi - lo), x = (v) => (v - lo) * px;
    const axis = el("div", { class: "axis", style: `width:${W + 200}px` });
    const step = [3600e3, 86400e3, 7 * 86400e3, 30 * 86400e3, 365 * 86400e3].find((s) => s * px >= 80) || 3650 * 86400e3;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) axis.append(el("span", { class: "tick", style: `left:${x(v) + 200}px`, text: display(asType(v, step < 86400e3 ? "time" : "date"), "date") }));
    const lanes = new Map();
    for (const s of spans) { const k = conf.lane ? String(p.get(s.row, conf.lane) ?? "(empty)") : ""; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(s); }
    const body = el("div", { class: "tl", style: `width:${W + 200}px` }, axis);
    const bars = new Map();
    for (const [name, list] of lanes) {
      // Bars that overlap take the next free row of their lane.
      const rows = [];
      for (const s of list.sort((a, b) => a.a - b.a)) { let r = rows.findIndex((end) => end <= s.a); if (r < 0) { r = rows.length; rows.push(0); } rows[r] = s.b; s.r = r; }
      const lane = el("div", { class: "lane-row", style: `height:${Math.max(1, rows.length) * 26 + 4}px` }, el("span", { text: name }));
      for (const s of list) {
        const bar = el("div", { class: "span", tabindex: "0", role: "button", title: display(p.get(s.row, conf.title)), style: `left:${x(s.a) + 200}px;width:${Math.max(6, x(s.b) - x(s.a))}px;top:${5 + s.r * 26}px`, text: display(p.get(s.row, conf.title)) }, el("i"));
        bar.addEventListener("pointerdown", (e) => {
          if (!this.canDrag()) return;
          e.preventDefault(); bar.setPointerCapture(e.pointerId);
          const resize = e.target.tagName === "I", x0 = e.clientX, left0 = bar.offsetLeft, w0 = bar.offsetWidth;
          const moveTo = (ev) => { const d = ev.clientX - x0; if (resize) bar.style.width = Math.max(6, w0 + d) + "px"; else bar.style.left = left0 + d + "px"; };
          bar.onpointermove = moveTo;
          bar.onpointerup = async (ev) => {
            bar.onpointermove = bar.onpointerup = null;
            const d = (ev.clientX - x0) / px;
            if (Math.abs(ev.clientX - x0) < 3) return;
            const k = p.key(s.row), dayish = (v) => asType(v, st === "date" ? "date" : "time");
            if (resize && conf.end) await this.setField(k, conf.end, dayish(s.b + d), p.get(s.row, conf.end));
            else if (!resize) {
              await this.setField(k, conf.start, dayish(s.a + d), p.get(s.row, conf.start));
              if (conf.end && p.get(s.row, conf.end) !== null) await this.setField(k, conf.end, dayish(s.b + d), p.get(s.row, conf.end));
            }
          };
        });
        lane.append(bar);
        const k = p.key(s.row);
        if (k?.length === 1) bars.set(k[0], { bar, s });
      }
      body.append(lane);
    }
    const zoom = el("div", { class: "row", style: "display:flex;gap:4px" },
      el("button", { type: "button", text: "−", "aria-label": "Zoom out", onclick: () => { conf.zoom = Math.max(0.25, (conf.zoom || 1) / 2); this.changed(true); } }),
      el("button", { type: "button", text: "+", "aria-label": "Zoom in", onclick: () => { conf.zoom = Math.min(64, (conf.zoom || 1) * 2); this.changed(true); } }));
    head.append(zoom);
    this.panel.replaceChildren(head, p.total > p.rows.length ? el("p", { style: "margin:0 10px", text: `The first ${fmtN(p.rows.length)} of ${fmtN(p.total)} rows; filter to see others.` }) : "", body);
    if (conf.depends) this.links(body, bars, (s) => String(p.get(s.row, conf.depends) ?? "").split(",").map((k) => k.trim()).filter(Boolean));
  },
  /** The arrows of a timeline's dependencies, from the end of each bar a bar waits for (AFTER) to its start: an SVG over BODY, placed
   * from the bars as laid out. A row that starts before one it waits for ends is late. */
  links(body, bars, after) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), at = body.getBoundingClientRect();
    svg.setAttribute("class", "links"); svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(body.scrollWidth)); svg.setAttribute("height", String(body.scrollHeight));
    for (const { bar, s } of bars.values()) {
      const waits = after(s).map((k) => bars.get(k)).filter(Boolean);
      const late = waits.filter((w) => w.s.b > s.a);
      if (waits.length) bar.setAttribute("aria-description", `After ${waits.map((w) => w.bar.title).join(", ")}${late.length ? "; starts before it ends" : ""}`);
      if (late.length) bar.classList.add("late");
      const to = bar.getBoundingClientRect();
      for (const w of waits) {
        const from = w.bar.getBoundingClientRect();
        const x1 = from.right - at.left, y1 = from.top + from.height / 2 - at.top, x2 = to.left - at.left, y2 = to.top + to.height / 2 - at.top;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", `M${x1} ${y1}h6V${y2}H${x2}m-5 -4l5 4l-5 4`);
        path.setAttribute("class", w.s.b > s.a ? "late" : "");
        svg.append(path);
      }
    }
    body.append(svg);
  },
  canDrag() { const ok = this.meta?.writable && this.hasAttribute("data-edit"); if (!ok) this.announce("This view is read-only."); return ok; },
  /** A month of rows by a date column; dropping an event on a day sets its date. The month's rows only are asked. */
  async calendar(gen) {
    const conf = this.state.calendar, time = (c) => TEMPORAL.has(c.type);
    conf.date = conf.date || this.first(time);
    conf.title = conf.title || this.titleName();
    const now = new Date(), month = conf.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const [yy, mm] = month.split("-").map(Number);
    const go = (d) => { const t = new Date(Date.UTC(yy, mm - 1 + d, 1)); conf.month = t.toISOString().slice(0, 7); this.changed(true); };
    const head = el("div", { class: "ui-toolbar", "aria-label": "Calendar settings" },
      el("button", { type: "button", "aria-label": "Previous month", text: "‹", onclick: () => go(-1) }),
      el("b", { text: new Date(Date.UTC(yy, mm - 1, 1)).toLocaleDateString(undefined, { year: "numeric", month: "long", timeZone: "UTC" }) }),
      el("button", { type: "button", "aria-label": "Next month", text: "›", onclick: () => go(1) }),
      el("button", { type: "button", text: "Today", onclick: () => { conf.month = undefined; this.changed(true); } }),
      this.pick("Date", conf, "date", time), this.pick("Title", conf, "title", () => true));
    if (!conf.date) { this.panel.replaceChildren(head, el("p", { class: "empty", text: "A calendar needs a date column." })); return; }
    const first = new Date(Date.UTC(yy, mm - 1, 1)), lead = (first.getUTCDay() + 6) % 7, start = new Date(first - lead * 86400000);
    const end = new Date(start.getTime() + 42 * 86400000), dt = this.meta.columns.find((c) => c.name === conf.date).type;
    const iso = (d) => d.toISOString().slice(0, 10);
    const p = await this.panelRows([conf.date, conf.title], 3000, [{ field: conf.date, op: "between", values: [iso(start), dt === "date" ? iso(new Date(end - 86400000)) : iso(end)] }]);
    if (this.panelGen !== gen) return;
    const byDay = new Map();
    for (const row of p.rows) { const d = String(p.get(row, conf.date) ?? "").slice(0, 10); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(row); }
    const grid = el("div", { class: "month", role: "grid" }, ...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => el("div", { class: "wd", role: "columnheader", text: d })));
    const today = iso(new Date());
    for (let k = 0; k < 42; k++) {
      const day = new Date(start.getTime() + k * 86400000), d = iso(day), list = byDay.get(d) || [];
      const cell = el("div", { role: "gridcell", "aria-label": `${d}, ${list.length} items`, class: [day.getUTCMonth() !== mm - 1 ? "out" : "", d === today ? "today" : ""].join(" ").trim() || undefined,
        ondragover: (e) => { e.preventDefault(); cell.classList.add("over"); }, ondragleave: () => cell.classList.remove("over"),
        ondrop: async (e) => {
          e.preventDefault(); cell.classList.remove("over");
          const got = JSON.parse(e.dataTransfer.getData("text/x-giz-row") || "null");
          if (!got) return;
          const old = String(got.before ?? "");
          await this.setField(got.key, conf.date, dt === "date" ? d : d + old.slice(10), got.before);
        } }, el("span", { class: "d", text: String(day.getUTCDate()) }));
      for (const row of list.slice(0, 4)) {
        const ev = el("button", { type: "button", class: "ev", draggable: "true", text: display(p.get(row, conf.title)) || "(untitled)" });
        ev.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/x-giz-row", JSON.stringify({ key: p.key(row), before: wire(p.get(row, conf.date)) })));
        cell.append(ev);
      }
      if (list.length > 4) cell.append(el("button", { type: "button", class: "more", text: `+${list.length - 4}`, onclick: () => { this.addFilter(conf.date, { op: "between", values: [d, dt === "date" ? d : d + " 23:59:59.999"] }); this.setLayout("grid"); } }));
      grid.append(cell);
    }
    this.panel.replaceChildren(head, grid);
  },
  /** Cards with an image (an https or same-site URL only), paged by 60 as the end of the list comes into view. */
  async gallery(gen) {
    const conf = this.state.gallery, text = (c) => c.type === "text";
    conf.image = conf.image || (this.meta.columns.find((c) => text(c) && /image|photo|picture|thumb|avatar|cover|url/i.test(c.name))?.name);
    conf.title = conf.title || this.titleName();
    const head = el("div", { class: "ui-toolbar", "aria-label": "Gallery settings" }, this.pick("Image", conf, "image", text, "None"), this.pick("Title", conf, "title", () => true));
    const box = el("div", { class: "gallery", role: "list" }), shown = this.visibleNames();
    const sentinel = el("div", { style: "height:1px" });
    let from = 0, total = Infinity, busy = false;
    const more = async () => {
      if (busy || from >= total || this.panelGen !== gen) return;
      busy = true;
      const keys = this.meta.columns.filter((c) => c.key).map((c) => c.name);
      const r = await this.source.rows({ spec: { ...this.ask().spec, fields: [...new Set([...keys, conf.image, conf.title, ...shown].filter(Boolean))] }, from, count: 60, total: true });
      if (this.panelGen !== gen) { busy = false; return; }
      const at = new Map(r.names.map((n, i) => [n, i])), p = { get: (row, n) => (at.has(n) ? row[at.get(n)] ?? null : null), key: () => null };
      total = r.head.total >= 0 ? r.head.total : from + r.rows.length + (r.rows.length === 60 ? 1 : 0);
      for (const row of r.rows) {
        const c = this.card(p, row, conf.title, shown, false), src = String(p.get(row, conf.image) ?? "");
        if (IMAGE.test(src)) c.prepend(el("img", { src, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }));
        const body = el("div", { class: "body" }, ...[...c.childNodes].filter((n) => n.tagName !== "IMG"));
        c.append(body);
        box.append(c);
      }
      from += r.rows.length;
      busy = false;
      if (from >= total) this.galleryWatch?.disconnect();
    };
    this.galleryWatch?.disconnect();
    this.galleryWatch = new IntersectionObserver((list) => { if (list.some((e) => e.isIntersecting)) more().catch((e) => { if (this.panelGen === gen) this.fail(e); }); }, { root: this.panel, rootMargin: "600px" });
    this.panel.replaceChildren(head, box, sentinel);
    await more();
    if (this.panelGen !== gen) return;
    this.galleryWatch.observe(sentinel);
  },
  openRecord(at) { this.state.record = { at: Math.max(0, at) }; this.setLayout("record"); },
  /** The view turned on its side: each column a line and each row a column (the first 50 rows, more on request), to compare records. */
  async transpose(gen) {
    const conf = this.state.transpose || (this.state.transpose = {}), count = Math.min(500, conf.count || 50);
    const cols = this.cols?.length ? this.cols : this.columnsOf();
    const p = await this.panelRows(cols.map((c) => c.name), count);
    if (this.panelGen !== gen) return;
    const table = el("table", { class: "transpose" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col", text: "Column" }), ...p.rows.map((_, k) => el("th", { scope: "col", text: `Row ${fmtN(k + 1)}` })))),
      el("tbody", {}, ...cols.map((c) => el("tr", {}, el("th", { scope: "row", text: c.label || c.name }),
        ...p.rows.map((row) => el("td", { class: NUMERIC.has(c.type) ? "num" : undefined, text: display(p.get(row, c.name), c.type, c.format || this.state.formats?.[c.name]) }))))));
    const left = p.total - p.rows.length;
    const more = left > 0 && count < 500 ? el("button", { type: "button", class: "more", text: `Show ${fmtN(Math.min(50, left))} more rows`, onclick: () => { conf.count = count + 50; this.changed(true); } }) : null;
    this.panel.replaceChildren(el("div", { class: "row", style: "padding:8px 10px;color:var(--g-muted)", text: `${fmtN(p.rows.length)} of ${fmtN(p.total)} rows, turned on their side` }), table, more || "");
  },
  /** One row of the view as a form: every column with its label, the editable ones as fields saved together through `apply` (each
   * change refused when the row changed meanwhile), with the previous and next rows a key away (Alt+Up, Alt+Down), and the row's changes
   * when the host keeps them. */
  async record(gen) {
    const conf = this.state.record, names = this.meta.columns.map((c) => c.name);
    const r = await this.source.rows({ spec: { ...this.ask().spec, fields: names }, from: conf.at || 0, count: 1, total: true });
    if (this.panelGen !== gen) return;
    const total = r.head.total >= 0 ? r.head.total : this.meta.total;
    if (!r.rows.length && conf.at > 0 && total > 0) { conf.at = total - 1; return this.record(gen); }
    const go = (d) => { conf.at = Math.max(0, Math.min(total - 1, (conf.at || 0) + d)); this.changed(true); };
    const head = el("div", { class: "ui-toolbar", "aria-label": "Record navigation" },
      el("button", { type: "button", "aria-label": "Previous row", text: "‹", disabled: !conf.at, onclick: () => go(-1) }),
      el("span", { role: "status", text: total ? `Row ${fmtN((conf.at || 0) + 1)} of ${fmtN(total)}` : "No rows" }),
      el("button", { type: "button", "aria-label": "Next row", text: "›", disabled: (conf.at || 0) >= total - 1, onclick: () => go(1) }),
      el("button", { type: "button", text: "Back to the grid", onclick: () => this.setLayout("grid") }));
    if (!r.rows.length) { this.panel.replaceChildren(head, el("p", { class: "empty", text: "No rows." })); return; }
    const row = r.rows[0], at = new Map(r.names.map((n, i) => [n, i]));
    const keys = r.head.keys || [], key = keys.length ? keys.map((k) => wire(row[at.get(k)])) : null;
    const edit = !!key && this.meta.writable && this.hasAttribute("data-edit");
    const form = el("form", { class: "record", "aria-label": "Record" });
    const fields = [];
    for (const c of this.meta.columns) {
      const v = row[at.get(c.name)] ?? null, open = edit && c.editable && !c.computed;
      const input = this.fieldInput(c, v, open);
      if (open) fields.push({ c, input, v });
      form.append(el("label", {}, el("span", { text: c.label || c.name }), input));
    }
    if (edit) form.append(el("div", { class: "row" }, el("button", { type: "submit", class: "pri", text: "Save" })));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const changes = [];
      for (const { c, input, v } of fields) {
        const now = valueOf(input), was = input.type === "checkbox" ? wire(v) ?? "false" : fromInput(toInput(wire(v), kindOf(input)), kindOf(input));
        if (now !== was) changes.push({ op: "set", key, name: c.name, value: now ?? undefined, before: wire(v) ?? undefined, check: true });
      }
      if (!changes.length) { this.announce("No changes"); return; }
      try {
        await this.source.apply(changes);
        this.remember(changes);
        this.announce(`${changes.length} ${changes.length === 1 ? "field" : "fields"} saved`); this.error = null;
      } catch (ex) { this.fail(ex); }
      this.syncBar();
      this.panelReload?.();
    });
    this.panel.onkeydown = (e) => { if (this.state.layout === "record" && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); go(e.key === "ArrowUp" ? -1 : 1); } };
    this.panel.replaceChildren(head, form);
    if (this.meta.history && key) {
      const list = el("ol", { class: "history", "aria-label": "Changes of this row" });
      this.panel.append(el("section", { class: "record-history" }, el("h3", { text: "History" }), list));
      try {
        const { history } = await this.source.history(key);
        if (this.panelGen !== gen) return;
        const label = (n) => this.meta.columns.find((c) => c.name === n)?.label || n;
        list.replaceChildren(...(history.length ? history.map((h) => el("li", {}, el("b", { text: label(h.field) }), ` ${h.before ?? "—"} → ${h.after ?? "—"}`, el("small", { text: ` ${h.author} · ${new Date(h.at).toLocaleString()}` })))
          : [el("li", { text: "No changes yet." })]));
      } catch (e) { if (this.panelGen === gen) list.replaceChildren(el("li", { class: "err", text: e.message })); }
    }
  },
  /** A new row as a form: each editable column empty, its kind's editor, added through `apply` as one insert; a form view (a Desk form)
   * shows only this layout. The key, computed and stamped columns are left to the host. */
  async entry() {
    const form = el("form", { class: "record", "aria-label": "New row" });
    const fields = [];
    const open = this.meta.writable && this.hasAttribute("data-edit");
    for (const c of this.meta.columns) {
      if (c.key || !c.editable || c.computed) continue;
      const input = this.fieldInput(c, null, open);
      // A text that may be empty (min 0) and a flag are not required, though their column is NOT NULL.
      if (open) { input.required = c.nullable === false && c.type !== "text" && c.type !== "boolean"; fields.push({ c, input }); }
      form.append(el("label", {}, el("span", { text: c.label || c.name }), input));
    }
    if (!open) { this.panel.replaceChildren(el("p", { class: "empty", text: "This view adds no rows." })); return; }
    // The note beside Submit is the only answer a form page shows: it hides the grid's status line.
    const note = el("output", { class: "note", "aria-live": "polite" });
    form.append(el("div", { class: "row" }, el("button", { type: "submit", class: "pri", text: "Submit" }), note));
    form.addEventListener("input", () => { note.textContent = ""; });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = fields.map(({ c, input }) => ({ name: c.name, value: valueOf(input) ?? undefined })).filter((cell) => cell.value !== undefined);
      if (!row.length) { this.announce("Fill in a field"); return; }
      try {
        await this.source.apply([{ op: "insert", row }]);
        this.announce("Sent"); this.error = null; form.reset();
        note.className = "note"; note.textContent = "Sent. You can send another.";
      } catch (ex) { note.className = "note err"; note.textContent = ex?.message || String(ex); this.fail(ex); }
    });
    this.panel.replaceChildren(form);
  },
  /** The control that shows and edits V of the column C as its kind (an output when not OPEN). */
  fieldInput(c, v, open) {
    const typed = { url: "url", email: "email", phone: "tel", rating: "number" }[c.kind];
    let input;
    if (!open) input = el("output", { text: display(v, c.type, c.format) || "—" });
    else if (c.kind === "multi_select") { input = el("input", { name: c.name, type: "text", placeholder: (c.values || []).slice(0, 3).join(", ") }); input.dataset.kind = "multi"; }
    else if (typed) input = el("input", { name: c.name, type: typed, ...(c.kind === "rating" ? { min: "0", max: "5", step: "1" } : {}) });
    else if (c.type === "time") input = el("input", { name: c.name, type: "datetime-local", step: "1" });
    else if (c.type === "boolean") input = el("input", { type: "checkbox", name: c.name, checked: v === true || v === "true" });
    else if (c.values?.length) input = el("select", { name: c.name }, el("option", { value: "", text: "" }), ...c.values.map((o) => el("option", { value: o, text: o })));
    else if (c.kind === "long_text" || (c.type === "text" && String(v ?? "").length > 60)) input = el("textarea", { name: c.name, rows: "3" });
    else input = el("input", { name: c.name, type: NUMERIC.has(c.type) ? "number" : c.type === "date" ? "date" : "text", step: "any" });
    if (open && input.type !== "checkbox") input.value = toInput(wire(v), kindOf(input)) ?? "";
    return input;
  },
  /** The chart layout: the grid asks the reduction (reduceOf) of its own source, with its filters, and gives it to `vok-chart` (ECharts),
   * which the page's enhancement manifest loads. A brush or a click on the chart filters the views linked to this one. */
  async chartPanel(gen) {
    const conf = this.state.chart, types = Object.fromEntries(this.meta.columns.map((c) => [c.name, c.type]));
    conf.x = conf.x && types[conf.x] ? conf.x : this.first((c) => !RANGED(c.type)) || this.meta.columns[0]?.name;
    const marks = ["bar", "line", "area", "scatter", "pie", "histogram", "heatmap", "candle", "box", "treemap", "sankey", "map", "funnel", "gauge", "radar", "waterfall"];
    const kind = el("select", { "aria-label": "Chart", onchange: () => { conf.kind = kind.value; this.changed(true); } }, ...marks.map((m) => el("option", { value: m, text: m[0].toUpperCase() + m.slice(1) })));
    kind.value = conf.kind || "bar";
    const agg = el("select", { "aria-label": "Aggregate", onchange: () => { conf.agg = agg.value; this.changed(true); } }, ...[...AGGS, "raw"].map((a) => el("option", { value: a, text: a })));
    agg.value = conf.agg || "count";
    // A measure expression in place of the aggregate, the reference lines (avg, median, pNN, a target number) and a trend line.
    const text = (label, key, hint, short) => el("label", {}, el("span", { text: short }), el("input", { type: "text", "aria-label": label, placeholder: hint, value: conf[key] || "", spellcheck: "false", onchange: (e) => { conf[key] = e.target.value.trim(); this.changed(true); } }));
    const trend = el("label", { class: "check" }, el("input", { type: "checkbox", checked: conf.trend === "linear", onchange: (e) => { conf.trend = e.target.checked ? "linear" : ""; this.changed(true); } }), "Trend");
    const head = el("div", { class: "ui-toolbar", "aria-label": "Chart settings" }, kind, this.pick("X", conf, "x", () => true), this.pick("Y", conf, "y", (c) => NUMERIC.has(c.type) || ["heatmap", "scatter"].includes(conf.kind), conf.kind === "map" ? "Latitude" : "Rows"), agg, this.pick("Series", conf, "series", (c) => !RANGED(c.type), "None"),
      text("Measure expression", "expr", "sum(x) / count()", "Expr"), text("Reference lines", "ref", "avg, median, 5000", "Ref"), trend);
    const host = el("div", { class: "chartbox" }, head);
    this.panel.replaceChildren(host);
    const c = { mark: conf.kind || "bar", x: conf.x, y: conf.y, series: conf.series, agg: conf.agg || "count", expr: conf.expr || undefined, ref: conf.ref || undefined, trend: conf.trend || undefined };
    if ((!c.x && c.mark !== "gauge") || (["heatmap", "scatter", "candle", "box", "map"].includes(c.mark) && !c.y) || (c.mark === "sankey" && !c.series)) { host.append(el("p", { class: "empty", text: "Choose the columns to chart." })); return; }
    const plan = reduceOf(c, types, this.meta.total);
    const result = plan.op === "rows"
      ? await this.source.rows({ spec: { ...this.ask().spec, fields: plan.fields }, from: 0, count: plan.count })
      : plan.op === "aggregate" ? await this.source.aggregate({ spec: { ...this.ask().spec, measures: plan.measures }, by: [] })
      : await this.source.reduce({ ...this.ask(), reduce: plan.reduce });
    if (this.panelGen !== gen) return;
    try { await this.loadChart(); } catch (e) {
      if (this.panelGen !== gen) return;
      console.warn("vok-chart:", e);
      host.append(el("p", { class: "empty", text: "Charts are not available in this app." }));
      return;
    }
    if (this.panelGen !== gen) return;
    const chart = el("vok-chart", { "aria-label": this.getAttribute("aria-label") ? `${this.getAttribute("aria-label")} chart` : "Chart" });
    chart.view = { ...c, types, result };
    chart.addEventListener("pick", (e) => {
      this.pickFilters = e.detail.filters;
      this.publish();
      this.announce(e.detail.filters.length ? "Linked views filtered" : "Linked filter cleared");
    });
    host.append(chart);
  },
  /** The chart element's module, from the page's enhancement manifest (App.enhancement), once. */
  async loadChart() {
    if (customElements.get("vok-chart")) return;
    let entry = null;
    try { entry = JSON.parse(document.documentElement.dataset.elements || "[]").find((e) => e[0] === "vok-chart"); } catch {}
    if (!entry) throw new Error("Register the vok-chart enhancement in the app shell to draw charts.");
    await import(new URL(entry[1], location.href).href);
    await customElements.whenDefined("vok-chart");
  },
  /** The selection as a chart: its first column is X, its numeric columns are Y (summed by X). */
  chartSelection() {
    const q = norm(this.sel.ranges[0]), cols = this.model.columns().slice(q.c0, q.c1 + 1);
    const x = cols[0], y = cols.find((c, k) => k > 0 && NUMERIC.has(c.type));
    this.state.chart = { ...this.state.chart, x: x.name, y: y?.name, agg: y ? "sum" : "count", kind: RANGED(x.type) ? "line" : "bar" };
    this.setLayout("chart");
  },
});

if (typeof customElements !== "undefined" && !customElements.get("vok-grid")) customElements.define("vok-grid", VokGrid);
if (typeof customElements !== "undefined" && !customElements.get("vok-filter")) customElements.define("vok-filter", VokFilter);
