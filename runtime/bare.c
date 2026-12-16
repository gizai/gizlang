// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The runtime without a C library: what generated code calls of the runtime, for a host that gives only
 * memory and the console (bare.h): Wasm (wasm.c). It keeps the native ABI (64-bit pointers, the context's word
 * offsets), so the same IR compiles for native and Wasm. Single threaded: blocks come from the runtime's allocator
 * (memory.giz) over the host's memory, and tasks, threads and I/O are not provided yet. Shared with
 * the native runtime: the runtime package's heap, resources and value modules, plus the fault census in census.c. */
#include "bare.h"
#include "process.h"
#include "services.h"
#include "value_layout.h"
#include <stdlib.h>
#include <string.h>


/* The C library functions the compiler emits for copies and comparisons, and
 * the runtime package uses. Wasm compiles with bulk memory (bare.giz
 * targetFlags): each builtin is one memory.copy or memory.fill, never a call
 * back here. Without that flag these would call themselves. */
void *memcpy(void *to, const void *from, size_t n) { return __builtin_memcpy(to, from, n); }
void *memmove(void *to, const void *from, size_t n) { return __builtin_memmove(to, from, n); }
void *memset(void *to, int c, size_t n) { return __builtin_memset(to, c, n); }
int memcmp(const void *a, const void *b, size_t n) {
    const unsigned char *x = a, *y = b;
    for (; n; n--, x++, y++) if (*x != *y) return *x < *y ? -1 : 1;
    return 0;
}
size_t strlen(const char *s) { const char *p = s; while (*p) p++; return (size_t)(p - s); }
/* LLVM lowers `%` of doubles (frem) to a call of fmod on targets without the instruction, Wasm among them: the C
 * library gives it, as runtime/libc does for static Linux programs (the SDK's libm fmod). Exact, as musl's. */
double fmod(double x, double y) {
    union { double f; unsigned long long i; } ux = { x }, uy = { y };
    int ex = (int)(ux.i >> 52 & 0x7ff), ey = (int)(uy.i >> 52 & 0x7ff);
    unsigned long long sx = ux.i >> 63, uxi = ux.i, i;
    if (uy.i << 1 == 0 || y != y || ex == 0x7ff) return (x * y) / (x * y);
    if (uxi << 1 <= uy.i << 1) return uxi << 1 == uy.i << 1 ? 0 * x : x;
    if (!ex) { for (i = uxi << 12; i >> 63 == 0; ex--, i <<= 1); uxi <<= -ex + 1; }
    else { uxi &= -1ULL >> 12; uxi |= 1ULL << 52; }
    if (!ey) { for (i = uy.i << 12; i >> 63 == 0; ey--, i <<= 1); uy.i <<= -ey + 1; }
    else { uy.i &= -1ULL >> 12; uy.i |= 1ULL << 52; }
    for (; ex > ey; ex--) {
        i = uxi - uy.i;
        if (i >> 63 == 0) { if (i == 0) return 0 * x; uxi = i; }
        uxi <<= 1;
    }
    i = uxi - uy.i;
    if (i >> 63 == 0) { if (i == 0) return 0 * x; uxi = i; }
    for (; uxi >> 52 == 0; uxi <<= 1, ex--);
    if (ex > 0) { uxi -= 1ULL << 52; uxi |= (unsigned long long)ex << 52; }
    else { uxi >>= -ex + 1; }
    uxi |= sx << 63; ux.i = uxi; return ux.f;
}
void *memchr(const void *s, int c, size_t n) {
    const unsigned char *p = s;
    for (; n; n--, p++) if (*p == (unsigned char)c) return (void *)p;
    return 0;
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

/* The C library's allocation for the heap and resources: a block of the runtime's allocator (memory.giz)
 * with its size in a 16-byte header, keeping 16-byte alignment. */
enum { HEADER = 16 };
void *malloc(size_t size) {
    if (size > (size_t)-1 - HEADER) return 0;
    uint64_t *block = gizlang_block_alloc((uint64_t)size + HEADER);
    if (!block) return 0;
    block[0] = (uint64_t)size + HEADER; return block + 2;
}
void free(void *data) { if (data) { uint64_t *block = (uint64_t *)data - 2; gizlang_block_free(block, block[0]); } }
void *calloc(size_t count, size_t size) {
    if (size && count > (size_t)-1 / size) return 0;
    void *data = malloc(count * size);
    if (data) memset(data, 0, count * size);
    return data;
}
void *realloc(void *data, size_t size) {
    if (size > (size_t)-1 - HEADER) return 0;
    if (!data) return malloc(size);
    uint64_t *block = (uint64_t *)data - 2;
    uint64_t *moved = gizlang_block_resize(block, block[0], (uint64_t)size + HEADER);
    if (!moved) return 0;
    moved[0] = (uint64_t)size + HEADER; return moved + 2;
}

/* Raw memory a program keeps beside its heap (gizlang/native allocate and free): a block of malloc, as native.c gives
 * an aligned host block. A page's game keeps its font files in one (gizlang/graphics fontOf). */
int64_t gizlang_native_allocate(int32_t *status, Gizlang_Context *ctx, int64_t bytes) {
    (void)ctx;
    if (bytes < 0) { *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "a native allocation of a negative size"); return 0; }
    void *block = malloc(bytes ? (size_t)bytes : 16);
    if (!block) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    return (int64_t)(uintptr_t)block;
}
int64_t gizlang_native_free(int32_t *status, Gizlang_Context *ctx, int64_t address) {
    (void)status; (void)ctx; free((void *)(uintptr_t)address); return 0;
}

