// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The runtime of the JavaScript that compiler/javascript.giz generates from Gizlang: every builtin by its name
// (compiler/builtins.giz BUILTIN_NAMES) and the values of docs/internals/compiler.md#javascript-back-end. An i64 is a
// number, a u64 a number up to 2^53 - 1 and a bigint past it, an Option its value or undefined, a Result an Ok or an Err, a SIMD value an Array of its lanes.
// It holds no algorithm of a library: those stay .giz and are generated.
import { AsyncLocalStorage } from "node:async_hooks";

const encoder = new TextEncoder();
const NodeBuffer = globalThis.Buffer;
/** The UTF-8 bytes of S as a plain Uint8Array: Buffer.from where there is one (Node, Bun), 5x TextEncoder on a short
 * text (240 ns a call, Node 24); a view over its memory, since a Buffer's `slice` is a view and runtime copy needs a copy. */
function encodeText(s) {
    if (NodeBuffer === undefined) { return encoder.encode(s); }
    const b = NodeBuffer.from(s, "utf8"); return new Uint8Array(b.buffer, b.byteOffset, b.length);
}
const decoder = new TextDecoder();

/** A fault (language.md: Faults): what a Gizlang program stops with, as RangeError. CODE is its R code ("R003"). */
export class Fault extends RangeError {
    constructor(code, message) { super(`${code}: ${message}`); this.code = code; }
}
function fault(code, message) { throw new Fault(code, message); }
/** Whether E is a fault or a JavaScript defect: an Error that is no Gizlang error record. A record with a text `message`
 * (projection.giz messageField) extends Error, so a .ts caller's `e instanceof Error` holds as on giz, and is marked
 * `$failure`. Such a value goes on past a Gizlang catch; a record is caught. */
export function faulted(e) { return e instanceof Error && e.constructor.$failure !== true; }
/** The fault number of E, as a task reports it (runtime/process.c fault_name): a Fault's own, 9 for an exhausted stack
 * (V8's RangeError), and 4 for any other value thrown out (R004). */
function faultCode(e) {
    if (e instanceof Fault) { return Number(e.code.slice(1)); }
    return e instanceof RangeError && e.message.includes("call stack") ? 9 : 4;
}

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
export class Result { static $record = true; }
class Ok extends Result { constructor(v) { super(); this.kind = "ok"; this.value = v; } }
class Err extends Result { constructor(e) { super(); this.kind = "err"; this.error = e; } }
export function ok(v) { return new Ok(v); }
export function err(e) { return new Err(e); }

/** The error E of a Gizlang throw as a Result's err. A JavaScript Error (a fault, or a defect) is not one: it goes on. */
function errorOf(e) { if (faulted(e)) { throw e; } return err(e); }
/** The Result of F, a call that throws in JavaScript: a raw call of a function that throws (checker FLAG_RAW). */
export function attempt(f) {
    try {
        const made = f();
        if (made instanceof Promise) { return made.then(ok, errorOf); }
        return ok(made);
    } catch (e) { return errorOf(e); }
}
/** The Result of an interface method's call F (projection.giz): what an implementation returns that is a Result, or a
 * throwing implementation's value or error. */
export function result(f) {
    const made = (m) => m instanceof Result ? m : ok(m);
    try {
        const r = f();
        if (r instanceof Promise) { return r.then(made, errorOf); }
        return made(r);
    } catch (e) { return errorOf(e); }
}
/** Function F as one that returns the Result of its call (result): a throwing function passed as a generic's
 * type-parameter value, whose call natively is that Result (projection.giz callArguments). */
export function resulting(f) { return (...args) => result(() => f(...args)); }
const ABSENT = Symbol("absent");
class Early { constructor(result) { this.result = result; } }
/** `try o` of an Option: its value, or the enclosing function returns undefined (absent). */
export function tryOption(option) { if (option === undefined) { throw ABSENT; } return value(option); }
/** `try r` of a Result in a function that returns a Result: its value, or the function returns r (early). */
export function tryResult(result) { if (result.kind === "err") { throw new Early(result); } return result.value; }
/** `try r` of a Result in a function that throws, and its returned Result: the value, or a throw of the error. */
export function unwrapResult(result) { if (result.kind === "err") { throw result.error; } return result.value; }
/** `try x` of a union of the program's own: x's FIELD when x is the first case KIND, else the function returns x
 * (early), as the case of the same name of its own union. */
export function tryCase(x, kind, field) { if (x.kind !== kind) { throw new Early(x); } return field === "" ? undefined : x[field]; }
export function absent(e) { if (e === ABSENT) { return undefined; } throw e; }
export function early(e) { if (e instanceof Early) { return e.result; } return errorOf(e); }
/** E as a function that throws ends with it: an early return's Result (tryResult past a catch) throws its error. */
export function unearly(e) { return e instanceof Early ? e.result.error : e; }
/** E as a Gizlang catch takes it: a fault (a JavaScript Error), an early return and an absent value go on. */
export function caught(e) { if (faulted(e) || e instanceof Early || e === ABSENT) { throw e; } return e; }

