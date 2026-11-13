// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Base64 for generated code. It is freestanding, so the native and the Wasm runtime both link it. Results are
 * owned buffers (runtime.h). */
#include "runtime.h"
#include <string.h>

/* Base64 (RFC 4648, padded) for gizlang/text base64Encode/base64Decode:
 * 24 bytes to 32 characters per step with AVX2 when the CPU has it
 * (W. Muła and D. Lemire, "Faster Base64 Encoding and Decoding Using AVX2
 * Instructions", 2018; the decoder's lookup tables are aklomp/base64's), else
 * a table per byte.
 * Decoding rejects any other character, a length not a multiple of four and
 * padding anywhere but the last one or two characters; bits left over by
 * padding are not checked (as JavaScript's atob). */
typedef struct { Gizlang_OwnedSlice data; int64_t error; } Gizlang_Coded;
static const char base64_alphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
#if defined(__x86_64__)
#include <immintrin.h>
/* Keep hot loops aligned when validation changes the size of their caller. */
__attribute__((target("avx2"), aligned(64))) static int64_t base64_encode_avx2(const uint8_t *in, int64_t n, char *out, int64_t *produced) {
    int64_t i = 0, o = 0;
    const __m256i shuffle = _mm256_set_epi8(10, 11, 9, 10, 7, 8, 6, 7, 4, 5, 3, 4, 1, 2, 0, 1,
                                            10, 11, 9, 10, 7, 8, 6, 7, 4, 5, 3, 4, 1, 2, 0, 1);
    const __m256i shift = _mm256_setr_epi8('a' - 26, '0' - 52, '0' - 52, '0' - 52, '0' - 52, '0' - 52, '0' - 52, '0' - 52,
                                           '0' - 52, '0' - 52, '0' - 52, '+' - 62, '/' - 63, 'A', 0, 0,
                                           'a' - 26, '0' - 52, '0' - 52, '0' - 52, '0' - 52, '0' - 52, '0' - 52, '0' - 52,
                                           '0' - 52, '0' - 52, '0' - 52, '+' - 62, '/' - 63, 'A', 0, 0);
    /* Each lane reads 16 bytes and uses 12: the step needs 28 readable. */
    for (; i + 28 <= n; i += 24, o += 32) {
        __m256i v = _mm256_set_m128i(_mm_loadu_si128((const __m128i *)(in + i + 12)), _mm_loadu_si128((const __m128i *)(in + i)));
        v = _mm256_shuffle_epi8(v, shuffle);
        const __m256i t0 = _mm256_mulhi_epu16(_mm256_and_si256(v, _mm256_set1_epi32(0x0fc0fc00)), _mm256_set1_epi32(0x04000040));
        const __m256i t1 = _mm256_mullo_epi16(_mm256_and_si256(v, _mm256_set1_epi32(0x003f03f0)), _mm256_set1_epi32(0x01000010));
        const __m256i sextets = _mm256_or_si256(t0, t1);
        __m256i range = _mm256_subs_epu8(sextets, _mm256_set1_epi8(51));
        range = _mm256_or_si256(range, _mm256_and_si256(_mm256_cmpgt_epi8(_mm256_set1_epi8(26), sextets), _mm256_set1_epi8(13)));
        _mm256_storeu_si256((__m256i *)(out + o), _mm256_add_epi8(_mm256_shuffle_epi8(shift, range), sextets));
    }
    *produced = o; return i;
}
/* Whole blocks of 32 valid characters; stops before the last four (padding)
 * and at the first block holding anything else. Writes 32 bytes per 24. */
