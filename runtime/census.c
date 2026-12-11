// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#include "services.h"
#include "memory.h"
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Memory.census: lines of text, the largest first in each part. The World's Ref objects by type (a type by the
 * printable runs of its key: its names), then the allocator's blocks of all threads by size class, the pages that hold
 * them, and the blocks past the largest class. A census is for finding where memory went, not for a hot path: it walks
 * every object and page. It allocates nothing itself: a memory-limit fault report prints it after the stack
 * (gizlang_memory_census_fault), when the heap is what ran out. Its text goes to a sink a fixed buffer at a time. */
typedef int (*CensusSink)(void *user, const char *bytes, size_t n);
typedef struct { char data[1024]; size_t used; int failed; CensusSink sink; void *user; } CensusText;
static void census_flush(CensusText *text) {
    if (text->used && !text->failed && !text->sink(text->user, text->data, text->used)) text->failed = 1;
    text->used = 0;
}
static void census_put(CensusText *text, const char *bytes, size_t n) {
    while (n && !text->failed) {
        if (text->used == sizeof(text->data)) census_flush(text);
        size_t k = sizeof(text->data) - text->used; if (k > n) k = n;
        memcpy(text->data + text->used, bytes, k); text->used += k; bytes += k; n -= k;
    }
}
static void census_number(CensusText *text, unsigned long long value) {
    char digits[24]; size_t at = sizeof(digits);
    do { digits[--at] = (char)('0' + value % 10); value /= 10; } while (value);
    census_put(text, digits + at, sizeof(digits) - at);
}
static void census_pointer(CensusText *text, const void *pointer) {
    char digits[2 * sizeof(void *)]; size_t at = sizeof(digits); uintptr_t value = (uintptr_t)pointer;
    do { digits[--at] = "0123456789abcdef"[value & 15]; value >>= 4; } while (value);
    census_put(text, "0x", 2); census_put(text, digits + at, sizeof(digits) - at);
}
/* The Wasm C library has no stdio, so census_say formats only the %c, %llu and %p its callers use. */
static void census_say(CensusText *text, const char *format, ...) {
    va_list args; va_start(args, format);
    for (; *format && !text->failed; format++) {
        if (*format != '%') { census_put(text, format, 1); continue; }
        format++;
        if (*format == 'c') { char c = (char)va_arg(args, int); census_put(text, &c, 1); }
        else if (*format == 'p') census_pointer(text, va_arg(args, const void *));
        else if (format[0] == 'l' && format[1] == 'l' && format[2] == 'u') { format += 2; census_number(text, va_arg(args, unsigned long long)); }
        else { text->failed = 1; break; }
    }
    va_end(args);
}
/* The objects by type, in a table of fixed size: types past it count as one row of no name. */
enum { CENSUS_TYPES = 1024 };
typedef struct { const Gizlang_HeapType *type; uint64_t count, bytes; } CensusRow;
typedef struct { CensusRow rows[CENSUS_TYPES]; CensusRow other; } CensusTypes;
static void census_count(void *user, const Gizlang_HeapType *type, uint64_t bytes) {
    CensusTypes *types = user; uint64_t at = ((uintptr_t)type >> 4) % CENSUS_TYPES;
    for (unsigned probe = 0; probe < CENSUS_TYPES; probe++, at = (at + 1) % CENSUS_TYPES) {
        CensusRow *row = &types->rows[at];
        if (!row->count) row->type = type;
        if (row->type == type) { row->count++; row->bytes += bytes; return; }
    }
    types->other.count++; types->other.bytes += bytes;
}
/* The row of ROWS[from, n) with the most bytes swapped to FROM; 0 when none has any. A selection, not qsort: the
 * C library's qsort may allocate. */
static int census_largest(CensusRow *rows, uint64_t from, uint64_t n) {
    uint64_t best = from;
    for (uint64_t i = from + 1; i < n; i++) if (rows[i].bytes > rows[best].bytes) best = i;
    if (from >= n || !rows[best].bytes) return 0;
    CensusRow swap = rows[from]; rows[from] = rows[best]; rows[best] = swap; return 1;
}
/* A type by the names in its key: a key is 64-bit words, a name one word per byte (compiler/heaptype.giz heapKeyBytes);
 * the names (identifier bytes) are joined by dots. */
