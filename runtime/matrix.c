// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* gizlang/math integer products. Every ISA reads the same immutable 16-column panels:
 * 16 int32 column sums, then [ceil(k/64)*16, 16, 4] signed bytes in groups of four inputs. */
#include "runtime.h"
#if defined(__x86_64__) && !defined(GIZLANG_BARE)
#include <immintrin.h>
#if defined(__linux__)
#include <unistd.h>
#include <sys/syscall.h>
#endif
#endif
#if defined(__aarch64__) && !defined(GIZLANG_BARE)
#include <arm_neon.h>
#endif

static int shape(int64_t k, int64_t n, int64_t *kp, int64_t *stride, int64_t *size) {
    if (k < 0 || k > 131071 || n < 0 || n > INT64_MAX / (64 + (k + 63) / 64 * 1024) * 16 - 15) return 0;
    *kp = (k + 63) / 64 * 64;
    *stride = 64 + *kp * 16;
    *size = ((n + 15) / 16) * *stride;
    return (uint64_t)*size <= SIZE_MAX && (k == 0 || n <= INT64_MAX / k);
}
static int byte_value(float value, int8_t *out) {
    if (!(value >= -128 && value <= 127)) return 0;
    const int8_t v = (int8_t)value;
    if (value != (float)v) return 0;
    *out = v; return 1;
}
static void invalid(int32_t *status) {
    *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "integer product: invalid shape, panel size or signed-byte value");
}
void gizlang_math_i8_pack(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length,
                          int64_t k, int64_t n, bool transposed, Gizlang_OwnedSlice *result) {
    *result = (Gizlang_OwnedSlice){0, 0};
    int64_t kp, stride, size;
    if (!shape(k, n, &kp, &stride, &size) || !gizlang_span_ok(address, length) || length != k * n ||
        (uint64_t)length > SIZE_MAX / sizeof(float)) { invalid(status); return; }
    if (!size) return;
    int8_t *packed = gizlang_buffer_allocate(ctx, (uint64_t)size);
    if (!packed) { *status = GIZLANG_FAULT_MEMORY; return; }
    memset(packed, 0, (size_t)size);
    const float *values = (const float *)(uintptr_t)address;
    for (int64_t j = 0; j < n; j++) {
        int32_t sum = 0; int8_t *panel = packed + j / 16 * stride;
        for (int64_t p = 0; p < k; p++) {
            int8_t v;
            if (!byte_value(values[transposed ? j * k + p : p * n + j], &v)) {
                gizlang_buffer_free(ctx, packed); invalid(status); return;
            }
            panel[64 + p / 4 * 64 + (j % 16) * 4 + p % 4] = v;
            sum += v;
        }
        memcpy(panel + (j % 16) * 4, &sum, 4);
    }
    *result = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)packed, size};
}

