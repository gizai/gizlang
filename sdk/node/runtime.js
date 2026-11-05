// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The runtime of the JavaScript that compiler/javascript.giz generates from Gizlang: every builtin by its name
// (compiler/builtins.giz BUILTIN_NAMES) and the values of docs/internals/compiler.md#javascript-back-end. An i64 is a
// number, a u64 a number up to 2^53 - 1 and a bigint past it, an Option its value or undefined, a Result an Ok or an Err, a SIMD value an Array of its lanes.
// It holds no algorithm of a library: those stay .giz and are generated.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** A fault (language.md: Faults): what a Gizlang program stops with, as RangeError. CODE is its R code ("R003"). */
export class Fault extends RangeError {
    constructor(code, message) { super(`${code}: ${message}`); this.code = code; }
}
function fault(code, message) { throw new Fault(code, message); }

// Option: a value is itself, and undefined is none. A value that is itself an Option's none or a boxed one is boxed, so
// Option<Option<T>> keeps both levels.
class Some { constructor(value) { this.some = value; } }
export function some(value) { return value === undefined || value instanceof Some ? new Some(value) : value; }
export function value(option) {
    if (option === undefined) { fault("R005", "the Option has no value"); }
    return option instanceof Some ? option.some : option;
}
export function kind(option) { return option === undefined ? "none" : "some"; }
export function unwrap(option) { return value(option); }

// Result: an Ok or an Err, each with `kind` as a Gizlang union case has; generated methods go on Result's prototype.
export class Result {}
class Ok extends Result { constructor(v) { super(); this.kind = "ok"; this.value = v; } }
class Err extends Result { constructor(e) { super(); this.kind = "err"; this.error = e; } }
export function ok(v) { return new Ok(v); }
export function err(e) { return new Err(e); }

/** The error E of a Gizlang throw as a Result's err. A JavaScript Error (a fault, or a defect) is not one: it goes on. */
function errorOf(e) { if (e instanceof Error) { throw e; } return err(e); }
/** The Result of F, a call that throws in JavaScript: a raw call of a function that throws (checker FLAG_RAW). */
export function attempt(f) {
    try {
        const made = f();
        if (made instanceof Promise) { return made.then(ok, errorOf); }
        return ok(made);
    } catch (e) { return errorOf(e); }
}
const ABSENT = Symbol("absent");
class Early { constructor(result) { this.result = result; } }
/** `try o` of an Option: its value, or the enclosing function returns undefined (absent). */
export function tryOption(option) { if (option === undefined) { throw ABSENT; } return value(option); }
/** `try r` of a Result in a function that returns a Result: its value, or the function returns r (early). */
export function tryResult(result) { if (result.kind === "err") { throw new Early(result); } return result.value; }
/** `try r` of a Result in a function that throws, and its returned Result: the value, or a throw of the error. */
export function unwrapResult(result) { if (result.kind === "err") { throw result.error; } return result.value; }
export function absent(e) { if (e === ABSENT) { return undefined; } throw e; }
export function early(e) { if (e instanceof Early) { return e.result; } return errorOf(e); }

// Integers. An i64 is a number: its operators that JavaScript computes on 32 bits or as a float are these. A result
// past 2^53 is not exact as a number, and a checked one faults R003.
function small(a) { return a >= -0x80000000 && a <= 0x7fffffff; }
function exact(r) { if (!Number.isSafeInteger(r)) { fault("R003", "integer overflow"); } return r; }
function wide(r) { return Number(BigInt.asIntN(64, r)); }
export function and(a, b) { return small(a) && small(b) ? a & b : wide(BigInt(a) & BigInt(b)); }
export function or(a, b) { return small(a) && small(b) ? a | b : wide(BigInt(a) | BigInt(b)); }
export function xor(a, b) { return small(a) && small(b) ? a ^ b : wide(BigInt(a) ^ BigInt(b)); }
export function not(a) { return -a - 1; }
export function shl(a, n) { return exact(wide(BigInt(a) << BigInt(n & 63))); }
export function shr(a, n) { return wide(BigInt(a) >> BigInt(n & 63)); }
export function ushr(a, n) { return Number(BigInt.asUintN(64, BigInt(a)) >> BigInt(n & 63)); }
export function div(a, b) { if (b === 0) { fault("R002", "division by zero"); } return Math.trunc(a / b); }
export function mul(a, b) { return exact(a * b); }