// Integers. An i64 is a number: its operators that JavaScript computes on 32 bits or as a float are these. A result
// past 2^53 is not exact as a number, and a checked one faults R003.
function small(a) { return a >= -0x80000000 && a <= 0x7fffffff; }
function exact(r) { if (!Number.isSafeInteger(r)) { fault("R003", "integer overflow"); } return r; }
/** The fault of an i64 sum past 2^53 (projection.giz scriptBinary checks the range inline). */
export function overflow() { fault("R003", "integer overflow"); }
/** X stored into a cell of BITS (i8..i32, u8..u32): it must fit, as on the native target (projection.giz narrowOpen). */
export function narrow(x, bits, signed) {
    const least = signed ? -(2 ** (bits - 1)) : 0; const most = signed ? 2 ** (bits - 1) - 1 : 2 ** bits - 1;
    if (x < least || x > most) { fault("R003", "integer overflow"); }
    return x;
}
function wide(r) { return Number(BigInt.asIntN(64, r)); }
// A safe integer is HIGH * 2^32 + LOW, HIGH within 22 bits signed and LOW 32 bits unsigned (two's complement of the 64-bit
// value), so a bit operation is one on each half: exact for every i64 a number holds, with no bigint.
const high = (a) => Math.floor(a / TWO32);
export function and(a, b) { return small(a) && small(b) ? a & b : (high(a) & high(b)) * TWO32 + (((a >>> 0) & (b >>> 0)) >>> 0); }
export function or(a, b) { return small(a) && small(b) ? a | b : (high(a) | high(b)) * TWO32 + (((a >>> 0) | (b >>> 0)) >>> 0); }
export function xor(a, b) { return small(a) && small(b) ? a ^ b : (high(a) ^ high(b)) * TWO32 + (((a >>> 0) ^ (b >>> 0)) >>> 0); }
export function not(a) { return -a - 1; }
export function shl(a, n) {
    const k = count(n); const r = a * 2 ** k;
    return Number.isSafeInteger(r) ? r : exact(wide(BigInt(a) << BigInt(k)));
}
// An arithmetic shift right is a division by 2^k rounded down: exact for a number.
export function shr(a, n) { return Math.floor(a / 2 ** count(n)); }
export function ushr(a, n) { const k = count(n); return a >= 0 ? Math.floor(a / 2 ** k) : Number(BigInt.asUintN(64, BigInt(a)) >> BigInt(k)); }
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
// A shift count outside 0..63 faults R005, as on the native target.
function count(n) { const k = Number(n); if (!(k >= 0 && k <= 63)) { fault("R005", "shift count out of range"); } return k; }
// A u64 held as a number is below 2^53: its halves are taken as an i64's are (and).
export function andU(a, b) { return low(a) && low(b) ? a & b : safe(a, b) ? and(a, b) : unsigned(BigInt(a) & BigInt(b)); }
export function orU(a, b) { return low(a) && low(b) ? a | b : safe(a, b) ? or(a, b) : unsigned(BigInt(a) | BigInt(b)); }
export function xorU(a, b) { return low(a) && low(b) ? a ^ b : safe(a, b) ? xor(a, b) : unsigned(BigInt(a) ^ BigInt(b)); }
export function shlU(a, n) {
    const k = count(n);
    if (typeof a === "number") { const r = a * 2 ** k; if (r <= 9007199254740991) { return r; } }
    return unsigned(BigInt.asUintN(64, BigInt(a) << BigInt(k)));
}
export function shrU(a, n) { const k = count(n); return typeof a === "number" ? Math.floor(a / 2 ** k) : unsigned(BigInt(a) >> BigInt(k)); }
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
/** `v.length = k` of a Vec or bytes: V cut to its first K cells; K past the end faults R001. A cut bytes is a view whose
 * end is not its buffer's, so its next append copies and a value that shares the bytes keeps them (grown). */
export function cut(v, k) {
    const n = Number(k); if (!(n >= 0 && n <= v.length)) { fault("R001", "index out of range"); }
    if (v instanceof Uint8Array) { return v.subarray(0, n); }
    v.length = n; return v;
}
/** `b[i]` of bytes: a u64, so a number. */
export function byteOf(b, i) { if (i < 0 || i >= b.length) { fault("R001", "index out of range"); } return b[i]; }
/** `b[i] = x` of bytes. A SIMD value (an Array of lanes) stores each lane from I on, as a vector store does. */
export function setByte(b, i, x) {
    const n = Array.isArray(x) ? x.length : 1;
    if (i < 0 || i + n > b.length) { fault("R001", "index out of range"); }
    if (n === 1 && !Array.isArray(x)) { b[i] = byte(x); return; }
    for (let k = 0; k < n; k++) { b[i + k] = byte(x[k]); }
}
/** `v[i]` of a Vec or a SIMD value: an index past the end faults R001, as on the native target. */
export function at(v, i) { if (!(i >= 0 && i < v.length)) { fault("R001", "index out of range"); } return v[i]; }
/** `v[i] = x` of a Vec or a SIMD value: it writes a cell there is, never grows V. */
export function setAt(v, i, x) { if (!(i >= 0 && i < v.length)) { fault("R001", "index out of range"); } v[i] = x; }
/** X as a byte of bytes: above 255 faults R003. */
function byte(x) { const n = Number(x); if (!(n >= 0 && n <= 255)) { fault("R003", "not a byte"); } return n; }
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
/** Registrations (method, accessor) whose type a cycle of imports has not made yet: its module runs them (settle). */
const waiting = [];
/** Runs REGISTER now, or once the module of the type it names has made it: a ReferenceError is that type in its
 * temporal dead zone. */