/* A native resource a value owns and a ledger of them (gizlang/native own, ledger, enter, leave), as native.c gives
 * them. A module loads no native library, so the only releases are the runtime's own: memory (kind 0) and a ledger
 * (kind 2). A release is its kind plus one here, not a function's address: a Wasm call through a pointer must match
 * the function's exact type, and native.c calls one release with two words or with four. One thread: no lock. */
typedef struct { uint64_t release, a; } Kept;
typedef struct { Kept *entries; int64_t count, capacity; } Ledger;
static void release_run(uint64_t release, uint64_t a);
static void ledger_run(Ledger *l) {
    Kept *entries = l->entries; int64_t count = l->count;
    l->entries = 0; l->count = 0; l->capacity = 0;
    for (int64_t i = count - 1; i >= 0; i--) release_run(entries[i].release, entries[i].a);
    free(entries);
}
static void release_run(uint64_t release, uint64_t a) {
    if (release == 1) free((void *)(uintptr_t)a);
    else if (release == 3 && a) { Ledger *l = (Ledger *)(uintptr_t)a; ledger_run(l); free(l); }
}
int64_t gizlang_native_release(int32_t *status, Gizlang_Context *ctx, int64_t kind) {
    (void)ctx;
    if (kind == 0 || kind == 2) return kind + 1;
    *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "no such native release in a Wasm module"); return 0;
}
typedef struct { uint64_t value, release, a; } OwnedCaptures;
typedef struct { Gizlang_CallableBox box; OwnedCaptures captures; } OwnedBox;
static const Gizlang_ValueLayout owned_captures = {GIZLANG_VALUE_SCALAR, 0, sizeof(OwnedCaptures), _Alignof(OwnedCaptures), NULL, NULL, 0};
static int64_t owned_code(int32_t *status, Gizlang_Context *ctx, int64_t env) {
    (void)status; (void)ctx; return (int64_t)((OwnedBox *)(uintptr_t)env)->captures.value;
}
static void owned_drop(Gizlang_Context *ctx, void *data) {
    (void)ctx; OwnedCaptures *owned = &((OwnedBox *)data)->captures; release_run(owned->release, owned->a);
}
static void owned_mark(void *data) { (void)data; }
int64_t gizlang_native_own(int32_t *status, Gizlang_Context *ctx, int64_t value, int64_t release, int64_t a, int64_t b, int64_t queue) {
    (void)b;
    if (queue) { *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "no native queue in a Wasm module"); return 0; }
    OwnedBox *owned = gizlang_buffer_allocate(ctx, sizeof(OwnedBox));
    if (!owned) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    *owned = (OwnedBox){{(void (*)(void))owned_code, (void (*)(void *, void *))owned_drop, (void (*)(void *))owned_mark, &owned_captures, offsetof(OwnedBox, captures)},
                        {(uint64_t)value, (uint64_t)release, (uint64_t)a}};
    return (int64_t)(uintptr_t)owned;
}
int64_t gizlang_native_ledger(int32_t *status, Gizlang_Context *ctx, int64_t first) {
    (void)ctx; (void)first;
    Ledger *l = calloc(1, sizeof(Ledger));
    if (!l) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    return (int64_t)(uintptr_t)l;
}
int64_t gizlang_native_ledger_enter(int32_t *status, Gizlang_Context *ctx, int64_t ledger, int64_t release,
                                    int64_t a, int64_t b, int64_t c, int64_t d) {
    (void)ctx; (void)b; (void)c; (void)d;
    Ledger *l = (Ledger *)(uintptr_t)ledger; if (!l || !release) return 0;
    if (l->count == l->capacity) {
        int64_t grown = l->capacity ? l->capacity * 2 : 16;
        Kept *more = realloc(l->entries, (size_t)grown * sizeof(Kept));
        if (!more) { *status = GIZLANG_FAULT_MEMORY; return 0; }
        l->entries = more; l->capacity = grown;
    }
    l->entries[l->count++] = (Kept){(uint64_t)release, (uint64_t)a};
    return 0;
}
int64_t gizlang_native_ledger_leave(int32_t *status, Gizlang_Context *ctx, int64_t ledger, int64_t release,
                                    int64_t count, int64_t a, int64_t b) {
    (void)status; (void)ctx; (void)count; (void)b;
    Ledger *l = (Ledger *)(uintptr_t)ledger; if (!l) return 0;
    for (int64_t i = l->count - 1; i >= 0; i--) {
        if (l->entries[i].release != (uint64_t)release || l->entries[i].a != (uint64_t)a) continue;
        memmove(&l->entries[i], &l->entries[i + 1], (size_t)(l->count - i - 1) * sizeof(Kept));
        l->count--; break;
    }
    return 0;
}
int64_t gizlang_native_ledger_run(int32_t *status, Gizlang_Context *ctx, int64_t ledger) {
    (void)status; (void)ctx;
    if (ledger) ledger_run((Ledger *)(uintptr_t)ledger);
    return 0;
}