// A u64 is a number up to 2^53 - 1 and a bigint past it: one form for each value, so `===`, `<` and Map keys work on
// both, and bytes, counts and small hashes stay numbers. Each operator but the comparisons is one of these.
const MAX_U64 = (1n << 64n) - 1n;
function unsigned(r) { return r <= 9007199254740991n ? Number(r) : r; }
function checkedU(r) { if (r < 0n || r > MAX_U64) { fault("R003", "integer overflow"); } return unsigned(r); }
function safe(a, b) { return typeof a === "number" && typeof b === "number"; }
export function addU(a, b) { if (safe(a, b)) { const r = a + b; if (r <= 9007199254740991) { return r; } } return checkedU(BigInt(a) + BigInt(b)); }
export function subU(a, b) { if (safe(a, b)) { if (b > a) { fault("R003", "integer overflow"); } return a - b; } return checkedU(BigInt(a) - BigInt(b)); }
export function mulU(a, b) { if (safe(a, b)) { const r = a * b; if (r <= 9007199254740991) { return r; } } return checkedU(BigInt(a) * BigInt(b)); }
export function divU(a, b) {
    if (b === 0 || b === 0n) { fault("R002", "division by zero"); }
    return safe(a, b) ? Math.floor(a / b) : unsigned(BigInt(a) / BigInt(b));
}
export function remU(a, b) {
    if (b === 0 || b === 0n) { fault("R002", "division by zero"); }
    return safe(a, b) ? a % b : unsigned(BigInt(a) % BigInt(b));
}
function low(a) { return typeof a === "number" && a <= 0x7fffffff; }
function count(n) { return typeof n === "number" ? n & 63 : Number(n & 63n); }
export function andU(a, b) { return low(a) && low(b) ? a & b : unsigned(BigInt(a) & BigInt(b)); }
export function orU(a, b) { return low(a) && low(b) ? a | b : unsigned(BigInt(a) | BigInt(b)); }
export function xorU(a, b) { return low(a) && low(b) ? a ^ b : unsigned(BigInt(a) ^ BigInt(b)); }
export function shlU(a, n) { const k = count(n); return low(a) && k < 22 ? a * 2 ** k : unsigned(BigInt.asUintN(64, BigInt(a) << BigInt(k))); }
export function shrU(a, n) { const k = count(n); if (low(a)) { return k > 30 ? 0 : a >>> k; } return unsigned(BigInt(a) >> BigInt(k)); }
export function notU(a) { return unsigned(BigInt.asUintN(64, ~BigInt(a))); }

// Values.
/** `a === b` of bytes, records and arrays: by value, as Gizlang compares them. */
export function equal(a, b) {
    if (a === b) { return true; }
    if (a instanceof Uint8Array && b instanceof Uint8Array) {
        if (a.length !== b.length) { return false; }
        for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) { return false; } }
        return true;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) { return false; }
        for (let i = 0; i < a.length; i++) { if (!equal(a[i], b[i])) { return false; } }
        return true;
    }
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") { return false; }
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) { return false; }
    for (const k of keys) { if (!equal(a[k], b[k])) { return false; } }
    return true;
}
/** B with EXTRA more bytes at its end, for `out += part` and `out.push(x)`: a view over the same memory when B ends where
 * its buffer's bytes in use end and the buffer has room, else a copy with room to double. So a loop of appends is linear.
 * A view that does not own the end (one an append left behind) copies: an append never writes over another value. */
function grown(b, extra) {
    const memory = b.buffer; const end = b.byteOffset + b.length;
    if ((memory.$used ?? memory.byteLength) === end && end + extra <= memory.byteLength) {
        memory.$used = end + extra; return new Uint8Array(memory, b.byteOffset, b.length + extra);
    }
    const room = new ArrayBuffer(Math.max(16, 2 * (b.length + extra)));
    const out = new Uint8Array(room, 0, b.length + extra); out.set(b, 0); room.$used = out.length; return out;
}
/** `a + b` of bytes. */
export function concat(a, b) { const out = grown(a, b.length); out.set(b, a.length); return out; }
/** `b[i]` of bytes: a u64, so a number. */
export function byteOf(b, i) { if (i < 0 || i >= b.length) { fault("R001", "index out of range"); } return b[i]; }
/** `b[i] = x` of bytes. */
export function setByte(b, i, x) { if (i < 0 || i >= b.length) { fault("R001", "index out of range"); } b[i] = Number(x); }
export function base64(text) { return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); }
/** An enum's object, with each number member's reverse (`Color[0]` is "Red"), as TypeScript makes it. */
export function enumOf(members) {
    for (const [k, v] of Object.entries(members)) { if (typeof v === "number") { members[v] = k; } }
    return Object.freeze(members);
}
/** Method NAME of class TYPE: the generated free function FN of its receiver; a `mut` receiver (BOXED) is a box `{ v }`
 * of it, as a `mut` parameter is. */