export function later(register) {
    try { register(); } catch (e) { if (!(e instanceof ReferenceError)) { throw e; } waiting.push(register); }
}
/** Runs the registrations that wait (later) whose types are made now: a module calls it once its classes are. */
export function settle() {
    for (let at = 0; at < waiting.length;) {
        try { waiting[at](); waiting.splice(at, 1); } catch (e) { if (!(e instanceof ReferenceError)) { throw e; } at += 1; }
    }
}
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
/** The method table of a type argument whose caller passed none (a host's call of a generic, which has no types): each
 * method is found at run time by its receiver's value (send). A generic body calls `(T$ ?? $.dynamic).name(value, ...)`
 * (projection.giz dispatchCallee); its compiled callers pass the table of the type's own methods. */
/** `await P` of gizlang/task: OWN(P) for its Promise (a record that holds its `_task`), else P, which the host awaited. A
 * host's fetch Response (a .ts handler's `Response.json(...)`) becomes gizlang/node's Response, whose body is read. */
export function awaited(p, own) {
    if (p !== null && typeof p === "object" && "_task" in p) { return own(p); }
    if (typeof globalThis.Response === "function" && p instanceof globalThis.Response) { return hostResponse(p); }
    return p && typeof p.then === "function" ? interruptible(p) : p;
}
async function hostResponse(r) {
    const N = await import("../node.js");
    const pairs = []; for (const [name, value] of r.headers) { pairs.push({ first: name, second: value }); }
    return new N.Response(r.status, r.ok, r.statusText, new N.Headers(pairs), new Uint8Array(await r.arrayBuffer()));
}
export const dynamic = new Proxy({}, { get: (_, name) => (value, ...args) => send(value, name, ...args) });
/** As dynamic, for a method with a `mut` receiver: it takes the box `{ v }` of the receiver. */
export const dynamicBoxed = new Proxy({}, { get: (_, name) => (box, ...args) => send(box.v, name, ...args) });
/** Method NAME of VALUE as a function value, bound to VALUE (projection.giz storedValue: an interface method's value). */
export function bound(value, name) { return (...args) => send(value, name, ...args); }
/** Accessor NAME (`get` or `set`) of class TYPE: FN of its receiver. */
export function accessor(type, name, which, fn) {
    const held = Object.getOwnPropertyDescriptor(type.prototype, name) ?? { configurable: true };
    if (which === "get") { held.get = function () { return fn(this); }; }
    else { held.set = function (v) { fn(this, v); }; }
    Object.defineProperty(type.prototype, name, held);
}

// Strings: `.length`, indexes and slices count UTF-16 code units in both languages; the byte members count UTF-8 bytes.
// On an ASCII string they are the code-unit operations; on another, its UTF-8. The answers for the last long text are
// kept: a lexer asks byteAt of each byte of one text, between questions about short ones. Short texts are not kept, so
// they never push the long one out: one slot for all made minifying the kernel quadratic (seconds before the first
// request).
const SHORT = 256;
const NON_ASCII = /[^\x00-\x7f]/;
let heldText = ""; let heldBytes = new Uint8Array(0); let askedText = ""; let askedAscii = true;
function utf8Of(s) {
    if (s.length < SHORT) { return encodeText(s); }
    if (s !== heldText) { heldText = s; heldBytes = encodeText(s); }
    return heldBytes;
}
function ascii(s) {
    if (s.length >= SHORT && s === askedText) { return askedAscii; }
    // A native regex scan from 16 characters: 3x the loop at 300 characters (Node 24, 2026-11-08); the loop wins below.
    let plain = true;
    if (s.length >= 16) { plain = !NON_ASCII.test(s); }
    else { for (let i = 0; i < s.length; i++) { if (s.charCodeAt(i) > 127) { plain = false; break; } } }
    if (s.length >= SHORT) { askedText = s; askedAscii = plain; }
    return plain;
}
export function byteLength(s) { return ascii(s) ? s.length : utf8Of(s).length; }
export function byteAt(s, i) {
    if (ascii(s)) { if (i < 0 || i >= s.length) { fault("R001", "index out of range"); } return s.charCodeAt(i); }
    return byteOf(utf8Of(s), i);
}
export function byteSlice(s, start, end = undefined) {
    // A slice stays in the text (R001) and may not split a character: neither end is a continuation byte.
    const plain = ascii(s); const b = plain ? undefined : utf8Of(s); const size = plain ? s.length : b.length;
    const last = end ?? size;
    if (start < 0 || last < start || last > size || (!plain && ((b[start] & 0xc0) === 0x80 || (b[last] & 0xc0) === 0x80))) {
        fault("R001", "the slice is out of the text or splits a character");
    }
    return plain ? s.slice(start, last) : decoder.decode(b.subarray(start, last));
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
    return find(encodeText(s), encodeText(t), from, false);
}
export function byteLastIndexOf(s, t, from = Infinity) {
    if (ascii(s) && ascii(t)) { return s.lastIndexOf(t, from); }
    const b = encodeText(s); return find(b, encodeText(t), Math.min(from, b.length), true);
}

