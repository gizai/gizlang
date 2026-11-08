// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// JavaScript leaf of sdk/sys/text.giz: the natives that bytes, base64 and decimal numbers need. Ranges that the C runtime
// faults on (runtime/text.giz) throw here; the decoder accepts exactly what runtime/base64.c accepts. Node and Bun have
// Buffer; a browser (the page client, web/client) has none and takes the paths that need no Buffer.

const Buffer = globalThis.Buffer;
const encoder = new TextEncoder();

/** The standard alphabet, padded (RFC 4648): length 4n, with `=` only as the last one or two characters. */
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** A view of the bytes of DATA as a Node buffer, without a copy. */
function view(data) { return Buffer.from(data.buffer, data.byteOffset, data.byteLength); }

/** The bytes of BUFFER as a Uint8Array over the same memory. */
function bytesOf(buffer) { return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.length); }

/** DATA as a string of one character a byte, in parts that a call's arguments hold. */
function latin1(data) {
    let out = "";
    for (let at = 0; at < data.length; at += 32768) { out += String.fromCharCode.apply(null, data.subarray(at, at + 32768)); }
    return out;
}

/** bytes.copyFrom and bytes.copyWithin: SIZE bytes of SOURCE from FROM to DESTINATION at AT; the ranges may overlap. */
export function gizlang_bytes_copy(destination, at, source, from, size) {
    if (size < 0 || at < 0 || from < 0 || at > destination.length - size || from > source.length - size) {
        throw new RangeError("bytes copy: range outside its buffer");
    }
    if (size > 0) { destination.set(source.subarray(from, from + size), at); }
}

/** joinRanges: PREFIX, then parts[k] from spans[2k] to spans[2k+1] for each k, in one new buffer. */
export function gizlang_bytes_join(prefix, parts, spans) {
    const count = parts.length;
    if (spans.length !== 2 * count) { throw new RangeError("bytes join: spans do not match the parts"); }
    let total = prefix.length;
    for (let k = 0; k < count; k++) {
        const lo = spans[2 * k], hi = spans[2 * k + 1];
        if (lo < 0 || hi < lo || hi > parts[k].length) { throw new RangeError("bytes join: span outside its part"); }
        total += hi - lo;
    }
    const out = new Uint8Array(total);
    out.set(prefix, 0);
    let at = prefix.length;
    for (let k = 0; k < count; k++) {
        const size = spans[2 * k + 1] - spans[2 * k];
        if (size > 0) { out.set(parts[k].subarray(spans[2 * k], spans[2 * k + 1]), at); }
        at += size;
    }
    return out;
}
/** base64Encode: DATA as padded base64 text. Never fails. */
export function gizlang_text_base64_encode(data) {
    return { text: Buffer !== undefined ? view(data).toString("base64") : btoa(latin1(data)), error: 0 };
}

/** base64Decode: TEXT (UTF-8 bytes) as the bytes it encodes. error 1 when it is not padded base64. */
export function gizlang_text_base64_decode(text) {
    const none = { data: new Uint8Array(0), error: 1 };
    if (text.length % 4 !== 0) { return none; }
    if (text.length === 0) { return { data: new Uint8Array(0), error: 0 }; }
    const latin = latin1(text);
    if (!BASE64.test(latin)) { return none; }
    if (Buffer !== undefined) { return { data: bytesOf(Buffer.from(latin, "base64")), error: 0 }; }
    const decoded = atob(latin); const out = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) { out[i] = decoded.charCodeAt(i); }
    return { data: out, error: 0 };
}

/** sdk/sys/text.giz hostIndexOf: NEEDLE in HAY[START, END), never found at or past END. */
export function hostIndexOf(hay, needle, start, end) {
    // One byte (`<`, a line feed) needs no Buffer view: making one each call was most of a short search.
    if (needle.length === 1) { const at = hay.indexOf(needle[0], start); return at < 0 || at >= end ? -1 : at; }
    if (Buffer !== undefined) { return Buffer.from(hay.buffer, hay.byteOffset, end).indexOf(needle, start); }
    // As Buffer.indexOf: an empty needle is found at START; the first byte is found natively, then the rest compared.
    const n = needle.length; if (n === 0) { return Math.min(start, end); }
    const last = end - n; const first = needle[0];
    for (let at = start; at <= last; at++) {
        at = hay.indexOf(first, at); if (at < 0 || at > last) { return -1; }
        let k = 1; while (k < n && hay[at + k] === needle[k]) { k++; }
        if (k === n) { return at; }
    }
    return -1;
}