export function method(type, name, fn, boxed = false) {
    // A builtin type (by its word, "string") has no class of its own: its methods are this table's, for send.
    if (typeof type === "string") { (builtins[type] ??= {})[name] = boxed ? (self, ...rest) => fn({ v: self }, ...rest) : fn; return; }
    const value = boxed ? function (...rest) { return fn({ v: this }, ...rest); } : function (...rest) { return fn(this, ...rest); };
    Object.defineProperty(type.prototype, name, { value, writable: true, configurable: true });
}
const builtins = {};
/** The words of VALUE's builtin type, most specific first: a number is an i64 when it is whole, else an f64. */
function builtinWords(value) {
    switch (typeof value) {
        case "string": return ["string"];
        case "boolean": return ["bool"];
        case "bigint": return ["u64"];
        case "number": return Number.isInteger(value) ? ["i64", "f64", "u64"] : ["f64"];
    }
    return value instanceof Uint8Array ? ["bytes"] : Array.isArray(value) ? ["Vec"] : [];
}
/** Method NAME of VALUE with ARGS, found at run time: a generic body's call, which one body makes for every type. */
export function send(value, name, ...args) {
    if (value !== null && typeof value === "object" && typeof value[name] === "function" && !(value instanceof Uint8Array) && !Array.isArray(value)) {
        return value[name](...args);
    }
    for (const word of builtinWords(value)) { const fn = builtins[word]?.[name]; if (fn !== undefined) { return fn(value, ...args); } }
    throw new TypeError(`no method ${name} on ${typeof value}`);
}
/** Accessor NAME (`get` or `set`) of class TYPE: FN of its receiver. */
export function accessor(type, name, which, fn) {
    const held = Object.getOwnPropertyDescriptor(type.prototype, name) ?? { configurable: true };
    if (which === "get") { held.get = function () { return fn(this); }; }
    else { held.set = function (v) { fn(this, v); }; }
    Object.defineProperty(type.prototype, name, held);
}

// Strings: `.length`, indexes and slices count UTF-16 code units in both languages; the byte members count UTF-8 bytes.
// On an ASCII string they are the code-unit operations; on another, its UTF-8 (the last one is kept).
let heldText = ""; let heldBytes = new Uint8Array(0);
function utf8Of(s) { if (s !== heldText) { heldText = s; heldBytes = encoder.encode(s); } return heldBytes; }
function ascii(s) { for (let i = 0; i < s.length; i++) { if (s.charCodeAt(i) > 127) { return false; } } return true; }
export function byteLength(s) { return ascii(s) ? s.length : utf8Of(s).length; }
export function byteAt(s, i) {
    if (ascii(s)) { if (i < 0 || i >= s.length) { fault("R001", "index out of range"); } return s.charCodeAt(i); }
    return byteOf(utf8Of(s), i);
}
export function byteSlice(s, start, end = undefined) {
    if (ascii(s)) { return s.slice(start, end); }
    const b = utf8Of(s); return decoder.decode(b.subarray(start, end ?? b.length));
}
function find(b, t, from, last) {
    const n = b.length - t.length;
    for (let i = last ? Math.min(from, n) : from; last ? i >= 0 : i <= n; i += last ? -1 : 1) {
        let j = 0; while (j < t.length && b[i + j] === t[j]) { j++; }
        if (j === t.length) { return i; }
    }
    return -1;
}
export function byteIndexOf(s, t, from = 0) {
    if (ascii(s) && ascii(t)) { return s.indexOf(t, from); }
    return find(encoder.encode(s), encoder.encode(t), from, false);
}
export function byteLastIndexOf(s, t, from = Infinity) {
    if (ascii(s) && ascii(t)) { return s.lastIndexOf(t, from); }
    const b = encoder.encode(s); return find(b, encoder.encode(t), Math.min(from, b.length), true);
}