// The builtins, by name.
export function len(x) { return typeof x === "string" ? byteLength(x) : x.length; }
export function utf8(s) { return encodeText(s); }
export function string(x) {
    // Each ill-formed part of the bytes is U+FFFD, as on the native target (gizlang/runtime utf8Text).
    if (x instanceof Uint8Array) { return decoder.decode(x); }
    if (x instanceof Some) { return string(x.some); }
    return String(x);
}
export function i64(x) {
    // A u64 past 2^63 does not fit (R003); one past 2^53 has no exact number here (the host limit, R003 too).
    if (typeof x === "bigint") { return exact(Number(x)); }
    if (typeof x === "boolean") { return x ? 1 : 0; }
    if (!Number.isFinite(x)) { fault("R003", "not an integer"); }
    return exact(Math.trunc(x));
}
export function u64(x) {
    if (typeof x === "bigint") { return unsigned(BigInt.asUintN(64, x)); }
    if (typeof x === "boolean") { return x ? 1 : 0; }
    if (x < 0 || !Number.isFinite(x)) { fault("R003", "integer overflow"); }
    return Math.trunc(x) <= 9007199254740991 ? Math.trunc(x) : unsigned(BigInt.asUintN(64, BigInt(Math.trunc(x))));
}
export function f64(x) { return Number(x); }
/** The entry's MAIN as giz runs it (language.md): a number it returns is the exit status; a fault, or a value thrown out
 * of it (R004), prints `runtime RNNN` as the native runtime does and exits 1. */
// main(sys: System) takes the ambient System; gizlang/system imports this module, so it loads late.
export async function run(main) {
    let status;
    try { status = await (main.length > 0 ? main(await (await import("gizlang/system")).ambient()) : main()); } catch (e) {
        console.error(`gizlang: ${e instanceof Error ? e.message : string(e)}`);
        console.log(`runtime R${String(faultCode(e)).padStart(3, "0")}`); process.exitCode = 1; return;
    }
    if (typeof status === "number") { process.exitCode = status; }
}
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
/** A value stored in a new place (compiler projection storedValue): a Gizlang Vec, bytes, record or union is a value and
 * a JavaScript Array or object is shared, so it is copied to its depth. Other objects (a host's handle) stay shared. What
 * a copy may keep, the program that writes it decides (projection keptField): a class compiled in another unit cannot. */
export function copy(v) {
    if (v === null || typeof v !== "object") { return v; }
    if (v instanceof Uint8Array) { return v.slice(); }
    if (Array.isArray(v)) { return v.map(copy); }
    if (v instanceof Some) { return new Some(copy(v.some)); }
    if (v.constructor === undefined || v.constructor.$record !== true) { return v; }
    // A generated class copies itself (projection scriptFields `$copy`): its constructor, a copy only where one is needed.
    if (v.constructor.$copy !== undefined) { return v.constructor.$copy(v, copy); }
    const out = Object.create(Object.getPrototypeOf(v));
    for (const key of Object.keys(v)) { out[key] = copy(v[key]); }
    return out;
}
/** The items of Vec V, each a copy: a loop binding that changes its item in place (projection changedItems). */
export function copies(v) { return v.map(copy); }
export function withCapacity(n) { return []; }
/** bytes of capacity N: a buffer of N bytes, of which none is used yet, so `+=` and push fill it in place (grown). */
export function withCapacityBytes(n) { const memory = new ArrayBuffer(Math.max(n, 1)); memory.$used = 0; return new Uint8Array(memory, 0, 0); }
export function filled(n, x) { const out = new Array(n); for (let i = 0; i < n; i++) { out[i] = x; } return out; }
export function filledBytes(n, x) { return new Uint8Array(n).fill(byte(x)); }
export function push(v, x) {
    // A SIMD value of bytes (`out.push(u8x16(...))`) appends its lanes.
    if (v instanceof Uint8Array && Array.isArray(x)) {
        const out = grown(v, x.length); for (let i = 0; i < x.length; i++) { out[v.length + i] = byte(x[i]); } return out;
    }
    if (v instanceof Uint8Array) { const out = grown(v, 1); out[v.length] = byte(x); return out; }
    v.push(x); return v;
}
/** V mapped by F. Into a cell BITS wide of KIND (1 signed, 2 unsigned, 3 float), each result is stored as a narrow
 * store does: checked to fit (R003), or rounded to f32. */
