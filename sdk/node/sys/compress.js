// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Node leaf of the compress sys module (sdk/sys/compress.giz) on node:zlib. The CRC-32 register is the runtime's: not
// inverted, the digest inverts it. zlib.crc32 takes and returns the finished value, so each call converts both ways. CRC-32C
// has no node:* API and no hand-written copy is kept here, so the leaf does not export it: leaf-gen2 stubs it "not yet on node".
import zlib from "node:zlib";


export function gizlang_crc32_update(state, data, from, to) {
    const finished = (Number(state) ^ 0xffffffff) >>> 0;
    return BigInt((zlib.crc32(data.subarray(from, to), finished) ^ 0xffffffff) >>> 0);
}

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.
export function gizlang_crc32c_update(state, data, from, to) { throw new Error("not yet on node: gizlang_crc32c_update"); }

// The encoders of sdk/sys/compress.giz on node:zlib. A Buffer's slice shares its memory, and a Gizlang bytes value is
// copied with slice, so each result is a plain Uint8Array over the buffer's bytes.
const plain = (buffer) => new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.length);
export function hostGzip(data) { return plain(zlib.gzipSync(data)); }
export function hostDeflate(data) { return plain(zlib.deflateRawSync(data)); }
export function hostBrotli(data, quality) {
    return plain(zlib.brotliCompressSync(data, { params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: Number(quality), [zlib.constants.BROTLI_PARAM_LGWIN]: 22,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } }));
}