__attribute__((target("avx2"), aligned(64))) static int64_t base64_decode_avx2(const uint8_t *in, int64_t n, uint8_t *out, int64_t *produced) {
    const __m256i lo_table = _mm256_setr_epi8(0x15, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x13, 0x1A, 0x1B, 0x1B, 0x1B, 0x1A,
                                              0x15, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x13, 0x1A, 0x1B, 0x1B, 0x1B, 0x1A);
    const __m256i hi_table = _mm256_setr_epi8(0x10, 0x10, 0x01, 0x02, 0x04, 0x08, 0x04, 0x08, 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x10,
                                              0x10, 0x10, 0x01, 0x02, 0x04, 0x08, 0x04, 0x08, 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x10);
    const __m256i roll_table = _mm256_setr_epi8(0, 16, 19, 4, -65, -65, -71, -71, 0, 0, 0, 0, 0, 0, 0, 0,
                                                0, 16, 19, 4, -65, -65, -71, -71, 0, 0, 0, 0, 0, 0, 0, 0);
    const __m256i mask = _mm256_set1_epi8(0x2F);
    const __m256i pack = _mm256_setr_epi8(2, 1, 0, 6, 5, 4, 10, 9, 8, 14, 13, 12, -1, -1, -1, -1,
                                          2, 1, 0, 6, 5, 4, 10, 9, 8, 14, 13, 12, -1, -1, -1, -1);
    int64_t i = 0, o = 0;
    for (; i + 36 <= n; i += 32, o += 24) {
        __m256i v = _mm256_loadu_si256((const __m256i *)(in + i));
        const __m256i hi_nibbles = _mm256_and_si256(_mm256_srli_epi32(v, 4), mask);
        const __m256i lo = _mm256_shuffle_epi8(lo_table, _mm256_and_si256(v, mask));
        const __m256i hi = _mm256_shuffle_epi8(hi_table, hi_nibbles);
        if (!_mm256_testz_si256(lo, hi)) break;
        const __m256i roll = _mm256_shuffle_epi8(roll_table, _mm256_add_epi8(_mm256_cmpeq_epi8(v, mask), hi_nibbles));
        v = _mm256_add_epi8(v, roll);
        v = _mm256_madd_epi16(_mm256_maddubs_epi16(v, _mm256_set1_epi32(0x01400140)), _mm256_set1_epi32(0x00011000));
        v = _mm256_permutevar8x32_epi32(_mm256_shuffle_epi8(v, pack), _mm256_setr_epi32(0, 1, 2, 4, 5, 6, -1, -1));
        _mm256_storeu_si256((__m256i *)(out + o), v);
    }
    *produced = o; return i;
}
static int base64_avx2(void) { static GIZLANG_TLS int known = -1; if (known < 0) known = gizlang_cpu_has(GIZLANG_CPU_AVX2); return known; }
#endif
void gizlang_text_base64_encode(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t n, Gizlang_Coded *result) {
    memset(result, 0, sizeof(*result));
    if (!gizlang_span_ok(address, n) || n > INT64_MAX / 4 * 3) {
        *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "base64: the input's length is not valid"); return; }
    if (!n) return;
    const uint8_t *in = (const uint8_t *)(uintptr_t)address;
    int64_t length = (n + 2) / 3 * 4;
    char *out = gizlang_buffer_allocate(ctx, (uint64_t)length);
    if (!out) { *status = GIZLANG_FAULT_MEMORY; return; }
    int64_t i = 0, o = 0;
#if defined(__x86_64__)
    if (base64_avx2()) i = base64_encode_avx2(in, n, out, &o);
#endif
    for (; i + 3 <= n; i += 3, o += 4) {
        uint32_t v = (uint32_t)in[i] << 16 | (uint32_t)in[i + 1] << 8 | in[i + 2];
        out[o] = base64_alphabet[v >> 18]; out[o + 1] = base64_alphabet[v >> 12 & 63];
        out[o + 2] = base64_alphabet[v >> 6 & 63]; out[o + 3] = base64_alphabet[v & 63];
    }
    if (i < n) {
        uint32_t v = (uint32_t)in[i] << 16 | (i + 1 < n ? (uint32_t)in[i + 1] << 8 : 0);
        out[o] = base64_alphabet[v >> 18]; out[o + 1] = base64_alphabet[v >> 12 & 63];
        out[o + 2] = i + 1 < n ? base64_alphabet[v >> 6 & 63] : '='; out[o + 3] = '=';
    }
    result->data = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)out, length};
}
void gizlang_text_base64_decode(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t n, Gizlang_Coded *result) {
    memset(result, 0, sizeof(*result));
    if (!gizlang_span_ok(address, n)) {
        *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "base64: the input's length is not valid"); return; }
    if (n % 4) { result->error = 1; return; }
    if (!n) return;
    const uint8_t *in = (const uint8_t *)(uintptr_t)address;
    static GIZLANG_TLS int8_t value[256]; static GIZLANG_TLS int ready;   /* per thread: no shared lazy write */
    if (!ready) { memset(value, -1, sizeof(value)); for (int k = 0; k < 64; k++) value[(uint8_t)base64_alphabet[k]] = (int8_t)k; ready = 1; }
    int64_t pad = in[n - 1] == '=' ? (in[n - 2] == '=' ? 2 : 1) : 0;
    int64_t length = n / 4 * 3 - pad;
    /* Eight bytes of room: the vector step stores 32 bytes per 24. */
    uint8_t *out = gizlang_buffer_allocate(ctx, (uint64_t)length + 8);
    if (!out) { *status = GIZLANG_FAULT_MEMORY; return; }
    int64_t i = 0, o = 0;
#if defined(__x86_64__)
    if (base64_avx2()) i = base64_decode_avx2(in, n, out, &o);
#endif
    for (; i < n; i += 4) {
        int last = i + 4 == n;
        int a = value[in[i]], b = value[in[i + 1]];
        int c = last && pad == 2 ? 0 : value[in[i + 2]], d = last && pad >= 1 ? 0 : value[in[i + 3]];
        if ((a | b | c | d) < 0) { gizlang_buffer_free(ctx, out); result->error = 1; return; }
        uint32_t v = (uint32_t)a << 18 | (uint32_t)b << 12 | (uint32_t)c << 6 | (uint32_t)d;
        out[o++] = (uint8_t)(v >> 16);
        if (!last || pad < 2) out[o++] = (uint8_t)(v >> 8);
        if (!last || pad < 1) out[o++] = (uint8_t)v;
    }
    result->data = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)out, length};
}