export function _map(v, f, bits = 0, kind = 0) {
    if (bits === 0) { return v.map((x) => f(x)); }
    return v.map((x) => (kind === 3 ? Math.fround(f(x)) : narrow(f(x), bits, kind === 1)));
}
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
// A function value's identity (vi.fn's registry keys a mock by it): a number for each value, as giz's code address is.
// _code_call, which would call that address, has no JavaScript form (javascript.giz portableBuiltin).
const functionIds = new WeakMap(); let functionCount = 0;
export function _fn_bits(f) { if (!functionIds.has(f)) { functionIds.set(f, ++functionCount); } return functionIds.get(f); }
export function prefetch() { return true; }
export function _read_u64(b, at) {
    if (at < 0 || at + 8 > b.length) { fault("R001", "index out of range"); }
    return unsigned(new DataView(b.buffer, b.byteOffset + at, 8).getBigUint64(0, true));
}
const bits = new DataView(new ArrayBuffer(8));
export function f64_bits(x) { bits.setFloat64(0, x, true); return unsigned(bits.getBigUint64(0, true)); }
export function f64_from_bits(u) { bits.setBigUint64(0, BigInt(u), true); return bits.getFloat64(0, true); }
export function f32_bits(x) { bits.setFloat32(0, x, true); return bits.getUint32(0, true); }
export function f32_from_bits(u) {
    if (BigInt(u) > 0xffffffffn) { fault("R003", "more than 32 bits"); }
    bits.setUint32(0, Number(u), true); return bits.getFloat32(0, true);
}
export { f64_bits as f64Bits, f64_from_bits as f64FromBits, f32_bits as f32Bits, f32_from_bits as f32FromBits };
// A u64 up to 2^53 - 1 is a number: its two 32-bit halves are counted with Math.clz32, a bigint bit by bit.
const TWO32 = 4294967296;
function ones32(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; }
export function trailingZeros(u) {
    if (typeof u === "number") {
        if (u === 0) { return 64; }
        const low = u % TWO32; if (low !== 0) { return 31 - Math.clz32(low & -low); }
        const high = Math.floor(u / TWO32); return 63 - Math.clz32(high & -high);
    }
    const lowHalf = Number(BigInt(u) & 0xffffffffn); if (lowHalf !== 0) { return 31 - Math.clz32(lowHalf & -lowHalf); }
    const highHalf = Number(BigInt(u) >> 32n); return 63 - Math.clz32(highHalf & -highHalf);
}
export function leadingZeros(u) {
    if (typeof u === "number") { const high = Math.floor(u / TWO32); return high !== 0 ? Math.clz32(high) : 32 + Math.clz32(u % TWO32); }
    u = BigInt(u); let n = 64; while (u > 0n) { u >>= 1n; n--; } return n;
}
export function countOnes(u) {
    if (typeof u === "number") { return ones32(u % TWO32) + ones32(Math.floor(u / TWO32)); }
    u = BigInt(u); let n = 0; while (u > 0n) { n += Number(u & 1n); u >>= 1n; } return n;
}

// SIMD: a value is an Array of its lanes, and each operation a loop over them.
/** A SIMD value of LANES lanes: one value in every lane, a load of LANES elements of bytes or a Vec from an offset
 * (`u8x32(b, i)`), or the values given. */
/** The bits of SIMD value V, whose lanes are FROM_WIDTH bytes of FROM_KIND, as LANES lanes of WIDTH bytes of KIND
 * (1 signed, 2 unsigned, 3 float), little-endian: `u8x16(u64x2([k, w]))`. */
