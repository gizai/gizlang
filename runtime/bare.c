// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The runtime without a C library: what generated code calls of the runtime, for a host that gives only
 * memory and the console (bare.h): Wasm (wasm.c) and a static Linux program (linux.c). It keeps the native ABI
 * (64-bit pointers, the context's word offsets), so the same IR compiles for all. Single threaded: blocks come
 * from per-class free lists over the host's memory, and tasks, threads and I/O are not provided yet. Shared with
 * the native runtime: value text and search (format.c), and Refs over one World's heap (refs.c, heap.c,
 * resources.c, value_layout.c), which build against the C library runtime/bare/ declares. */
#include "bare.h"
#include "process.h"
#include "services.h"
#include <stdlib.h>
#include <string.h>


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
static void swap(unsigned char *x, unsigned char *y, size_t size) {
    for (size_t i = 0; i < size; i++) { unsigned char c = x[i]; x[i] = y[i]; y[i] = c; }
}
static void sift(unsigned char *a, size_t root, size_t end, size_t size, int (*compare)(const void *, const void *)) {
    for (;;) {
        size_t child = 2 * root + 1;
        if (child >= end) return;
        if (child + 1 < end && compare(a + child * size, a + (child + 1) * size) < 0) child++;
        if (compare(a + root * size, a + child * size) >= 0) return;
        swap(a + root * size, a + child * size, size);
        root = child;
    }
}
/* A heapsort: equal keys may come out in another order than the native qsort gives them; the census sorts by one key. */
void qsort(void *base, size_t count, size_t size, int (*compare)(const void *, const void *)) {
    unsigned char *a = base;
    for (size_t root = count / 2; root-- > 0;) sift(a, root, count, size, compare);
    for (size_t end = count; end > 1; end--) {
        swap(a, a + (end - 1) * size, size);
        sift(a, 0, end - 1, size, compare);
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
static unsigned char *aligned(unsigned char *at) { return (unsigned char *)(((uintptr_t)at + STEP - 1) & ~(uintptr_t)(STEP - 1)); }
uint64_t gizlang_block_size(uint64_t size) { return size ? class_size(class_of(size)) : 0; }
void *gizlang_block_alloc(uint64_t size) {
    if (!size) return 0;
    unsigned index = class_of(size);
    void *block = lists[index];
    if (block) { lists[index] = *(void **)block; return block; }
    uint64_t rounded = class_size(index);
    bump = aligned(bump);
    if (!bump || (uint64_t)(limit - bump) < rounded) {
        uint64_t got = rounded + STEP;
        unsigned char *region = (unsigned char *)(uintptr_t)gizlang_entry_memory((int64_t)(uintptr_t)&got);
        if (!region) return 0;
        /* A region apart from the last one leaves the last one's tail unused. */
        if (region != limit) bump = aligned(region);
        limit = region + got;
        if ((uint64_t)(limit - bump) < rounded) return 0;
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
/* The bare runtime has its own allocator: Memory.census lists the heap's objects only. */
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

static void put(int32_t stream, const void *bytes, uint64_t length) { gizlang_entry_write(stream, (int64_t)(uintptr_t)bytes, (int64_t)length); }
static void say(int32_t stream, const char *text) { uint64_t n = 0; while (text[n]) n++; put(stream, text, n); }
static void decimal(int32_t stream, uint64_t value, int negative) {
    char digits[24]; int count = 0;
    do { digits[count++] = (char)('0' + value % 10); value /= 10; } while (value);
    if (negative) digits[count++] = '-';
    char text[24]; for (int i = 0; i < count; i++) text[i] = digits[count - 1 - i];
    put(stream, text, (uint64_t)count);
}
int32_t gizlang_console_print(Gizlang_Context *ctx, int32_t stream, uint64_t address, int64_t length) {
    if (!(ctx->grants & GIZLANG_GRANT_CONSOLE)) return GIZLANG_FAULT_CONSOLE;
    put(stream, (const void *)(uintptr_t)address, (uint64_t)length);
    put(stream, "\n", 1);
    return 0;
}
/* `runtime R%03d`, as process.c prints a fault. */
static void fault(int32_t status) {
    say(1, "runtime R");
    if (status >= 0 && status < 100) put(1, status < 10 ? "00" : "0", status < 10 ? 2 : 1);
    decimal(1, status < 0 ? 0 - (uint64_t)(int64_t)status : (uint64_t)status, status < 0);
    say(1, "\n");
}
/* The one World and the context code runs in: a process main opens and
 * closes it; host calls (gizlang_call) open it once and keep it, so state
 * bound by name (gizlang:live, state.c) lives from one call to the next. */
static Gizlang_Resources *resources;
static Gizlang_Heap *world_heap;
Gizlang_Context gizlang_bare_context, *gizlang_bare_running;
Gizlang_Heap *gizlang_services_heap(Gizlang_Context *at) { return at && at == gizlang_bare_running ? world_heap : 0; }
int32_t gizlang_bare_open(void) {
    if (world_heap) return 0;
    Gizlang_ServiceLimits limits = GIZLANG_PROCESS_LIMITS;
    resources = gizlang_resources_create(limits.resources, limits.borrows);
    world_heap = resources ? gizlang_heap_create() : 0;
    if (!world_heap) return GIZLANG_SERVICES_MEMORY;
    memset(&gizlang_bare_context, 0, sizeof(gizlang_bare_context));
    gizlang_bare_context.grants = GIZLANG_GRANT_CONSOLE; gizlang_bare_context.memory_remaining = gizlang_memory_limit();
    return 0;
}
/* Closing: named state is released (state.c), then a World still holding
 * anything is busy, a fault as process.c reports it. */
static int32_t close_world(void) {
    gizlang_live_release(world_heap);
    /* What the heap still holds goes back to the budget before the leak check. */
    uint64_t reclaimed = 0;
    int32_t collected = gizlang_heap_collect(world_heap, &gizlang_bare_context, &reclaimed);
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
    int32_t status = gizlang_bare_open();
    if (status) { fault(status); return 1; }
    int64_t limit = gizlang_bare_context.memory_remaining;
    gizlang_bare_running = &gizlang_bare_context;
    int64_t result = entry(&status, &gizlang_bare_context);
    gizlang_bare_running = 0;
    int32_t closed = close_world();
    gizlang_memory_settle((int64_t *)&gizlang_bare_context);
    int64_t leaked = status ? 0 : limit - gizlang_bare_context.memory_remaining;
    if (!status) status = closed;
    if (status) { fault(status); return 1; }
    if (leaked) { say(2, "gizlang: "); decimal(2, (uint64_t)leaked, 0); say(2, " bytes not freed\n"); return 70; }
    return kind == 0 ? 0 : (int)(result & 255);
}

/* System, as far as a bare host gives it: the arguments, the clock, random bytes, the environment and exit. The root is
 * one handle, which nothing releases. */
int64_t gizlang_system_root(int32_t *status, Gizlang_Context *context) { (void)status; (void)context; return 1; }
int64_t gizlang_system_argument_count(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)status; (void)context; (void)system; return gizlang_entry_arguments();
}
static int64_t text_length(const char *text) { int64_t length = 0; while (text[length]) length++; return length; }
/* A copy of LENGTH bytes at TEXT as the program's bytes. */
static void owned_text(int32_t *status, Gizlang_Context *context, const char *text, int64_t length, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!length) return;
    void *copy = gizlang_buffer_allocate(context, (uint64_t)length);
    if (!copy) { *status = GIZLANG_FAULT_MEMORY; return; }
    memcpy(copy, text, (size_t)length); out->address = (uint64_t)(uintptr_t)copy; out->length = length;
}
void gizlang_system_argument(int32_t *status, Gizlang_Context *context, int64_t system, int64_t index, Gizlang_OwnedSlice *out) {
    (void)system;
    out->address = 0; out->length = 0;
    if (index < 0 || index >= gizlang_entry_arguments()) { *status = 1; return; }
    const char *text = (const char *)(uintptr_t)gizlang_entry_argument(index);
    owned_text(status, context, text, text_length(text), out);
}
/* The wall clock in milliseconds since 1970-01-01 UTC: by the host's clock function when it has one (no switch into
 * the kernel), else by its clock call. The function is looked up once; one thread runs the bare runtime. */
typedef int (*Gizlang_ClockFunction)(int clock, int64_t time[2]);
int64_t gizlang_system_time(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)status; (void)context; (void)system;
    static Gizlang_ClockFunction direct; static int looked;
    if (!looked) { direct = (Gizlang_ClockFunction)(uintptr_t)gizlang_entry_clockFunction(); looked = 1; }
    int64_t time[2];
    if (direct && direct(0, time) == 0) return time[0] * 1000 + time[1] / 1000000;
    return gizlang_entry_clock();
}
/* 64 bits from the host's random source; a host without one faults, as the native runtime does. */
uint64_t gizlang_system_entropy(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)context; (void)system; uint64_t bits = 0;
    if (gizlang_entry_random((int64_t)(uintptr_t)&bits, 8) < 0) *status = GIZLANG_FAULT_MEMORY;
    return bits;
}
/* sdk/core/system.giz RandomBytes: the bytes, or the host's negative error. */
typedef struct { Gizlang_OwnedSlice data; int64_t error; } Gizlang_RandomBytes;
void gizlang_system_random_bytes(int32_t *status, Gizlang_Context *context, int64_t system, int64_t count, Gizlang_RandomBytes *out) {
    (void)system; memset(out, 0, sizeof(*out));
    if (count < 0) { out->error = -22; return; }
    if (!count) return;
    void *data = gizlang_buffer_allocate(context, (uint64_t)count);
    if (!data) { *status = GIZLANG_FAULT_MEMORY; return; }
    int64_t error = gizlang_entry_random((int64_t)(uintptr_t)data, count);
    if (error < 0) { out->error = error; gizlang_buffer_free(context, data); return; }
    out->data.address = (uint64_t)(uintptr_t)data; out->data.length = count;
}
/* The value of the variable named by LENGTH bytes at ADDRESS, or 0. */
static const char *variable(int64_t address, int64_t length) {
    const char *name = (const char *)(uintptr_t)address;
    for (int64_t index = 0;; index++) {
        const char *entry = (const char *)(uintptr_t)gizlang_entry_environment(index);
        if (!entry) return 0;
        int64_t at = 0;
        while (at < length && entry[at] && entry[at] == name[at]) at++;
        if (at == length && entry[at] == '=') return entry + at + 1;
    }
}
bool gizlang_system_has_environment(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    (void)status; (void)context; (void)system; return variable(address, length) != 0;
}
void gizlang_system_environment(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, Gizlang_OwnedSlice *out) {
    (void)system; const char *value = variable(address, length);
    out->address = 0; out->length = 0;
    if (value) owned_text(status, context, value, text_length(value), out);
}
/* Every variable as NAME=VALUE entries, each ended by a NUL. */
void gizlang_system_environment_all(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_OwnedSlice *out) {
    (void)system; out->address = 0; out->length = 0;
    int64_t room = 0;
    for (int64_t index = 0; gizlang_entry_environment(index); index++) room += text_length((const char *)(uintptr_t)gizlang_entry_environment(index)) + 1;
    if (!room) return;
    char *text = gizlang_buffer_allocate(context, (uint64_t)room);
    if (!text) { *status = GIZLANG_FAULT_MEMORY; return; }
    int64_t used = 0;
    for (int64_t index = 0; gizlang_entry_environment(index); index++) {
        const char *entry = (const char *)(uintptr_t)gizlang_entry_environment(index);
        int64_t length = text_length(entry) + 1;
        memcpy(text + used, entry, (size_t)length); used += length;
    }
    out->address = (uint64_t)(uintptr_t)text; out->length = used;
}
/* Errors are Linux's -errno on a bare host, the numbers the SDK names (system.c gizlang_error_portable). */
int64_t gizlang_error_portable(int32_t *status, Gizlang_Context *context, int64_t code) { (void)status; (void)context; return code; }
/* Ends the process with CODE (0-255); another code is EINVAL. */
int64_t gizlang_system_exit(int32_t *status, Gizlang_Context *context, int64_t system, int64_t code) {
    (void)status; (void)context; (void)system;
    if (code < 0 || code > 255) return -22;
    gizlang_entry_quit(code); return 0;
}

#if defined(__aarch64__) && defined(__linux__)
/* format.c finds the CRC32 instructions by getauxval: the Linux host reads the kernel's auxiliary vector. */
unsigned long getauxval(unsigned long type) { return (unsigned long)gizlang_entry_auxiliary((int64_t)type); }
#endif

/* new Function units (runtime/functions.c): a bare program loads no shared object, so the entry is 0 and new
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