/** sdk/sys/text.giz hostDecimal: the nearest f64 to the decimal number DATA[START, END) spells, as Number reads it. */
export function hostDecimal(data, start, end) { return Number(latin1(data.subarray(start, end))); }

/** sdk/sys/text.giz hostF64: X as String(x) writes it, in bytes. */
export function hostF64(x) { return encoder.encode(String(x)); }

// sdk/sys/text.giz hostWordHash: core/collections.giz wordHash, bit for bit, on 16-bit limbs (exact in a double), so no
// BigInt is made but the result's. A 64-bit value is four limbs, least significant first.
const P0 = limbs(0xa0761d64, 0x78bd642f); // 11562461410679940143
const P1 = limbs(0xe7037ed1, 0xa0b428db); // 16646288086500911323
const P2 = limbs(0x61c88646, 0x80b583eb); // 7046029254386353131; its ^ n is made per call
function limbs(hi, lo) { return [lo & 0xffff, lo >>> 16, hi & 0xffff, hi >>> 16]; }
/** a.wrappingMul(b) ^ a.mulHigh(b) on limbs, into OUT: the 16 limb products summed by column (each below 2^35, exact),
 * then carried once. */
function fold(a, b, out) {
    const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
    let t = a0 * b0; let c = Math.floor(t / 65536); const r0 = t - c * 65536;
    t = a0 * b1 + a1 * b0 + c; c = Math.floor(t / 65536); const r1 = t - c * 65536;
    t = a0 * b2 + a1 * b1 + a2 * b0 + c; c = Math.floor(t / 65536); const r2 = t - c * 65536;
    t = a0 * b3 + a1 * b2 + a2 * b1 + a3 * b0 + c; c = Math.floor(t / 65536); const r3 = t - c * 65536;
    t = a1 * b3 + a2 * b2 + a3 * b1 + c; c = Math.floor(t / 65536); const r4 = t - c * 65536;
    t = a2 * b3 + a3 * b2 + c; c = Math.floor(t / 65536); const r5 = t - c * 65536;
    t = a3 * b3 + c; const r7 = Math.floor(t / 65536); const r6 = t - r7 * 65536;
    out[0] = r0 ^ r4; out[1] = r1 ^ r5; out[2] = r2 ^ r6; out[3] = r3 ^ r7;
}
function xorInto(a, b) { for (let k = 0; k < 4; k++) { a[k] ^= b[k]; } }
function wordAt(data, i, out) {
    out[0] = data[i] | (data[i + 1] << 8); out[1] = data[i + 2] | (data[i + 3] << 8);
    out[2] = data[i + 4] | (data[i + 5] << 8); out[3] = data[i + 6] | (data[i + 7] << 8);
}
export function hostWordHash(data, from, to) {
    if (from < 0 || to > data.length || from > to) { throw new RangeError("hash: range outside its buffer"); }
    const n = to - from;
    const h = [0, 0, 0, 0], w = [0, 0, 0, 0], tail = [0, 0, 0, 0];
    const size = limbs(Math.floor(n / 4294967296), n >>> 0);
    const seed = P0.slice(); xorInto(seed, size); fold(seed, P1, h);
    if (n >= 8) {
        let i = from;
        while (i + 8 < to) { wordAt(data, i, w); xorInto(w, h); fold(w, P0, h); i += 8; }
        wordAt(data, to - 8, tail);
    } else if (n >= 4) {
        const a = to - 4;
        tail[0] = data[a] | (data[a + 1] << 8); tail[1] = data[a + 2] | (data[a + 3] << 8);
        tail[2] = data[from] | (data[from + 1] << 8); tail[3] = data[from + 2] | (data[from + 3] << 8);
    } else if (n > 0) {
        const v = (data[from] << 16) | (data[from + (n >> 1)] << 8) | data[to - 1];
        tail[0] = v & 0xffff; tail[1] = v >>> 16;
    }
    xorInto(h, tail); xorInto(h, P1);
    const last = P2.slice(); xorInto(last, size); fold(h, last, w);
    const hi = w[2] + w[3] * 65536, lo = w[0] + w[1] * 65536;
    // u64 is a Number up to 2^53 - 1 and a BigInt above (runtime.js unsigned).
    return hi < 2097152 ? hi * 4294967296 + lo : (BigInt(hi) << 32n) | BigInt(lo);
}