export function simdBits(lanes, width, kind, fromWidth, fromKind, v) {
    const view = new DataView(new ArrayBuffer(lanes * width));
    for (let i = 0; i < v.length; i++) {
        const at = i * fromWidth; const x = v[i];
        if (fromKind === 3) { if (fromWidth === 8) { view.setFloat64(at, Number(x), true); } else { view.setFloat32(at, Number(x), true); } }
        else if (fromWidth === 8) { view.setBigUint64(at, BigInt.asUintN(64, BigInt(x)), true); }
        else if (fromWidth === 4) { view.setUint32(at, Number(BigInt.asUintN(32, BigInt(x))), true); }
        else if (fromWidth === 2) { view.setUint16(at, Number(BigInt.asUintN(16, BigInt(x))), true); }
        else { view.setUint8(at, Number(BigInt.asUintN(8, BigInt(x)))); }
    }
    const out = [];
    for (let i = 0; i < lanes; i++) {
        const at = i * width;
        if (kind === 3) { out.push(width === 8 ? view.getFloat64(at, true) : view.getFloat32(at, true)); }
        else if (width === 8) { out.push(kind === 1 ? i64(view.getBigInt64(at, true)) : u64(view.getBigUint64(at, true))); }
        else if (width === 4) { out.push(kind === 1 ? view.getInt32(at, true) : view.getUint32(at, true)); }
        else if (width === 2) { out.push(kind === 1 ? view.getInt16(at, true) : view.getUint16(at, true)); }
        else { out.push(kind === 1 ? view.getInt8(at) : view.getUint8(at)); }
    }
    return out;
}
export function simd(lanes, ...values) {
    // One Array is the lanes themselves (`u8x16([1u, 2u, ...])`); one scalar fills every lane.
    if (values.length === 1) { return Array.isArray(values[0]) ? values[0].slice() : filled(lanes, values[0]); }
    const from = values[0];
    if (values.length === 2 && (from instanceof Uint8Array || Array.isArray(from))) {
        const at = Number(values[1]); if (at < 0 || at + lanes > from.length) { fault("R001", "index out of range"); }
        const out = new Array(lanes); for (let i = 0; i < lanes; i++) { out[i] = from[at + i]; } return out;
    }
    return values;
}
function lanes1(x, f) { return Array.isArray(x) ? x.map(f) : f(x); }
function lanes2(a, b, f) {
    if (!Array.isArray(a)) { return f(a, b); }
    const n = a.length; const out = new Array(n);
    if (Array.isArray(b)) { for (let i = 0; i < n; i++) { out[i] = f(a[i], b[i]); } }
    else { for (let i = 0; i < n; i++) { out[i] = f(a[i], b); } }
    return out;
}
/** Operator OPERATOR of SIMD values A and B, lane by lane; a comparison gives a mask of bools. */
const LANEWISE = {
        "+": (x, y) => x + y, "-": (x, y) => x - y, "*": (x, y) => x * y, "/": (x, y) => x / y,
        // A comparison's lane is a bool, all ones as a lane: `&` with it keeps the other lane, `|` gives it.
        "&": (x, y) => (x === true ? y : y === true ? x : x & y), "|": (x, y) => (x === true || y === true ? true : x | y),
        "^": (x, y) => x ^ y, "<<": (x, y) => x << y, ">>": (x, y) => x >> y,
        "===": (x, y) => x === y, "!==": (x, y) => x !== y, "<": (x, y) => x < y, "<=": (x, y) => x <= y,
        ">": (x, y) => x > y, ">=": (x, y) => x >= y, "&&": (x, y) => x && y, "||": (x, y) => x || y,
};
export function lanewise(operator, a, b) {
    // The two that byte scans use most (a compare, then `|` of the masks) run as plain loops.
    if (Array.isArray(a)) {
        const n = a.length; const out = new Array(n);
        if (operator === "===") {
            if (Array.isArray(b)) { for (let i = 0; i < n; i++) { out[i] = a[i] === b[i]; } } else { for (let i = 0; i < n; i++) { out[i] = a[i] === b; } }
            return out;
        }
        if (operator === "|" && Array.isArray(b) && typeof a[0] === "boolean" && typeof b[0] === "boolean") {
            for (let i = 0; i < n; i++) { out[i] = a[i] || b[i]; } return out;
        }
    }
    return lanes2(a, b, LANEWISE[operator]);
}
export function select(mask, a, b) { return mask.map((m, i) => (m ? a[i] : b[i])); }
export function any(mask) { return mask.some((m) => m); }
export function all(mask) { return mask.every((m) => m); }
/** The top bit of each lane of MASK, BITS wide (a comparison's lane is a bool): lane 0 lowest. */
export function bitmask(mask, bits = 64) {
    const top = 2 ** (bits - 1);
    // Up to 53 lanes the mask is a number (unsigned), summed exactly; more take a bigint.
    if (mask.length <= 53) {
        let u = 0; let bit = 1;
        for (let i = 0; i < mask.length; i++) {
            const m = mask[i];
            if (m === true || (typeof m !== "boolean" && (m < 0 || Number(m) >= top))) { u += bit; }
            bit *= 2;
        }
        return u;
    }
    let u = 0n;
    mask.forEach((m, i) => { if (m === true || (typeof m !== "boolean" && (m < 0 || Number(m) >= top))) { u |= 1n << BigInt(i); } });
    return unsigned(u);
}
/** Each lane of INDEX picks the lane of TABLE at it modulo the table's lane count (language.md), a negative index too,
 * as native code does (index & (lanes - 1)). */