static void census_type_name(CensusText *text, const Gizlang_HeapType *type) {
    int any = 0, inside = 0; uint64_t words = type && type->key ? type->key_size / 8 : 0;
    for (uint64_t at = 0; at < words; at++) {
        int64_t word; memcpy(&word, type->key + at * 8, 8);
        int named = (word >= 48 && word <= 57) || (word >= 65 && word <= 90) || (word >= 97 && word <= 122) || word == 95 || word == 36;
        if (named && !inside && any) census_say(text, ".");
        if (named) { census_say(text, "%c", (int)word); any = 1; }
        inside = named;
    }
    /* A type of no name (a Ref of bytes, a vector, a tuple) gives its key words: its kinds (compiler/heaptype.giz). */
    if (!any) { census_say(text, "key"); for (uint64_t at = 0; at < words && at < 24; at++) { int64_t word; memcpy(&word, type->key + at * 8, 8); census_say(text, " %llu", (unsigned long long)word); } }
}
/* What each field of a type's objects owns, by the field's place in its record (the order of the type's name). */
enum { CENSUS_FIELDS = 96, CENSUS_FIELD_TYPES = 8 };
/* The size classes whose live blocks a census samples, the blocks of each and the bytes shown of one. */
enum { CENSUS_SAMPLED = 4, CENSUS_SAMPLES = 6, CENSUS_SAMPLE_BYTES = 96 };
static const uint64_t CENSUS_FIELD_LEAST = 1 << 20;
typedef struct { uint64_t bytes[CENSUS_FIELDS]; } CensusFields;
static void census_field(void *user, int64_t field, uint64_t bytes) {
    CensusFields *fields = user; if (field >= 0 && field < CENSUS_FIELDS) fields->bytes[field] += bytes;
}
/* The census of HEAP (none: the blocks only), TOP rows a part, into TEXT; TYPES is the caller's zeroed table. */
static void census_write(CensusText *text, Gizlang_Heap *heap, int64_t top, CensusTypes *types) {
    /* No rows asked (TOP 0: a measure at each growth) visits no object: the walk of what each owns cost a fifth of a load. */
    if (heap && top > 0) gizlang_heap_visit(heap, census_count, types);
    census_say(text, "objects %llu bytes %llu\n", (unsigned long long)(heap ? gizlang_heap_live_objects(heap) : 0),
               (unsigned long long)(heap ? gizlang_heap_live_bytes(heap) : 0));
    for (uint64_t i = 0; (int64_t)i < top && census_largest(types->rows, i, CENSUS_TYPES); i++) {
        census_say(text, "object %llu %llu ", (unsigned long long)types->rows[i].count, (unsigned long long)types->rows[i].bytes);
        census_type_name(text, types->rows[i].type); census_say(text, "\n");
        /* The largest holders name their fields of a megabyte and more: the place counts from 0. */
        if (i < CENSUS_FIELD_TYPES && types->rows[i].type && types->rows[i].bytes >= CENSUS_FIELD_LEAST) {
            CensusFields fields; memset(&fields, 0, sizeof(fields));
            gizlang_heap_visit_fields(heap, types->rows[i].type, census_field, &fields);
            for (int64_t f = 0; f < CENSUS_FIELDS; f++)
                if (fields.bytes[f] >= CENSUS_FIELD_LEAST) census_say(text, "field %llu %llu\n", (unsigned long long)f, (unsigned long long)fields.bytes[f]);
        }
    }
    if (types->other.count)
        census_say(text, "object %llu %llu other\n", (unsigned long long)types->other.count, (unsigned long long)types->other.bytes);
    Gizlang_BlockCensus blocks; gizlang_block_census(&blocks);
    CensusRow classes[GIZLANG_BLOCK_CLASSES]; uint64_t total = 0, count = 0;
    for (unsigned i = 0; i < GIZLANG_BLOCK_CLASSES; i++) {
        classes[i] = (CensusRow){(const Gizlang_HeapType *)(uintptr_t)blocks.size[i], blocks.count[i], blocks.bytes[i]};
        total += blocks.bytes[i]; count += blocks.count[i];
    }
    census_say(text, "blocks %llu bytes %llu pages %llu empty %llu released %llu\n", (unsigned long long)count,
               (unsigned long long)total, (unsigned long long)blocks.used_pages, (unsigned long long)blocks.empty_pages,
               (unsigned long long)blocks.released_pages);
    for (uint64_t i = 0; (int64_t)i < top && census_largest(classes, i, GIZLANG_BLOCK_CLASSES); i++) {
        census_say(text, "block %llu %llu %llu\n", (unsigned long long)classes[i].count, (unsigned long long)classes[i].bytes,
                   (unsigned long long)(uintptr_t)classes[i].type);
        /* The classes that hold the most show the first bytes of a few live blocks: a block has no type, and its count,
         * capacity and first words say what it is (a row of values, a key, a tree node). */
        if (i >= CENSUS_SAMPLED || classes[i].bytes < CENSUS_FIELD_LEAST) continue;
        uint64_t at[CENSUS_SAMPLES]; uint64_t size = (uint64_t)(uintptr_t)classes[i].type;
        int64_t found = gizlang_block_samples((int64_t)size, at, CENSUS_SAMPLES);
        for (int64_t s = 0; s < found; s++) {
            const unsigned char *b = (const unsigned char *)(uintptr_t)at[s]; char hex[2 * CENSUS_SAMPLE_BYTES];
            size_t shown = size < CENSUS_SAMPLE_BYTES ? (size_t)size : CENSUS_SAMPLE_BYTES;
            for (size_t k = 0; k < shown; k++) { hex[2 * k] = "0123456789abcdef"[b[k] >> 4]; hex[2 * k + 1] = "0123456789abcdef"[b[k] & 15]; }
            census_put(text, "sample ", 7); census_put(text, hex, 2 * shown); census_put(text, "\n", 1);
        }
    }
    census_say(text, "large %llu bytes %llu kept %llu largest %llu asked %llu\n", (unsigned long long)blocks.large_count,
               (unsigned long long)blocks.large_bytes, (unsigned long long)blocks.kept_bytes, (unsigned long long)blocks.largest_kept,
               (unsigned long long)blocks.asked_past);
    /* What the limit counts, beside what the lines above hold: the rest is outside the allocator's count (the part a
     * given-back page keeps, stacks, the C library's own). A server stopped at a limit of 7.7 GB with 2.8 GB in them. */
    int64_t resident = gizlang_memory_resident();
    if (resident > 0) census_say(text, "resident %llu limit %llu\n", (unsigned long long)resident, (unsigned long long)gizlang_memory_limit());
    /* Wasm's largest live blocks with their first bytes: a block has no type, and its size and its first words say
     * what it is (603,060 vertices of 32 bytes; a file's magic; text). */
    enum { CENSUS_LARGES = 64 }; uint64_t larges[2 * CENSUS_LARGES];
    int64_t held = top > 0 ? gizlang_block_larges(larges, top < CENSUS_LARGES ? top : CENSUS_LARGES) : 0;
    /* Each one's holder, where its bytes are a buffer's (16 bytes of header first), in one walk of the heap. */
    uint64_t owners[3 * CENSUS_LARGES];
    for (int64_t i = 0; i < held; i++) { owners[3 * i] = larges[2 * i] + 16; owners[3 * i + 1] = 0; owners[3 * i + 2] = 0; }
    if (heap && held > 0) gizlang_heap_owners(heap, owners, held);
    for (int64_t i = 0; i < held; i++) {
        const unsigned char *at = (const unsigned char *)(uintptr_t)larges[2 * i];
        uint64_t bsize = larges[2 * i + 1];
        size_t shown = at ? (bsize < 24 ? (size_t)bsize : 24) : 0;
        char hex[48];
        for (size_t k = 0; k < shown; k++) { hex[2 * k] = "0123456789abcdef"[at[k] >> 4]; hex[2 * k + 1] = "0123456789abcdef"[at[k] & 15]; }
        census_say(text, "held %llu ", (unsigned long long)bsize); census_put(text, hex, 2 * shown);
        const Gizlang_HeapType *by = (const Gizlang_HeapType *)(uintptr_t)owners[3 * i + 1];
        if (by) { census_say(text, " field %llu of ", (unsigned long long)owners[3 * i + 2]); census_type_name(text, by); }
        census_put(text, "\n", 1);
    }
    census_flush(text);
}
typedef struct { char *data; size_t used, size; } CensusGrown;
static int census_grow(void *user, const char *bytes, size_t n) {
    CensusGrown *grown = user;
    if (grown->used + n > grown->size) {
        size_t size = grown->size ? grown->size : 4096; while (size < grown->used + n) size *= 2;
        char *data = realloc(grown->data, size); if (!data) return 0;
        grown->data = data; grown->size = size;
    }
    memcpy(grown->data + grown->used, bytes, n); grown->used += n; return 1;
}
void gizlang_memory_census(int32_t *status, Gizlang_Context *context, int64_t top, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    CensusGrown grown = {0};
    CensusText text = {.sink = census_grow, .user = &grown};
    CensusTypes *types = calloc(1, sizeof(*types));
    /* The World's budget first: what its next allocation may take (memory.giz bufferTake). */
    char head[64]; int n = snprintf(head, sizeof head, "budget %lld\n", (long long)context->memory_remaining);
    if (types && n > 0) census_grow(&grown, head, (size_t)n);
    if (types) census_write(&text, gizlang_services_heap(context), top, types);
    free(types);
    if (!types || text.failed || !grown.data) { free(grown.data); *status = GIZLANG_FAULT_MEMORY; return; }
    void *data = grown.used ? gizlang_buffer_allocate(context, (int64_t)grown.used) : NULL;
    if (!data && grown.used) { free(grown.data); *status = GIZLANG_FAULT_MEMORY; return; }
    if (grown.used) memcpy(data, grown.data, grown.used);
    free(grown.data);
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, (int64_t)grown.used};
}
/* The census of CONTEXT's World after a memory-limit fault's stack (process.c gizlang_fault_report), TOP rows a part,
 * from static storage: the heap is what ran out. One caller at a time. */
void gizlang_memory_census_fault(Gizlang_Context *context, int64_t top, int (*sink)(void *user, const char *bytes, size_t n), void *user) {
    static int busy = 0;
    while (__atomic_exchange_n(&busy, 1, __ATOMIC_ACQUIRE)) {}
    static CensusTypes types; static CensusText text;
    memset(&types, 0, sizeof(types)); memset(&text, 0, sizeof(text));
    text.sink = sink; text.user = user;
    census_write(&text, gizlang_services_heap(context), top, &types);
    __atomic_store_n(&busy, 0, __ATOMIC_RELEASE);
}