// The builtins, by name.
export function len(x) { return typeof x === "string" ? byteLength(x) : x.length; }
export function utf8(s) { return encoder.encode(s); }
export function string(x) {
    if (x instanceof Uint8Array) { return decoder.decode(x); }
    if (x instanceof Some) { return string(x.some); }
    return String(x);
}
export function i64(x) {
    if (typeof x === "bigint") { return Number(BigInt.asIntN(64, x)); }
    if (typeof x === "boolean") { return x ? 1 : 0; }
    if (!Number.isFinite(x)) { fault("R003", "not an integer"); }
    return Math.trunc(x);
}
export function u64(x) {
    if (typeof x === "bigint") { return unsigned(BigInt.asUintN(64, x)); }
    if (typeof x === "boolean") { return x ? 1 : 0; }
    if (x < 0 || !Number.isFinite(x)) { fault("R003", "integer overflow"); }
    return Math.trunc(x) <= 9007199254740991 ? Math.trunc(x) : unsigned(BigInt.asUintN(64, BigInt(Math.trunc(x))));
}
export function f64(x) { return Number(x); }
export function assert(test) { if (!test) { fault("R004", "assertion failed"); } return true; }
export function print(text) { console.log(text); return true; }
export function printError(text) { console.error(text); return true; }
export function sqrt(x) { return lanes1(x, Math.sqrt); }
export function wrappingAdd(a, b) { return wide(BigInt(a) + BigInt(b)); }
export function wrappingAddU(a, b) { return unsigned(BigInt.asUintN(64, BigInt(a) + BigInt(b))); }
export function wrappingSub(a, b) { return wide(BigInt(a) - BigInt(b)); }
export function wrappingSubU(a, b) { return unsigned(BigInt.asUintN(64, BigInt(a) - BigInt(b))); }
export function wrappingMul(a, b) { return wide(BigInt(a) * BigInt(b)); }
export function wrappingMulU(a, b) { return unsigned(BigInt.asUintN(64, BigInt(a) * BigInt(b))); }
export function mulHigh(a, b) { return wide((BigInt(a) * BigInt(b)) >> 64n); }
export function mulHighU(a, b) { return unsigned((BigInt(a) * BigInt(b)) >> 64n); }
export function vec(...items) { return items; }
export function emptyVec() { return []; }
export function withCapacity(n) { return []; }
export function filled(n, x) { return Array.from({ length: n }, () => x); }
export function push(v, x) {
    if (v instanceof Uint8Array) { const out = grown(v, 1); out[v.length] = Number(x); return out; }
    v.push(x); return v;
}
export function _map(v, f) { return v.map((x) => f(x)); }
export function slice(v, start, end = undefined) {
    if (start < 0 || (end !== undefined && (end < start || end > v.length))) { fault("R001", "slice out of range"); }
    return v.slice(start, end);
}
export function _truncate(v, n) { v.length = Math.min(v.length, n); return v; }
export function _rotate(v, from, to, shift) {
    const part = v.slice(from, to); const n = part.length; if (n === 0) { return v; }
    const k = ((shift % n) + n) % n;
    for (let i = 0; i < n; i++) { v[from + ((i + k) % n)] = part[i]; }
    return v;
}
export function _move(x) { return x; }
export function prefetch() { return true; }
export function _read_u64(b, at) {
    if (at < 0 || at + 8 > b.length) { fault("R001", "index out of range"); }
    return unsigned(new DataView(b.buffer, b.byteOffset + at, 8).getBigUint64(0, true));
}
const bits = new DataView(new ArrayBuffer(8));
export function f64_bits(x) { bits.setFloat64(0, x, true); return unsigned(bits.getBigUint64(0, true)); }
export function f64_from_bits(u) { bits.setBigUint64(0, BigInt(u), true); return bits.getFloat64(0, true); }
export function f32_bits(x) { bits.setFloat32(0, x, true); return bits.getUint32(0, true); }
export function f32_from_bits(u) { bits.setUint32(0, Number(BigInt(u) & 0xffffffffn), true); return bits.getFloat32(0, true); }
export { f64_bits as f64Bits, f64_from_bits as f64FromBits, f32_bits as f32Bits, f32_from_bits as f32FromBits };
export function trailingZeros(u) { u = BigInt(u); if (u === 0n) { return 64; } let n = 0; while ((u & 1n) === 0n) { u >>= 1n; n++; } return n; }
export function leadingZeros(u) { u = BigInt(u); let n = 64; while (u > 0n) { u >>= 1n; n--; } return n; }
export function countOnes(u) { u = BigInt(u); let n = 0; while (u > 0n) { n += Number(u & 1n); u >>= 1n; } return n; }