/* Replay (runtime/replay.h) is native only: it stays off, so generated code
 * never calls these. */
int32_t gizlang_replay_mode = 0;
void gizlang_replay_put(int32_t *status, Gizlang_Context *context, int64_t kind, const void *layout, const void *value) {
    (void)status; (void)context; (void)kind; (void)layout; (void)value;
}
void gizlang_replay_take(int32_t *status, Gizlang_Context *context, int64_t kind, const void *layout, void *value) {
    (void)context; (void)kind; (void)layout; (void)value; *status = GIZLANG_FAULT_TASK;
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
    if (!gizlang_span_ok(address, length)) return GIZLANG_FAULT_OVERFLOW;
    put(stream, (const void *)(uintptr_t)address, (uint64_t)length);
    put(stream, "\n", 1);
    return 0;
}
static void code(int32_t stream, int32_t status) {
    if (status >= 0 && status < 100) put(stream, status < 10 ? "00" : "0", status < 10 ? 2 : 1);
    decimal(stream, status < 0 ? 0 - (uint64_t)(int64_t)status : (uint64_t)status, status < 0);
}
/* `runtime R%03d`, as process.c prints a fault, after what was thrown on the error stream (`gizlang: R%03d thrown
 * TEXT`, as gizlang_fault_report): a module that ended on a refused file call said nothing of why. */
static void fault(int32_t status) {
    if (gizlang_thrown_length >= 0) {
        say(2, "gizlang: R"); code(2, status); say(2, " thrown ");
        put(2, gizlang_thrown_text, (uint64_t)(gizlang_thrown_length < 4096 ? gizlang_thrown_length : 4096)); say(2, "\n");
    }
    say(1, "runtime R"); code(1, status); say(1, "\n");
}
/* The one World and the context code runs in: a process main opens and
 * closes it; host calls (gizlang_call) open it once and keep it, so state
 * bound by name (gizlang/live, state.giz) lives from one call to the next. */
static Gizlang_Resources *resources;
static Gizlang_Heap *world_heap;
Gizlang_Context gizlang_bare_context, *gizlang_bare_running;
Gizlang_Heap *gizlang_services_heap(Gizlang_Context *at) { return at && at == gizlang_bare_running ? world_heap : 0; }
/* No tasks here: a taken Ref is the one program's (heap.giz take). */
int64_t gizlang_task_taker(void) { return 1; }
void gizlang_task_busy(int64_t mark) { (void)mark; }
int64_t gizlang_task_phase(int64_t phase) { (void)phase; return 0; }
/* Task.parallel with one thread (parallel.c is the threaded one): each index in order on the caller, until one
 * faults. Without it a program whose library decodes in parallel (Image.textures) did not link for wasm. */