export function lookup(table, index) {
    const n = table.length;
    return index.map((i) => table[((Number(i) % n) + n) % n]);
}
/** The lanes at INDEX of A, then of B: `shuffle(a, [k...])` or `shuffle(a, b, [k...])` (language.md). */
export function shuffle(a, b, index = undefined) {
    const lanes = index === undefined ? a : [...a, ...b]; return (index ?? b).map((i) => lanes[Number(i)]);
}
export function reduceAdd(v) { return v.reduce((x, y) => x + y); }
export function reduceMin(v) { return v.reduce((x, y) => (y < x ? y : x)); }
export function reduceMax(v) { return v.reduce((x, y) => (y > x ? y : x)); }
export function min(a, b) { return lanes2(a, b, (x, y) => (y < x ? y : x)); }
export function max(a, b) { return lanes2(a, b, (x, y) => (y > x ? y : x)); }
export function abs(a) { return lanes1(a, (x) => (x < 0 ? -x : x)); }
export function fma(a, b, c) { return Array.isArray(a) ? a.map((x, i) => x * b[i] + c[i]) : a * b + c; }
// Saturating lanes clamp to the lane's range: BITS wide, SIGNED or not (projection.giz passes both).
function saturate(x, bits, signed) {
    if (typeof x === "bigint") { return x < 0n ? 0 : unsigned(x > MAX_U64 ? MAX_U64 : x); }
    if (bits >= 64) { return signed ? x : Math.max(0, x); }
    const least = signed ? -(2 ** (bits - 1)) : 0; const most = signed ? 2 ** (bits - 1) - 1 : 2 ** bits - 1;
    return x < least ? least : x > most ? most : x;
}
export function saturatingAdd(a, b, bits = 64, signed = true) {
    return lanes2(a, b, (x, y) => saturate(typeof x === "bigint" || typeof y === "bigint" ? BigInt(x) + BigInt(y) : x + y, bits, signed));
}
export function saturatingSub(a, b, bits = 64, signed = true) {
    return lanes2(a, b, (x, y) => saturate(typeof x === "bigint" || typeof y === "bigint" ? BigInt(x) - BigInt(y) : x - y, bits, signed));
}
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
// A taken object is the object itself (_ref_take), so storing it back changes nothing: only another value is copied in.
export function _ref_store(r, x) { if (r instanceof Box) { r.v = x; } else if (r !== x) { Object.assign(r, x); } return true; }
export function _ref_same(a, b) { return a === b; }
export function _ref_take(r) { return _ref_load(r); }
export function _ref_upgrade(r) { return r; }
export function _gc_collect() { return 0; }
export function _gc_live() { return 0; }
const cells = new Map();
/** The cell of module `let` NAME (core moduleGet), made with INITIAL on its first use. */
export function _live_bind(name, initial) {
    if (!cells.has(name)) { cells.set(name, _ref_create(initial)); }
    return cells.get(name);
}
// Task.contained (a third argument, the state f changes): f's fault is held, with its report, for containedFault and faultReport.
let containedCode = 0;
export function containedFault() { const code = containedCode; containedCode = 0; return code; }
function holdFault(e) {
    if (e instanceof Fault && e.code === "R012") { throw e; }
    containedCode = faultCode(e); joinedReport = String(e?.stack ?? e); return undefined;
}
export function _budgeted(grant, f, place) {
    if (place === undefined) { return f(); }
    containedCode = 0;
    try { const value = f(place); return value instanceof Promise ? value.catch(holdFault) : value; } catch (e) { return holdFault(e); }
}