// SIMD: a value is an Array of its lanes, and each operation a loop over them.
/** A SIMD value of LANES lanes: the values given, or one value in every lane. */
export function simd(lanes, ...values) { return values.length === 1 ? filled(lanes, values[0]) : values; }
function lanes1(x, f) { return Array.isArray(x) ? x.map(f) : f(x); }
function lanes2(a, b, f) { return Array.isArray(a) ? a.map((x, i) => f(x, Array.isArray(b) ? b[i] : b)) : f(a, b); }
/** Operator OPERATOR of SIMD values A and B, lane by lane; a comparison gives a mask of bools. */
export function lanewise(operator, a, b) {
    const f = {
        "+": (x, y) => x + y, "-": (x, y) => x - y, "*": (x, y) => x * y, "/": (x, y) => x / y,
        "&": (x, y) => x & y, "|": (x, y) => x | y, "^": (x, y) => x ^ y, "<<": (x, y) => x << y, ">>": (x, y) => x >> y,
        "===": (x, y) => x === y, "!==": (x, y) => x !== y, "<": (x, y) => x < y, "<=": (x, y) => x <= y,
        ">": (x, y) => x > y, ">=": (x, y) => x >= y, "&&": (x, y) => x && y, "||": (x, y) => x || y,
    }[operator];
    return lanes2(a, b, f);
}
export function select(mask, a, b) { return mask.map((m, i) => (m ? a[i] : b[i])); }
export function any(mask) { return mask.some((m) => m); }
export function all(mask) { return mask.every((m) => m); }
export function bitmask(mask) { let u = 0n; mask.forEach((m, i) => { if (m) { u |= 1n << BigInt(i); } }); return unsigned(u); }
export function lookup(table, index) { return index.map((i) => table[Number(i)] ?? 0); }
export function shuffle(a, index) { return index.map((i) => a[Number(i)]); }
export function reduceAdd(v) { return v.reduce((x, y) => x + y); }
export function reduceMin(v) { return v.reduce((x, y) => (y < x ? y : x)); }
export function reduceMax(v) { return v.reduce((x, y) => (y > x ? y : x)); }
export function min(a, b) { return lanes2(a, b, (x, y) => (y < x ? y : x)); }
export function max(a, b) { return lanes2(a, b, (x, y) => (y > x ? y : x)); }
export function abs(a) { return lanes1(a, (x) => (x < 0 ? -x : x)); }
export function fma(a, b, c) { return Array.isArray(a) ? a.map((x, i) => x * b[i] + c[i]) : a * b + c; }
export function saturatingAdd(a, b) { return lanes2(a, b, (x, y) => x + y); }
export function saturatingSub(a, b) { return lanes2(a, b, (x, y) => (typeof x === "bigint" && y > x ? 0n : x - y)); }
export function floor(a) { return lanes1(a, Math.floor); }
export function ceil(a) { return lanes1(a, Math.ceil); }
export function round(a) {
    return lanes1(a, (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; });
}

// Memory: a Ref of an object is the object, and of another value a box; the collector is JavaScript's.
class Box { constructor(v) { this.v = v; } }
function boxed(x) { return x === null || typeof x !== "object" || Array.isArray(x) || x instanceof Uint8Array; }
export function _ref_create(x) { return boxed(x) ? new Box(x) : x; }
export function _ref_load(r) { return r instanceof Box ? r.v : r; }
export function _ref_store(r, x) { if (r instanceof Box) { r.v = x; } else { Object.assign(r, x); } return true; }
export function _ref_same(a, b) { return a === b; }
export function _ref_take(r) { return _ref_load(r); }
export function _ref_upgrade(r) { return r; }
export function _gc_collect() { return 0; }
export function _gc_live() { return 0; }
const cells = new Map();
/** The cell of module `let` NAME (core moduleGet), made with INITIAL on its first use. */
export async function _live_bind(name, initial) {
    if (!cells.has(name)) { cells.set(name, _ref_create(initial)); }
    return cells.get(name);
}
export function _budgeted(grant, f) { return f(); }

