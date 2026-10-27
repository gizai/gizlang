// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The Wasm platform layer (ROADMAP item 10 and §8 step 1): what generated
 * code calls of the runtime, for wasm64 without a C library. wasm64 keeps the
 * native ABI (64-bit pointers, the context's word offsets), so the same IR
 * compiles for both. The host grants one thing, writing bytes to its standard
 * output or error (`gizlang.write`); a program is handed nothing else, so it
 * reaches the console and no file, socket or clock. Single
 * threaded: blocks come from per-class free lists over memory grown by
 * memory.grow, and tasks, threads and I/O are not provided yet. Shared with
 * the native runtime: value text and search (format.c), and Refs over one
 * World's heap (refs.c, heap.c, resources.c, value_layout.c), which build
 * against the C library runtime/wasm/ declares. */
#include "runtime.h"
#include "process.h"
#include "services.h"
#include <stdlib.h>
#include <string.h>

__attribute__((import_module("gizlang"), import_name("write")))
void gizlang_host_write(int32_t stream, const void *bytes, uint64_t length);

/* The C library functions the compiler emits for copies and comparisons, and
 * format.c's search uses. Built with -fno-builtin, so these loops are not
 * turned back into calls. */
void *memcpy(void *to, const void *from, size_t n) { unsigned char *d = to; const unsigned char *s = from; while (n--) *d++ = *s++; return to; }
void *memmove(void *to, const void *from, size_t n) {
    unsigned char *d = to; const unsigned char *s = from;
    if (d < s) { while (n--) *d++ = *s++; } else { d += n; s += n; while (n--) *--d = *--s; }
    return to;
}
void *memset(void *to, int c, size_t n) { unsigned char *d = to; while (n--) *d++ = (unsigned char)c; return to; }
int memcmp(const void *a, const void *b, size_t n) {
    const unsigned char *x = a, *y = b;
    for (; n; n--, x++, y++) if (*x != *y) return *x < *y ? -1 : 1;
    return 0;
}
void *memchr(const void *s, int c, size_t n) {
    const unsigned char *p = s;
    for (; n; n--, p++) if (*p == (unsigned char)c) return (void *)p;
    return 0;
}
void *memmem(const void *haystack, size_t length, const void *needle, size_t needle_length) {
    const unsigned char *h = haystack;
    if (!needle_length) return (void *)h;
    for (size_t i = 0; i + needle_length <= length; i++) if (!memcmp(h + i, needle, needle_length)) return (void *)(h + i);
    return 0;
}
static void wasm_swap(unsigned char *x, unsigned char *y, size_t size) {
    for (size_t i = 0; i < size; i++) { unsigned char c = x[i]; x[i] = y[i]; y[i] = c; }
}
static void wasm_sift(unsigned char *a, size_t root, size_t end, size_t size, int (*compare)(const void *, const void *)) {
    for (;;) {
        size_t child = 2 * root + 1;
        if (child >= end) return;
        if (child + 1 < end && compare(a + child * size, a + (child + 1) * size) < 0) child++;
        if (compare(a + root * size, a + child * size) >= 0) return;
        wasm_swap(a + root * size, a + child * size, size);
        root = child;
    }
}
/* A heapsort: equal keys may come out in another order than the native qsort gives them; the census sorts by one key. */
void qsort(void *base, size_t count, size_t size, int (*compare)(const void *, const void *)) {
    unsigned char *a = base;
    for (size_t root = count / 2; root-- > 0;) wasm_sift(a, root, count, size, compare);
    for (size_t end = count; end > 1; end--) {
        wasm_swap(a, a + (end - 1) * size, size);
        wasm_sift(a, 0, end - 1, size, compare);
    }
}
/* 128-bit products (i64 overflow checks, mul_high), from 32-bit halves so the
 * compiler does not call this again. */
typedef unsigned __int128 u128;
static uint64_t high64(uint64_t a, uint64_t b) {
    uint64_t a0 = (uint32_t)a, a1 = a >> 32, b0 = (uint32_t)b, b1 = b >> 32;
    uint64_t low = a0 * b0, middle1 = a1 * b0 + (low >> 32), middle2 = a0 * b1 + (uint32_t)middle1;
    return a1 * b1 + (middle1 >> 32) + (middle2 >> 32);
}
u128 __multi3(u128 a, u128 b) {
    uint64_t a0 = (uint64_t)a, a1 = (uint64_t)(a >> 64), b0 = (uint64_t)b, b1 = (uint64_t)(b >> 64);
    uint64_t low = a0 * b0, high = high64(a0, b0) + a0 * b1 + a1 * b0;
    return ((u128)high << 64) | low;
}

/* Blocks: 16-byte classes up to 1 KiB, then powers of two; a freed block
 * goes on its class's list and is taken first. */
enum { STEP = 16, SMALL = 1024, CLASSES = 64 + 48 };
static void *lists[CLASSES];
static unsigned char *bump, *limit;
static unsigned class_of(uint64_t size) {
    if (size <= SMALL) return (unsigned)((size + STEP - 1) / STEP);
    return 64 + (unsigned)(64 - __builtin_clzll(size - 1));
}
static uint64_t class_size(unsigned index) { return index <= 64 ? (uint64_t)index * STEP : (uint64_t)1 << (index - 64); }
uint64_t gizlang_block_size(uint64_t size) { return size ? class_size(class_of(size)) : 0; }
void *gizlang_block_alloc(uint64_t size) {
    if (!size) return 0;
    unsigned index = class_of(size);
    void *block = lists[index];
    if (block) { lists[index] = *(void **)block; return block; }
    uint64_t rounded = class_size(index);
    if (!bump) { extern unsigned char __heap_base; bump = &__heap_base; limit = (unsigned char *)(__builtin_wasm_memory_size(0) * 65536); }
    bump = (unsigned char *)(((uintptr_t)bump + STEP - 1) & ~(uintptr_t)(STEP - 1));
    if ((uint64_t)(limit - bump) < rounded) {
        uint64_t pages = (rounded - (uint64_t)(limit - bump) + 65535) / 65536;
        if (__builtin_wasm_memory_grow(0, pages) == (size_t)-1) return 0;
        limit += pages * 65536;
    }
    block = bump; bump += rounded; return block;
}
void *gizlang_block_take(uint64_t *size) { *size = gizlang_block_size(*size); return gizlang_block_alloc(*size); }
void *gizlang_block_take_zeroed(uint64_t *size) { void *block = gizlang_block_take(size); if (block) memset(block, 0, (size_t)*size); return block; }
uint64_t gizlang_buffer_take(int64_t *context, uint64_t bytes, int32_t zeroed) { return gizlang_buffer_take_in(context, bytes, zeroed); }
uint64_t gizlang_buffer_grow(int64_t *context, uint64_t address, uint64_t bytes) { return gizlang_buffer_grow_in(context, address, bytes); }
void gizlang_block_free(void *block, uint64_t size) {
    if (!block || !size) return;
    unsigned index = class_of(size);
    *(void **)block = lists[index]; lists[index] = block;
}
void *gizlang_block_resize(void *block, uint64_t old, uint64_t size) {
    if (old && size && class_of(old) == class_of(size)) return block;
    void *moved = gizlang_block_alloc(size);
    if (!moved) return 0;
    memcpy(moved, block, (size_t)(old < size ? old : size));
    gizlang_block_free(block, old);
    return moved;
}
/* The C library's allocation for the heap (heap.c, resources.c): a block
 * with its size in a 16-byte header, keeping 16-byte alignment. */
void *malloc(size_t size) {
    uint64_t *block = gizlang_block_alloc((uint64_t)size + STEP);
    if (!block) return 0;
    block[0] = (uint64_t)size + STEP; return block + 2;
}
void free(void *data) { if (data) { uint64_t *block = (uint64_t *)data - 2; gizlang_block_free(block, block[0]); } }
void *calloc(size_t count, size_t size) {
    if (size && count > (size_t)-1 / size) return 0;
    void *data = malloc(count * size);
    if (data) memset(data, 0, count * size);
    return data;
}
void *realloc(void *data, size_t size) {
    if (!data) return malloc(size);
    uint64_t *block = (uint64_t *)data - 2;
    uint64_t *moved = gizlang_block_resize(block, block[0], (uint64_t)size + STEP);
    if (!moved) return 0;
    moved[0] = (uint64_t)size + STEP; return moved + 2;
}

/* The memory budget, as memory.c keeps it, with one thread and no shared budget. */
__thread char gizlang_thread_mark;
__thread int64_t gizlang_marked_bytes;
_Atomic int64_t gizlang_shared_bytes;
int64_t gizlang_memory_limit(void) { return GIZLANG_MEMORY_LIMIT; }
int64_t gizlang_memory_limit_bytes(int32_t *status, void *context) {
    (void)status; (void)context; return gizlang_memory_limit();
}
int64_t gizlang_memory_resident_bytes(int32_t *status, void *context) { (void)status; (void)context; return 0; }
uint64_t gizlang_memory_pressed(void) { return 0; }
int64_t gizlang_memory_room_bytes(int32_t *status, void *context) { (void)status; (void)context; return INT64_MAX; }
/* Wasm has its own allocator: Memory.census lists the heap's objects only. */
void gizlang_block_census(Gizlang_BlockCensus *census) { memset(census, 0, sizeof(*census)); }
int64_t gizlang_memory_set_essential(int32_t *status, void *context, int64_t on) { (void)status; (void)context; (void)on; return 0; }
/* Replay (runtime/replay.h) is native only: it stays off, so generated code
 * never calls these. */
int32_t gizlang_replay_mode = 0;
void gizlang_replay_put(int32_t *status, Gizlang_Context *context, int64_t kind, const void *layout, const void *value) {
    (void)status; (void)context; (void)kind; (void)layout; (void)value;
}
void gizlang_replay_take(int32_t *status, Gizlang_Context *context, int64_t kind, const void *layout, void *value) {
    (void)context; (void)kind; (void)layout; (void)value; *status = GIZLANG_FAULT_TASK;
}
void gizlang_memory_settle(int64_t *context) {
    int64_t marked = gizlang_marked_bytes;
    if (!marked) return;
    gizlang_marked_bytes = 0; context[4] += marked; gizlang_shared_bytes += marked;
}
int32_t gizlang_memory_more(int64_t *context, int64_t needed) {
    if (gizlang_marked_bytes && gizlang_shared_bytes + gizlang_marked_bytes <= gizlang_memory_limit()) {
        gizlang_memory_settle(context);
        return context[4] >= needed;
    }
    return 0;
}

static void say(int32_t stream, const char *text) { uint64_t n = 0; while (text[n]) n++; gizlang_host_write(stream, text, n); }
static void decimal(int32_t stream, uint64_t value, int negative) {
    char digits[24]; int count = 0;
    do { digits[count++] = (char)('0' + value % 10); value /= 10; } while (value);
    if (negative) digits[count++] = '-';
    char text[24]; for (int i = 0; i < count; i++) text[i] = digits[count - 1 - i];
    gizlang_host_write(stream, text, (uint64_t)count);
}
int32_t gizlang_console_print(Gizlang_Context *ctx, int32_t stream, uint64_t address, int64_t length) {
    if (!(ctx->grants & GIZLANG_GRANT_CONSOLE)) return GIZLANG_FAULT_CONSOLE;
    gizlang_host_write(stream, (const void *)(uintptr_t)address, (uint64_t)length);
    gizlang_host_write(stream, "\n", 1);
    return 0;
}
/* `runtime R%03d`, as process.c prints a fault. */
static void fault(int32_t status) {
    say(1, "runtime R");
    if (status >= 0 && status < 100) gizlang_host_write(1, status < 10 ? "00" : "0", status < 10 ? 2 : 1);
    decimal(1, status < 0 ? 0 - (uint64_t)(int64_t)status : (uint64_t)status, status < 0);
    say(1, "\n");
}
/* The one World and the context code runs in: a process main opens and
 * closes it; host calls (gizlang_call) open it once and keep it, so state
 * bound by name (gizlang:live, state.c) lives from one call to the next. */
static Gizlang_Resources *resources;
static Gizlang_Heap *world_heap;
static Gizlang_Context context, *running;
Gizlang_Heap *gizlang_services_heap(Gizlang_Context *at) { return at && at == running ? world_heap : 0; }
static int32_t open_world(void) {
    if (world_heap) return 0;
    Gizlang_ServiceLimits limits = GIZLANG_PROCESS_LIMITS;
    resources = gizlang_resources_create(limits.resources, limits.borrows);
    world_heap = resources ? gizlang_heap_create() : 0;
    if (!world_heap) return GIZLANG_SERVICES_MEMORY;
    memset(&context, 0, sizeof(context));
    context.grants = GIZLANG_GRANT_CONSOLE; context.memory_remaining = gizlang_memory_limit();
    return 0;
}
/* Closing: named state is released (state.c), then a World still holding
 * anything is busy, a fault as process.c reports it. */
static int32_t close_world(void) {
    gizlang_live_release(world_heap);
    /* What the heap still holds goes back to the budget before the leak check. */
    uint64_t reclaimed = 0;
    int32_t collected = gizlang_heap_collect(world_heap, &context, &reclaimed);
    if (collected) return collected;
    int32_t closed = gizlang_heap_can_destroy(world_heap) ? GIZLANG_SERVICES_BUSY : gizlang_heap_destroy(world_heap);
    if (!closed) closed = gizlang_resources_destroy(resources);
    world_heap = 0; resources = 0;
    return closed;
}
/* A process main, as process.c runs one: its result is the exit status, or it prints `runtime
 * RNNN` and gives 1; bytes still taken when main returns are a compiler defect (70),
 * and a World still busy when it closes is a fault. */
int gizlang_run_main(Gizlang_Entry entry, int32_t kind, int argc, char **argv) {
    (void)argc; (void)argv;
    int32_t status = open_world();
    if (status) { fault(status); return 1; }
    int64_t limit = context.memory_remaining;
    running = &context;
    int64_t result = entry(&status, &context);
    running = 0;
    int32_t closed = close_world();
    gizlang_memory_settle((int64_t *)&context);
    int64_t leaked = status ? 0 : limit - context.memory_remaining;
    if (!status) status = closed;
    if (status) { fault(status); return 1; }
    if (leaked) { say(2, "gizlang: "); decimal(2, (uint64_t)leaked, 0); say(2, " bytes not freed\n"); return 70; }
    return kind == 0 ? 0 : (int)(result & 255);
}

/* Host calls: the entry module's `export function NAME(input: bytes): bytes`
 * (compiler/entry.giz emitExports). The host writes the input into a buffer
 * from gizlang_input, which the call takes, and reads the result at
 * gizlang_output until the next call frees it. */
typedef void (*Gizlang_Export)(int32_t *status, Gizlang_Context *context, uint64_t address, int64_t length, Gizlang_OwnedSlice *out);
typedef struct { const char *name; int64_t length; Gizlang_Export run; } Gizlang_ExportEntry;
extern const Gizlang_ExportEntry gizlang_exports[] __attribute__((weak));
extern const int64_t gizlang_export_count __attribute__((weak));
static Gizlang_OwnedSlice output;
static void release(Gizlang_OwnedSlice *slice) {
    if (slice->address) {
        Gizlang_BufferHeader *header = (Gizlang_BufferHeader *)(uintptr_t)slice->address - 1;
        if (header->count > 1) header->count--; else if (header->count == 1) gizlang_buffer_free(&context, (void *)(uintptr_t)slice->address);
    }
    slice->address = 0; slice->length = 0;
}
/* A buffer of LENGTH bytes for the next call's input, or 0 (also for 0 bytes,
 * the empty value). */
__attribute__((export_name("gizlang_input"))) uint64_t gizlang_input(uint64_t length) {
    if (!length || open_world()) return 0;
    return (uint64_t)(uintptr_t)gizlang_buffer_allocate(&context, length);
}
/* Runs the export NAME on the input: 0, a fault status, or
 * GIZLANG_SERVICES_ARGUMENT for a name the program does not export. */
__attribute__((export_name("gizlang_call"))) int32_t gizlang_call(uint64_t name, uint64_t name_length, uint64_t input, uint64_t length) {
    int32_t status = open_world();
    if (status) return status;
    release(&output);
    const Gizlang_ExportEntry *found = 0;
    for (int64_t i = 0; &gizlang_export_count && i < gizlang_export_count; i++)
        if ((uint64_t)gizlang_exports[i].length == name_length && !memcmp(gizlang_exports[i].name, (const void *)(uintptr_t)name, name_length)) found = &gizlang_exports[i];
    if (!found) { Gizlang_OwnedSlice taken = { input, (int64_t)length }; release(&taken); return GIZLANG_SERVICES_ARGUMENT; }
    running = &context;
    found->run(&status, &context, input, input ? (int64_t)length : 0, &output);
    running = 0;
    if (status) output = (Gizlang_OwnedSlice){ 0, 0 };
    return status;
}
__attribute__((export_name("gizlang_output"))) uint64_t gizlang_output(void) { return output.address; }
__attribute__((export_name("gizlang_output_length"))) uint64_t gizlang_output_length(void) { return (uint64_t)output.length; }
/* Where the host writes an export's name for gizlang_call (at most 256 bytes). */
static char names[256];
__attribute__((export_name("gizlang_name"))) uint64_t gizlang_name(void) { return (uint64_t)(uintptr_t)names; }

/* new Function units (runtime/functions.c): a wasm module loads no shared object, so the entry is 0 and new
 * Function throws its EvalError. */
int64_t gizlang_function_load(int32_t *status, Gizlang_Context *ctx, int64_t hash, int64_t hash_length, int64_t source, int64_t source_length) {
    (void)status; (void)ctx; (void)hash; (void)hash_length; (void)source; (void)source_length; return 0;
}
int64_t gizlang_function_ready(int32_t *status, Gizlang_Context *ctx, int64_t hash, int64_t hash_length, int64_t source, int64_t source_length) {
    (void)status; (void)ctx; (void)hash; (void)hash_length; (void)source; (void)source_length; return 0;
}
void gizlang_function_kernel(int32_t *status, Gizlang_Context *ctx, int64_t entry, void *io) { (void)ctx; (void)entry; (void)io; *status = 1; }
int64_t gizlang_function_counts(int32_t *status, Gizlang_Context *ctx, int64_t which) { (void)status; (void)ctx; (void)which; return 0; }

/* gizlang:task Atomic (runtime/atomic.c) for one thread: plain loads and stores
 * are atomic here, and the named table is the same. */
typedef struct Named { struct Named *next; int64_t *cell; size_t length; char name[]; } Named;
static Named *named_cells;
static int64_t *atomic_make(int64_t initial) { int64_t *cell = malloc(sizeof *cell); if (!cell) __builtin_trap(); *cell = initial; return cell; }
int64_t gizlang_atomic_create(int32_t *status, Gizlang_Context *ctx, int64_t initial) { (void)status; (void)ctx; return (int64_t)(uintptr_t)atomic_make(initial); }
int64_t gizlang_atomic_global(int32_t *status, Gizlang_Context *ctx, int64_t name, int64_t length) {
    (void)status; (void)ctx;
    const char *text = (const char *)(uintptr_t)name;
    size_t size = length > 0 ? (size_t)length : 0;
    Named *found = named_cells;
    while (found && !(found->length == size && memcmp(found->name, text, size) == 0)) found = found->next;
    if (!found) {
        found = malloc(sizeof *found + size);
        if (!found) __builtin_trap();
        found->cell = atomic_make(0); found->length = size; memcpy(found->name, text, size);
        found->next = named_cells; named_cells = found;
    }
    return (int64_t)(uintptr_t)found->cell;
}
int64_t gizlang_atomic_load(int32_t *status, Gizlang_Context *ctx, int64_t handle, int64_t order) { (void)status; (void)ctx; (void)order; return *(int64_t *)(uintptr_t)handle; }
bool gizlang_atomic_store(int32_t *status, Gizlang_Context *ctx, int64_t handle, int64_t value, int64_t order) { (void)status; (void)ctx; (void)order; *(int64_t *)(uintptr_t)handle = value; return true; }
int64_t gizlang_atomic_fetch_add(int32_t *status, Gizlang_Context *ctx, int64_t handle, int64_t delta, int64_t order) {
    (void)status; (void)ctx; (void)order; int64_t *cell = (int64_t *)(uintptr_t)handle; int64_t old = *cell; *cell = (int64_t)((uint64_t)old + (uint64_t)delta); return old;
}
bool gizlang_atomic_compare_exchange(int32_t *status, Gizlang_Context *ctx, int64_t handle, int64_t expected, int64_t desired, int64_t order) {
    (void)status; (void)ctx; (void)order; int64_t *cell = (int64_t *)(uintptr_t)handle;
    if (*cell != expected) return false;
    *cell = desired; return true;
}
/* Task.Words on one thread: plain loads and stores. */
bool gizlang_words_aligned(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length) { (void)status; (void)ctx; (void)length; return (address & 7) == 0; }
int64_t gizlang_words_load(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length, int64_t index) { (void)status; (void)ctx; (void)length; return ((int64_t *)(uintptr_t)address)[index]; }
bool gizlang_words_store(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length, int64_t index, int64_t value) { (void)status; (void)ctx; (void)length; ((int64_t *)(uintptr_t)address)[index] = value; return true; }
bool gizlang_words_compare_exchange(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length, int64_t index, int64_t expected, int64_t desired) {
    (void)status; (void)ctx; (void)length; int64_t *word = (int64_t *)(uintptr_t)address + index;
    if (*word != expected) return false;
    *word = desired; return true;
}