int32_t gizlang_parallel(Gizlang_Context *ctx, int32_t (*run)(Gizlang_Context *, void *, int64_t, void *), void *shared,
    int64_t count, void *cells, int64_t size) {
    for (int64_t index = 0; index < count; index++) {
        int32_t status = run(ctx, shared, index, (char *)cells + index * size);
        if (status) return status;
    }
    return 0;
}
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
/* Closing: named state is released (state.giz), then a World still holding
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
int64_t gizlang_system_ambient(int32_t *status, Gizlang_Context *context) { (void)status; (void)context; return 1; }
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
/* The wall clock in milliseconds since 1970-01-01 UTC. */
int64_t gizlang_system_time(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)status; (void)context; (void)system; return gizlang_entry_clock();
}
/* Task.now: the same clock (the host's), in milliseconds. A game's loading screen moves by it. */
int32_t gizlang_task_now(Gizlang_Context *context, int64_t *milliseconds) { (void)context; *milliseconds = gizlang_entry_clock(); return 0; }
/* Task.nanos: the host's monotonic clock in nanoseconds, as the native runtime's (a frame's parts are timed by it). */
int64_t gizlang_task_nanos(int32_t *status, Gizlang_Context *context) { (void)status; (void)context; return gizlang_entry_nanos(); }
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
    if (!gizlang_span_ok(address, length)) return 0;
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
/* A page has no files, users or host name: a directory or a file to open is ENOSYS (the SDK's NOT_SUPPORTED), so a
 * program that keeps data on the machine (gizlang/kept) keeps none there. With no handle, the calls on a file or a
 * directory are never reached; each is here so that a module which can reach them links (a rigged model's kept
 * centers made every game with a character fail to link for the web). */
#define BARE_NO_FILES (-38)
int64_t gizlang_system_directory(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    (void)status; (void)context; (void)system; (void)address; (void)length; return BARE_NO_FILES;
}
int64_t gizlang_system_open_path(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t mode) {
    (void)status; (void)context; (void)system; (void)address; (void)length; (void)mode; return BARE_NO_FILES;
}
static int64_t no_handle(int32_t *status) { *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "no file handle in a Wasm module"); return 0; }
void gizlang_system_info(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length, bool file, SystemFileInfo *out) {
    (void)context; (void)handle; (void)address; (void)length; (void)file; memset(out, 0, sizeof *out); no_handle(status);
}
int64_t gizlang_system_rename_to(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t target, int64_t from, int64_t from_length, int64_t to, int64_t to_length) {
    (void)context; (void)handle; (void)target; (void)from; (void)from_length; (void)to; (void)to_length; return no_handle(status);
}
int64_t gizlang_system_rename_to_no_replace(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t target, int64_t from, int64_t from_length, int64_t to, int64_t to_length) {
    (void)context; (void)handle; (void)target; (void)from; (void)from_length; (void)to; (void)to_length; return no_handle(status);
}
int64_t gizlang_system_sub(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    (void)context; (void)handle; (void)address; (void)length; return no_handle(status);
}
int64_t gizlang_system_stage(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    (void)context; (void)handle; (void)address; (void)length; return no_handle(status);
}
int64_t gizlang_system_sync(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)context; (void)handle; return no_handle(status); }
int64_t gizlang_system_remove(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length) {
    (void)context; (void)directory; (void)address; (void)length; return no_handle(status);
}
int64_t gizlang_system_touch(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length) {
    (void)context; (void)directory; (void)address; (void)length; return no_handle(status);
}
int64_t gizlang_system_make(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length) {
    (void)context; (void)directory; (void)address; (void)length; return no_handle(status);
}
int64_t gizlang_system_seek(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t offset) { (void)context; (void)handle; (void)offset; return no_handle(status); }
void gizlang_system_read(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit, Gizlang_OwnedSlice *out) {
    (void)context; (void)handle; (void)limit; out->address = 0; out->length = 0; no_handle(status);
}
void gizlang_system_read_at(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t offset, int64_t limit, Gizlang_OwnedSlice *out) {
    (void)context; (void)handle; (void)offset; (void)limit; out->address = 0; out->length = 0; no_handle(status);
}
int64_t gizlang_system_failure(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)context; (void)handle; return no_handle(status); }
int64_t gizlang_system_write(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    (void)context; (void)handle; (void)address; (void)length; return no_handle(status);
}
bool gizlang_system_close(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)context; (void)handle; no_handle(status); return false; }
/* No layer describes a code on a page: the SDK gives libuv's text. */
void gizlang_system_layer_describe(int32_t *status, Gizlang_Context *context, int64_t code, Gizlang_OwnedSlice *out) {
    (void)status; (void)context; (void)code; out->address = 0; out->length = 0;
}
void gizlang_system_user(int32_t *status, Gizlang_Context *context, int64_t system, int64_t uid, Gizlang_SystemText *out) {
    (void)status; (void)context; (void)system; (void)uid; memset(out, 0, sizeof *out); out->error = BARE_NO_FILES;
}
void gizlang_system_host(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_SystemText *out) {
    (void)status; (void)context; (void)system; memset(out, 0, sizeof *out); out->error = BARE_NO_FILES;
}
/* Ends the process with CODE (0-255); another code is EINVAL. */
int64_t gizlang_system_exit(int32_t *status, Gizlang_Context *context, int64_t system, int64_t code) {
    (void)status; (void)context; (void)system;
    if (code < 0 || code > 255) return -22;
    gizlang_entry_quit(code); return 0;
}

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