// Tasks: one thread, so a task is a Promise and a thread is a task (Task.thread is Task.spawn on Node).
const tasks = new Map(); let nextTask = 1;
export async function _task_spawn(work) {
    const id = nextTask++; const task = { value: undefined, fault: 0, cancelled: false };
    task.done = Promise.resolve().then(work).then(
        (v) => { task.value = v; },
        (e) => { task.fault = e instanceof Fault ? 1 : 2; task.error = e; },
    );
    tasks.set(id, task); return id;
}
export async function _task_join(id) { const task = tasks.get(id); await task.done; return task.fault; }
export async function _task_take(id) { const task = tasks.get(id); tasks.delete(id); return task.value; }
export async function _task_cancel(id) { const task = tasks.get(id); if (task === undefined) { return false; } task.cancelled = true; return true; }
export async function _task_sleep(ms) { await new Promise((done) => setTimeout(done, ms)); return true; }
export async function _task_yield() { await new Promise((done) => setImmediate(done)); return true; }
export async function _task_now() { return Date.now(); }
export { _task_spawn as _thread_spawn, _task_join as _thread_join, _task_take as _thread_take };
export async function _parallel(count, chunk, body = undefined) {
    if (body === undefined) { const out = []; for (let i = 0; i < count; i++) { out.push(await chunk(i)); } return out; }
    let made; for (let at = 0; at < count; at += chunk) { made = await body(at, Math.min(count, at + chunk)); } return made;
}

// Channels: a queue each of at most its capacity (runtime/task.c gizlang_channel_create). A wait is a Promise resolved by
// the next change: a send or a take, or the close. One thread runs here, so a crossing channel is a channel. A cell is a
// channel of capacity 1 whose send with KEEP replaces its value and whose take with KEEP leaves it; `version` counts
// the values it has held (gizlang/sys/task gizlang_cell_version).
const channels = new Map(); let nextChannel = 1;
function changed(c, sent) { for (const wake of c.waiting.splice(0)) { wake(); } if (sent) { for (const fn of c.watchers.splice(0)) { queueMicrotask(fn); } } }
export async function _channel_create(capacity, crossing) {
    if (!(capacity >= 1 && capacity <= 1 << 24)) { fault("R004", "assertion failed"); }
    const id = nextChannel++; channels.set(id, { items: [], capacity, closed: false, waiting: [], watchers: [], version: 0 }); return id;
}
export async function _channel_send(id, value, keep = false) {
    const c = channels.get(id);
    if (keep && c !== undefined && !c.closed) { c.items = [value]; c.version += 1; changed(c, true); return true; }
    while (c !== undefined && !c.closed && c.items.length >= c.capacity) { await new Promise((wake) => c.waiting.push(wake)); }
    if (c === undefined || c.closed) { return false; }
    c.items.push(value); c.version += 1; changed(c, true); return true;
}
export async function _channel_try_send(id, value) {
    const c = channels.get(id); if (c === undefined || c.closed || c.items.length >= c.capacity) { return false; }
    c.items.push(value); c.version += 1; changed(c, true); return true;
}
export async function _channel_wait(id) {
    const c = channels.get(id);
    while (c !== undefined && c.items.length === 0 && !c.closed) { await new Promise((wake) => c.waiting.push(wake)); }
    return c !== undefined && c.items.length > 0;
}
export async function _channel_take(id, keep = false) {
    const c = channels.get(id); if (keep) { return c.items[0]; }
    const v = c.items.shift(); changed(c, false); return v;
}
/** The channel ID's state, for the leaf of gizlang/sys/task (node/sys/task.js); undefined once there is none. */
export function channelOf(id) { return channels.get(id); }
/** A Promise resolved at the next change of channel C (a send, a take or the close). */
export function nextChange(c) { return new Promise((wake) => c.waiting.push(wake)); }
export async function _channel_close(id) {
    const c = channels.get(id); if (c === undefined || c.closed) { return false; }
    c.closed = true; changed(c, true); return true;
}
export async function _channel_exchange(to, back, value) { await _channel_send(to, value); await _channel_wait(back); return _channel_take(back); }
export { _channel_send as _channel_respond, _channel_take as _channel_take_local };
/** Runs FN once, later, at the next send to channel ID or its close, or at once (later) when a value waits or it is
 * closed (runtime/task.c gizlang_channel_watch). False when there is no channel ID. */
export function onSend(id, fn) {
    const c = channels.get(id); if (c === undefined) { return false; }
    if (c.items.length > 0 || c.closed) { queueMicrotask(fn); } else { c.watchers.push(fn); }
    return true;
}

// Schemas are the native heap's layout: they have no meaning on Node.
export function _schema() { throw new Error("not on node: _schema"); }
export function _describe() { throw new Error("not on node: _describe"); }
export function _flatten() { throw new Error("not on node: _flatten"); }
export function _unflatten() { throw new Error("not on node: _unflatten"); }
export function aesRound() { throw new Error("not on node: aesRound"); }
export function aesRoundLast() { throw new Error("not on node: aesRoundLast"); }
export function clmul() { throw new Error("not on node: clmul"); }