enum { PORTABLE, AVX2, VNNI256, VNNI512, AMX, ARM_DOT };
#if defined(__x86_64__) && !defined(GIZLANG_BARE)
static int amx_allowed(void) {
#if defined(__linux__)
    /* Tile-data permission is per thread; another worker's success must never authorize this one. */
    static GIZLANG_TLS int permission;
    if (!permission) permission = syscall(SYS_arch_prctl, 0x1023, 18) == 0 ? 1 : -1;
    return permission > 0;
#else
    return 0;
#endif
}
__attribute__((target("avx512f,avx512vnni")))
static void vnni512(const int8_t *a, const int8_t *panel, int64_t k, int rows, int32_t *out) {
    /* VNNI multiplies unsigned by signed bytes. Biasing A by 128 requires the cached column correction. */
    __m512i sum[4]; const __m512i initial = _mm512_mullo_epi32(_mm512_loadu_si512(panel), _mm512_set1_epi32(-128));
    for (int r = 0; r < 4; r++) sum[r] = initial;
    for (int64_t p = 0; p < k; p += 4) {
        const __m512i b = _mm512_loadu_si512(panel + 64 + p * 16);
#pragma clang loop unroll(full)
        for (int r = 0; r < 4; r++) if (r < rows) {
            uint32_t v; memcpy(&v, a + r * k + p, 4);
            sum[r] = _mm512_dpbusd_epi32(sum[r], _mm512_set1_epi32((int)(v ^ 0x80808080u)), b);
        }
    }
#pragma clang loop unroll(full)
    for (int r = 0; r < 4; r++) if (r < rows) _mm512_storeu_si512(out + r * 16, sum[r]);
}
__attribute__((target("avx2,avxvnni")))
static void vnni256(const int8_t *a, const int8_t *panel, int64_t k, int rows, int32_t *out) {
    for (int j = 0; j < 16; j += 8) {
        __m256i sum[4]; const __m256i initial = _mm256_mullo_epi32(_mm256_loadu_si256((const __m256i *)(panel + j * 4)), _mm256_set1_epi32(-128));
        for (int r = 0; r < 4; r++) sum[r] = initial;
        for (int64_t p = 0; p < k; p += 4) {
            const __m256i b = _mm256_loadu_si256((const __m256i *)(panel + 64 + p * 16 + j * 4));
#pragma clang loop unroll(full)
            for (int r = 0; r < 4; r++) if (r < rows) {
                uint32_t v; memcpy(&v, a + r * k + p, 4);
                sum[r] = _mm256_dpbusd_avx_epi32(sum[r], _mm256_set1_epi32((int)(v ^ 0x80808080u)), b);
            }
        }
#pragma clang loop unroll(full)
        for (int r = 0; r < 4; r++) if (r < rows) _mm256_storeu_si256((__m256i *)(out + r * 16 + j), sum[r]);
    }
}
__attribute__((target("avx2")))
static void avx2(const int8_t *a, const int8_t *panel, int64_t k, int rows, int32_t *out) {
    /* Widen before multiplying: maddubs' signed 16-bit saturation corrupts full-range INT8 products. */
    for (int j = 0; j < 16; j += 4) {
        __m256i sum[4]; for (int r = 0; r < 4; r++) sum[r] = _mm256_setzero_si256();
        for (int64_t p = 0; p < k; p += 4) {
            const __m256i b = _mm256_cvtepi8_epi16(_mm_loadu_si128((const __m128i *)(panel + 64 + p * 16 + j * 4)));
#pragma clang loop unroll(full)
            for (int r = 0; r < 4; r++) if (r < rows) {
                int32_t v; memcpy(&v, a + r * k + p, 4);
                const __m256i x = _mm256_cvtepi8_epi16(_mm_set1_epi32(v));
                const __m256i pairs = _mm256_madd_epi16(x, b);
                sum[r] = _mm256_add_epi32(sum[r], _mm256_hadd_epi32(pairs, _mm256_setzero_si256()));
            }
        }
#pragma clang loop unroll(full)
        for (int r = 0; r < 4; r++) if (r < rows) {
            int32_t lanes[8]; _mm256_storeu_si256((__m256i *)lanes, sum[r]);
            out[r * 16 + j] = lanes[0]; out[r * 16 + j + 1] = lanes[1];
            out[r * 16 + j + 2] = lanes[4]; out[r * 16 + j + 3] = lanes[5];
        }
    }
}
__attribute__((target("amx-tile,amx-int8")))
static void amx(const int8_t *a, const int8_t *b, int64_t m, int64_t k, int64_t stride, int64_t first, int64_t last, float *out) {
    struct __attribute__((aligned(64))) {
        uint8_t palette, start, reserved0[14]; uint16_t cols[8]; uint8_t reserved1[16], rows[8], reserved2[8];
    } cfg = {0};
    cfg.palette = 1; cfg.cols[0] = cfg.cols[1] = cfg.cols[2] = 64; cfg.rows[2] = 16;
    for (int64_t r = 0; r < m; r += 16) {
        int count = m - r < 16 ? (int)(m - r) : 16;
        cfg.rows[0] = cfg.rows[1] = (uint8_t)count;
        _tile_loadconfig(&cfg);
        for (int64_t j = first; j < last; j += 16) {
            const int8_t *panel = b + j / 16 * stride + 64;
            _tile_zero(0);
            for (int64_t p = 0; p < k; p += 64) {
                _tile_loadd(1, a + r * k + p, k); _tile_loadd(2, panel + p * 16, 64);
                _tile_dpbssd(0, 1, 2);
            }
            int32_t tile[16][16]; _tile_stored(0, tile, 64);
            for (int i = 0; i < count; i++) for (int c = 0; c < 16 && j + c < last; c++)
                out[(r + i) * (last - first) + j - first + c] = (float)tile[i][c];
        }
    }
    _tile_release();
}
#endif
#if defined(__aarch64__) && !defined(GIZLANG_BARE)
__attribute__((target("dotprod")))
static void arm_dot(const int8_t *a, const int8_t *panel, int64_t k, int rows, int32_t *out) {
    for (int j = 0; j < 16; j += 4) {
        int32x4_t sum[4]; for (int r = 0; r < 4; r++) sum[r] = vdupq_n_s32(0);
        for (int64_t p = 0; p < k; p += 4) {
            const int8x16_t b = vld1q_s8(panel + 64 + p * 16 + j * 4);
#pragma clang loop unroll(full)
            for (int r = 0; r < 4; r++) if (r < rows) {
                int32_t v; memcpy(&v, a + r * k + p, 4);
                sum[r] = vdotq_s32(sum[r], b, vreinterpretq_s8_s32(vdupq_n_s32(v)));
            }
        }
#pragma clang loop unroll(full)
        for (int r = 0; r < 4; r++) if (r < rows) vst1q_s32(out + r * 16 + j, sum[r]);
    }
}
#endif
static int backend(int64_t rows) {
#if !defined(GIZLANG_BARE)
    const int64_t features = gizlang_machine_integer_features();
#if defined(__x86_64__)
    if (rows >= 16 && (features & 8) && amx_allowed()) return AMX;
    if (features & 4) return VNNI512;
    if (features & 2) return VNNI256;
    if (features & 1) return AVX2;
#elif defined(__aarch64__)
    if (features & 16) return ARM_DOT;
#endif
#endif
    return PORTABLE;
}
int64_t gizlang_math_i8_backend(int32_t *status, Gizlang_Context *ctx, int64_t rows) { return backend(rows); }
void gizlang_math_i8_product(int32_t *status, Gizlang_Context *ctx, int64_t xa, int64_t xn, int64_t ba, int64_t bn,
                             int64_t m, int64_t k, int64_t n, bool transposed, int64_t first, int64_t last,
                             int64_t row_first, int64_t row_last,
                             Gizlang_OwnedSlice *result) {
    *result = (Gizlang_OwnedSlice){0, 0}; int64_t kp, stride, size;
    if (!shape(k, n, &kp, &stride, &size) || m < 0 || (k && m > INT64_MAX / k) ||
        !gizlang_span_ok(xa, xn) || !gizlang_span_ok(ba, bn) || xn != m * k || bn != size ||
        first < 0 || last < first || last > n || first % 16 || (last != n && last % 16) ||
        row_first < 0 || row_last < row_first || row_last > m ||
        (m && (last - first) > INT64_MAX / 4 / m) || (kp && m > INT64_MAX / kp) ||
        (uint64_t)xn > SIZE_MAX / sizeof(float)) { invalid(status); return; }
    const int64_t rows = row_last - row_first;
    const int64_t count = rows * (last - first);
    if ((uint64_t)count > SIZE_MAX / sizeof(float) || (uint64_t)(rows * kp) > SIZE_MAX) { invalid(status); return; }
    if (!count) return;
    float *out = gizlang_buffer_allocate(ctx, (uint64_t)count * 4);
    if (!out) { *status = GIZLANG_FAULT_MEMORY; return; }
    if (!k) { memset(out, 0, (size_t)count * 4); *result = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)out, count}; return; }
    int8_t *a = gizlang_buffer_allocate(ctx, (uint64_t)(rows * kp));
    if (!a) { gizlang_buffer_free(ctx, out); *status = GIZLANG_FAULT_MEMORY; return; }
    memset(a, 0, (size_t)(rows * kp)); const float *x = (const float *)(uintptr_t)xa;
    for (int64_t r = 0; r < rows; r++) for (int64_t p = 0; p < k; p++) {
        if (!byte_value(x[transposed ? p * m + row_first + r : (row_first + r) * k + p], a + r * kp + p)) {
            gizlang_buffer_free(ctx, a); gizlang_buffer_free(ctx, out); invalid(status); return;
        }
    }
    const int8_t *b = (const int8_t *)(uintptr_t)ba; const int how = backend(rows);
