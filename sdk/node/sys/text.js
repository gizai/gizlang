// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of sdk/sys/text.giz: the natives that bytes and base64 need. Ranges that the C runtime faults on
// (runtime/text.giz) throw here; the decoder accepts exactly what runtime/base64.c accepts.

import { Buffer } from "node:buffer";

/** The standard alphabet, padded (RFC 4648): length 4n, with `=` only as the last one or two characters. */
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** A view of the bytes of DATA as a Node buffer, without a copy. */
function view(data) { return Buffer.from(data.buffer, data.byteOffset, data.byteLength); }

/** The bytes of BUFFER as a Uint8Array over the same memory. */
function bytesOf(buffer) { return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.length); }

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
    return { text: view(data).toString("base64"), error: 0 };
}

/** base64Decode: TEXT (UTF-8 bytes) as the bytes it encodes. error 1 when it is not padded base64. */
export function gizlang_text_base64_decode(text) {
    const none = { data: new Uint8Array(0), error: 1 };
    if (text.length % 4 !== 0) { return none; }
    if (text.length === 0) { return { data: new Uint8Array(0), error: 0 }; }
    const latin = view(text).toString("latin1");
    if (!BASE64.test(latin)) { return none; }
    return { data: bytesOf(Buffer.from(latin, "base64")), error: 0 };
}

/** sdk/sys/text.giz hostIndexOf: NEEDLE in HAY[START, END), no byte at or past END read. */
export function hostIndexOf(hay, needle, start, end) {
    return Buffer.from(hay.buffer, hay.byteOffset, end).indexOf(needle, start);
}