// Tasks: one thread, so a task is a Promise and a thread is a task (Task.thread is Task.spawn on Node).
const tasks = new Map(); let nextTask = 1;
const taskScope = new AsyncLocalStorage();
function cancelled() { return new Fault("R012", "task cancelled"); }
/** One suspension owns and removes both its wakeup and cancellation registration. */
function suspension(register, milliseconds = -1) {
    const signal = taskScope.getStore()?.controller.signal;
    if (signal?.aborted) return Promise.reject(cancelled());
    return new Promise((resolve, reject) => {
        let timer, unregister = () => {}, settled = false;
        const finish = (error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener("abort", abort);
            unregister();
            error ? reject(error) : resolve();
        };
        const abort = () => finish(cancelled());
        signal?.addEventListener("abort", abort, { once: true });
        unregister = register(() => finish());
        if (milliseconds >= 0) timer = setTimeout(() => finish(), milliseconds);
    });
}
function interruptible(promise) {
    const signal = taskScope.getStore()?.controller.signal;
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(cancelled());
    return new Promise((resolve, reject) => {
        const abort = () => reject(cancelled());
        signal.addEventListener("abort", abort, { once: true });
        Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    });
}
export async function _task_spawn(work) {
    const id = nextTask++, parent = taskScope.getStore();
    const task = { id, parent, value: undefined, fault: 0, controller: new AbortController(), children: new Set(), finished: false };
    parent?.children.add(task);
    if (parent?.controller.signal.aborted) task.controller.abort();
    task.done = Promise.resolve().then(() => taskScope.run(task, async () => {
        try {
            if (task.controller.signal.aborted) throw cancelled();
            return await work();
        } finally {
            for (const child of task.children) child.controller.abort();
            await Promise.allSettled([...task.children].map((child) => child.done));
            for (const child of task.children) tasks.delete(child.id);
            task.children.clear();
        }
    })).then(
        (v) => { task.value = v; },
        (e) => { task.fault = faultCode(e); task.error = e; },
    ).finally(() => { task.finished = true; });
    tasks.set(id, task); return id;
}
// The report of the fault the last join returned: what the thrown value says, and where (gizlang_task_fault_report).
let joinedReport = "";
export function faultReport() { return joinedReport; }
export async function _task_join(id) {
    const task = tasks.get(id); await interruptible(task.done);
    joinedReport = task.fault === 0 ? "" : String(task.error?.stack ?? task.error);
    if (task.fault !== 0) { tasks.delete(id); task.parent?.children.delete(task); }
    return task.fault;
}
export async function _task_take(id) {
    const task = tasks.get(id); tasks.delete(id); task.parent?.children.delete(task); return task.value;
}
export async function _task_cancel(id) {
    const task = tasks.get(id);
    if (task === undefined || task.finished || task.controller.signal.aborted) return false;
    task.controller.abort(); return true;
}
export async function _task_sleep(ms) { await suspension(() => () => {}, Math.max(0, ms)); return true; }
export async function _task_yield() {
    await suspension((wake) => { const id = setImmediate(wake); return () => clearImmediate(id); });
    return true;
}
export function _task_now() { return Math.floor(performance.now()); }
export { _task_spawn as _thread_spawn, _task_join as _thread_join, _task_take as _thread_take };
// Sync: a parallel body only computes (gizlang/task parallel), so its call is not awaited.
export function _parallel(count, chunk, body = undefined) {
    if (body === undefined) { const out = []; for (let i = 0; i < count; i++) { out.push(chunk(i)); } return out; }
    // fill(total, chunk, body): body(start) makes the items from start, in order.
    const out = []; for (let at = 0; at < count; at += chunk) { out.push(...body(at)); } return out;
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
    while (c !== undefined && !c.closed && c.items.length >= c.capacity) { await nextChange(c); }
    if (c === undefined || c.closed) { return false; }
    c.items.push(value); c.version += 1; changed(c, true); return true;
}
export async function _channel_try_send(id, value) {
    const c = channels.get(id); if (c === undefined || c.closed || c.items.length >= c.capacity) { return false; }
    c.items.push(value); c.version += 1; changed(c, true); return true;
}
export async function _channel_wait(id) {
    const c = channels.get(id);
    while (c !== undefined && c.items.length === 0 && !c.closed) { await nextChange(c); }
    return c !== undefined && c.items.length > 0;
}
export async function _channel_take(id, keep = false) {
    const c = channels.get(id); if (keep) { return c.items[0]; }
    const v = c.items.shift(); changed(c, false); return v;
}
/** The channel ID's state, for the leaf of gizlang/sys/task (node/sys/task.js); undefined once there is none. */
export function channelOf(id) { return channels.get(id); }
/** A Promise resolved at the next change of channel C (a send, a take or the close). */
export function nextChange(c, milliseconds = -1) {
    return suspension((wake) => {
        c.waiting.push(wake);
        return () => { const at = c.waiting.indexOf(wake); if (at >= 0) c.waiting.splice(at, 1); };
    }, milliseconds);
}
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

// A generic whose one JavaScript body cannot be right for every type (projection.giz refusedBody): WHAT names the
// operation and its line.
export function portable(what) { throw new Error(`not on node: ${what}`); }
// Schemas are the native heap's layout: they have no meaning on Node.
export function _schema() { throw new Error("not on node: _schema"); }
export function _describe() { throw new Error("not on node: _describe"); }
// `annotated<T>(NAME)`: 1 when a field in T's DESCRIPTION has the annotation NAME, else 0.
export function annotated(description, name) {
    const has = (note) => note.type === name || note.type.endsWith("." + name);
    return (JSON.parse(decoder.decode(description)).fields ?? []).some((field) => (field.annotations ?? []).some(has)) ? 1 : 0;
}
/** A value's flat form here is the value itself, held (gizlang/memory flat is false): no words lay it out, so only the
 * JSON forms of sdk/node/sys/memory.js read it, and unflatten gives it back. */
class Flat { constructor(object) { this.object = object; } }
export function flatForm(object) { return new Flat(object); }
export function objectOf(flat) { if (!(flat instanceof Flat)) { throw new Error("not on node: words of a flat value"); } return flat.object; }
export function _flatten(value) { return new Flat(value); }
export function _unflatten(flat) { return objectOf(flat); }
export function aesRound() { throw new Error("not on node: aesRound"); }
export function aesRoundLast() { throw new Error("not on node: aesRoundLast"); }
export function clmul() { throw new Error("not on node: clmul"); }