#if defined(__x86_64__) && !defined(GIZLANG_BARE)
    if (how == AMX) { amx(a, b, rows, kp, stride, first, last, out); goto done; }
#endif
    for (int64_t r = 0; r < rows; r += 4) for (int64_t j = first; j < last; j += 16) {
        const int count = rows - r < 4 ? (int)(rows - r) : 4;
        int32_t sums[64] = {0}; const int8_t *panel = b + j / 16 * stride;
#if defined(__x86_64__) && !defined(GIZLANG_BARE)
        if (how == VNNI512) vnni512(a + r * kp, panel, kp, count, sums);
        else if (how == VNNI256) vnni256(a + r * kp, panel, kp, count, sums);
        else if (how == AVX2) avx2(a + r * kp, panel, kp, count, sums);
        else
#elif defined(__aarch64__) && !defined(GIZLANG_BARE)
        if (how == ARM_DOT) arm_dot(a + r * kp, panel, kp, count, sums);
        else
#endif
        for (int64_t p = 0; p < kp; p++) for (int c = 0; c < 16; c++) for (int i = 0; i < count; i++)
            sums[i * 16 + c] += (int32_t)a[(r + i) * kp + p] * panel[64 + p / 4 * 64 + c * 4 + p % 4];
        for (int i = 0; i < count; i++) for (int c = 0; c < 16 && j + c < last; c++)
            out[(r + i) * (last - first) + j - first + c] = (float)sums[i * 16 + c];
    }
#if defined(__x86_64__) && !defined(GIZLANG_BARE)
done:
#endif
    gizlang_buffer_free(ctx, a);
    *result = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)out, count};
}
