// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* gizlang/native (sdk/core/native.giz): what a Gizlang library needs to drive code
 * it did not compile itself, such as a GPU driver or a kernel it generated:
 * a dynamic library's symbols, calls through them, raw memory, a CPU kernel
 * run on every core, and a native resource owned by a Gizlang value.
 *
 * Calls pass integer-class arguments only (pointers, sizes, handles, flags):
 * every driver API this serves (CUDA driver, Vulkan, HSA) takes those, and a
 * kernel Gizlang generates takes its arguments as one array of words. */
#include "runtime.h"
#include "value_layout.h"
#include "replay.h"
#ifdef _WIN32
#include "win32.h"
#else
#include <dlfcn.h>
#endif
#include <pthread.h>
#include <stdatomic.h>
#include <string.h>
#if defined(__linux__)
#include <errno.h>
#include <sys/syscall.h>
#include <unistd.h>
#endif

enum { NATIVE_ARGUMENTS = 20 };

static char *terminated(const void *address, int64_t length, char *small, size_t room) {
    if (length < 0) return NULL;
    char *text = (size_t)length < room ? small : malloc((size_t)length + 1);
    if (!text) return NULL;
    if (!gizlang_cstring(text, text == small ? room : (size_t)length + 1, (uint64_t)(uintptr_t)address, length)) {
        if (text != small) free(text); return NULL;
    }
    return text;
}
/* Why the last gizlang_native_open or gizlang_native_symbol of this thread failed, as the loader said (dlerror): the
 * loader's reason (a missing file, a refused TLS alignment) was lost, and finding it took a rebuild with a print. */
static _Thread_local char native_failure[512];
static void native_failed(const char *what) {
    const char *said = dlerror(); if (!said) said = what;
    size_t length = strlen(said); if (length >= sizeof native_failure) length = sizeof native_failure - 1;
    memcpy(native_failure, said, length); native_failure[length] = 0;
}
void gizlang_native_error(int32_t *status, Gizlang_Context *ctx, Gizlang_OwnedSlice *out) {
    size_t length = strlen(native_failure);
    void *data = gizlang_buffer_allocate(ctx, (uint64_t)length);
    if (!data && length) { *status = GIZLANG_FAULT_MEMORY; *out = (Gizlang_OwnedSlice){0, 0}; return; }
    memcpy(data, native_failure, length);
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, (int64_t)length};
}
/* A library by path (as dlopen finds it), or 0 when it is not there. */
int64_t gizlang_native_open(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length) {
    (void)status; (void)ctx;
    char small[256]; char *path = terminated((const void *)(uintptr_t)address, length, small, sizeof(small));
    if (!path) return 0;
    if (length) gizlang_inputs_library(path);
    void *library = dlopen(length ? path : NULL, RTLD_NOW | RTLD_LOCAL);
    if (!library) native_failed("the library does not load");
    if (path != small) free(path);
    return (int64_t)(uintptr_t)library;
}
/* A symbol's address in a library from gizlang_native_open, or 0. */
int64_t gizlang_native_symbol(int32_t *status, Gizlang_Context *ctx, int64_t library, int64_t address, int64_t length) {
    (void)status; (void)ctx;
    if (!library) return 0;
    char small[256]; char *name = terminated((const void *)(uintptr_t)address, length, small, sizeof(small));
    if (!name) return 0;
    void *symbol = dlsym((void *)(uintptr_t)library, name);
    if (!symbol) native_failed("the symbol is not there");
    if (name != small) free(name);
    return (int64_t)(uintptr_t)symbol;
}
/* The address of a function declared `from "LIB LIB ..."` (compiler/runtimecall.giz loadedLibrary) in the first of its
 * libraries that defines it, which stays open; 0 when none does. TEXT holds the library names, then the function's
 * name, each ended by a zero byte. An isolated live host calls it before it is confined (runtime/live.giz preload). */
void *gizlang_native_find(const char *text) {
    const char *name = text + strlen(text) + 1;
    for (const char *at = text; *at;) {
        size_t n = strcspn(at, " ");
        /* A library path is at most a file path; a library without the name is closed again. */
        char path[4096];
        if (n < sizeof(path)) {
            memcpy(path, at, n); path[n] = 0;
            void *library = dlopen(path, RTLD_NOW | RTLD_LOCAL);
            void *bound = library ? dlsym(library, name) : NULL;
            if (bound) return bound;
            if (library) dlclose(library);
        }
        at += n; while (*at == ' ') at++;
    }
    return NULL;
}
/* The function TEXT names (gizlang_native_find), bound at its first call: SLOT keeps it. Fault 15 when no library
 * defines it. */
void *gizlang_native_bind(int32_t *status, Gizlang_Context *ctx, _Atomic(void *) *slot, const char *text) {
    (void)ctx;
    void *bound = atomic_load_explicit(slot, memory_order_acquire);
    if (bound) return bound;
    bound = gizlang_native_find(text);
    if (bound) { atomic_store_explicit(slot, bound, memory_order_release); return bound; }
    *status = GIZLANG_FAULT_LIBRARY;
    return NULL;
}
typedef uint64_t W;
/* FUNCTION called with the little-endian words of ARGUMENTS (at most 16);
 * its integer result, or 0 for a void function. Status 3 for more words. */
int64_t gizlang_native_call(int32_t *status, Gizlang_Context *ctx, int64_t function, int64_t address, int64_t length) {
    (void)ctx;
    if (!function || length % 8 || length / 8 > NATIVE_ARGUMENTS) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    W a[NATIVE_ARGUMENTS] = {0};
    memcpy(a, (const void *)(uintptr_t)address, (size_t)length);
    void *f = (void *)(uintptr_t)function;
    /* Extra words are ignored by a callee taking fewer, so every call passes 20. */
    return (int64_t)((W(*)(W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W, W))f)(
        a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], a[12], a[13], a[14], a[15],
        a[16], a[17], a[18], a[19]);
}
/* The Linux system call NUMBER with the little-endian words of ARGUMENTS (at most 6): its result, or a negative errno.
 * For the kernel interfaces no library wraps (FUSE mounts, io_uring), so a static program loads no C library for them.
 * -ENOSYS off Linux. Status 3 for more words. */
int64_t gizlang_native_syscall(int32_t *status, Gizlang_Context *ctx, int64_t number, int64_t address, int64_t length) {
    (void)ctx;
    if (length % 8 || length / 8 > 6) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
#if defined(__linux__)
    W a[6] = {0};
    memcpy(a, (const void *)(uintptr_t)address, (size_t)length);
    long result = syscall((long)number, (long)a[0], (long)a[1], (long)a[2], (long)a[3], (long)a[4], (long)a[5]);
    return result < 0 ? -(int64_t)errno : result;
#else
    (void)number; (void)address;
    return -38;
#endif
}

/* Raw memory: aligned host blocks a driver or a kernel reads and writes. */
int64_t gizlang_native_allocate(int32_t *status, Gizlang_Context *ctx, int64_t bytes) {
    (void)ctx;
    if (bytes < 0) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    size_t size = ((size_t)bytes + 63) & ~(size_t)63;
    void *block = aligned_alloc(64, size ? size : 64);
    if (!block) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    return (int64_t)(uintptr_t)block;
}
int64_t gizlang_native_free(int32_t *status, Gizlang_Context *ctx, int64_t address) {
    (void)status; (void)ctx;
#ifdef _WIN32
    _aligned_free((void *)(uintptr_t)address);
#else
    free((void *)(uintptr_t)address);
#endif
    return 0;
}
/* LENGTH bytes at ADDRESS as a new bytes value. */
void gizlang_native_read(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (length < 0 || (length && !address)) { *status = GIZLANG_FAULT_OVERFLOW; return; }
    if (!length) return;
    void *data = gizlang_buffer_allocate(ctx, (uint64_t)length);
    if (!data) { *status = GIZLANG_FAULT_MEMORY; return; }
    memcpy(data, (const void *)(uintptr_t)address, (size_t)length);
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, length};
}
int64_t gizlang_native_write(int32_t *status, Gizlang_Context *ctx, int64_t target, int64_t address, int64_t length) {
    (void)ctx;
    if (length < 0 || (length && (!target || !address))) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    if (length) memcpy((void *)(uintptr_t)target, (const void *)(uintptr_t)address, (size_t)length);
    return 0;
}
int64_t gizlang_native_copy(int32_t *status, Gizlang_Context *ctx, int64_t target, int64_t source, int64_t length) {
    (void)ctx;
    if (length < 0 || (length && (!target || !source))) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    if (length) memmove((void *)(uintptr_t)target, (const void *)(uintptr_t)source, (size_t)length);
    return 0;
}
/* Writes the cache lines of LENGTH bytes at ADDRESS back to memory and drops them, for a device that does not snoop the
 * CPU caches (the NPU reads what memory holds): clflush and a fence on x86, dc civac and a barrier on Arm. */
int64_t gizlang_native_flush(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length) {
    (void)ctx;
    if (length < 0 || (length && !address)) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    uintptr_t at = (uintptr_t)address & ~(uintptr_t)63, end = (uintptr_t)address + (uintptr_t)length;
#if defined(__x86_64__) || defined(__i386__)
    for (; at < end; at += 64) __builtin_ia32_clflush((const void *)at);
    __builtin_ia32_mfence();
#elif defined(__aarch64__)
    for (; at < end; at += 64) __asm__ volatile("dc civac, %0" : : "r"(at) : "memory");
    __asm__ volatile("dsb sy" : : : "memory");
#else
    (void)at; (void)end;
#endif
    return 0;
}

/* A CPU kernel run on every core: void kernel(const uint64_t *arguments,
 * int64_t begin, int64_t end) over [0, count) in chunks of GRAIN, on
 * Task.parallel's one pool (runtime/parallel.c). */
typedef void (*Kernel)(const uint64_t *, int64_t, int64_t);
typedef struct { Kernel kernel; const uint64_t *arguments; int64_t count, grain; } Launch;
int32_t gizlang_parallel(Gizlang_Context *ctx, int32_t (*run)(Gizlang_Context *, void *, int64_t, void *), void *shared, int64_t count, void *cells, int64_t size);
static int32_t run_chunk(Gizlang_Context *ctx, void *shared, int64_t index, void *cell) {
    (void)ctx; (void)cell;
    Launch *launch = shared;
    int64_t begin = index * launch->grain, end = begin + launch->grain;
    if (end > launch->count) end = launch->count;
    launch->kernel(launch->arguments, begin, end);
    return 0;
}
int64_t gizlang_native_parallel(int32_t *status, Gizlang_Context *ctx, int64_t kernel, int64_t arguments, int64_t count, int64_t grain) {
    if (!kernel || count < 0 || grain <= 0) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    if (!count) return 0;
    Launch launch = { (Kernel)(uintptr_t)kernel, (const uint64_t *)(uintptr_t)arguments, count, grain };
    int64_t chunks = (count + grain - 1) / grain;
    if (chunks == 1) { launch.kernel(launch.arguments, 0, count); return 0; }
    int32_t failed = gizlang_parallel(ctx, run_chunk, &launch, chunks, NULL, 0);
    if (failed) *status = failed;
    return 0;
}

/* A native resource owned by a Gizlang value. gizlang_native_own returns a
 * function value () => u64 that gives VALUE; when its last copy is dropped,
 * RELEASE(A, B) runs, or with a QUEUE the call is put on it for the library
 * to run when it is safe (a GPU buffer the device may still be reading).
 * The box is the compiler's function-value layout (Gizlang_CallableBox,
 * compiler/llvm.giz emitErase): code, drop, mark, the captures' layout and
 * offset, then the captures. A collection reads the layout of every function
 * value it reaches; without it, it read VALUE as a layout (R-40401 in a GPU
 * Buffer under GC stress). The captures are words: nothing to trace. */
typedef struct Released { struct Released *next; W release, a, b; } Released;
typedef struct { _Atomic(Released *) head; } Queue;
typedef struct { W value, release, a, b; Queue *queue; } OwnedCaptures;
typedef struct { Gizlang_CallableBox box; OwnedCaptures captures; } OwnedBox;
static const Gizlang_ValueLayout owned_captures = {GIZLANG_VALUE_SCALAR, 0, sizeof(OwnedCaptures), _Alignof(OwnedCaptures), NULL, NULL, 0};
typedef OwnedCaptures Owned;
static int64_t owned_code(int32_t *status, Gizlang_Context *ctx, int64_t env) {
    (void)status; (void)ctx; return (int64_t)((OwnedBox *)(uintptr_t)env)->captures.value;
}
static void owned_drop(Gizlang_Context *ctx, void *data) {
    (void)ctx;
    Owned *owned = &((OwnedBox *)data)->captures;
    if (!owned->release) return;
    if (owned->queue) {
        Released *item = malloc(sizeof(*item));
        if (item) {
            *item = (Released){NULL, owned->release, owned->a, owned->b};
            Released *head = atomic_load(&owned->queue->head);
            do item->next = head; while (!atomic_compare_exchange_weak(&owned->queue->head, &head, item));
            return;
        }
    }
    ((void (*)(W, W))(uintptr_t)owned->release)(owned->a, owned->b);
}
static void owned_mark(void *data) { (void)data; }
int64_t gizlang_native_own(int32_t *status, Gizlang_Context *ctx, int64_t value, int64_t release, int64_t a, int64_t b, int64_t queue) {
    OwnedBox *owned = gizlang_buffer_allocate(ctx, sizeof(OwnedBox));
    if (!owned) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    *owned = (OwnedBox){{(void (*)(void))owned_code, (void (*)(void *, void *))owned_drop, (void (*)(void *))owned_mark, &owned_captures, offsetof(OwnedBox, captures)},
                        {(W)value, (W)release, (W)a, (W)b, (Queue *)(uintptr_t)queue}};
    return (int64_t)(uintptr_t)owned;
}
int64_t gizlang_native_queue(int32_t *status, Gizlang_Context *ctx) {
    (void)ctx;
    Queue *queue = calloc(1, sizeof(Queue));
    if (!queue) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    return (int64_t)(uintptr_t)queue;
}
/* The releases queued so far, oldest first, as words (release, a, b), taken
 * off the queue: the library runs them once the device is done. */
void gizlang_native_drain(int32_t *status, Gizlang_Context *ctx, int64_t queue, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!queue) return;
    Released *list = atomic_exchange(&((Queue *)(uintptr_t)queue)->head, NULL), *ordered = NULL;
    int64_t count = 0;
    while (list) { Released *next = list->next; list->next = ordered; ordered = list; list = next; count++; }
    if (!count) return;
    W *words = gizlang_buffer_allocate(ctx, (uint64_t)count * 24);
    if (!words) { *status = GIZLANG_FAULT_MEMORY; while (ordered) { Released *next = ordered->next; free(ordered); ordered = next; } return; }
    int64_t i = 0;
    while (ordered) { Released *next = ordered->next; words[i++] = ordered->release; words[i++] = ordered->a; words[i++] = ordered->b; free(ordered); ordered = next; }
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)words, count * 24};
}
/* The f32 items of DATA (a Vec<f32>: address, count) copied to TARGET, and
 * COUNT f32 items at ADDRESS as a new Vec<f32>: a device buffer's contents
 * moved without a bytes value between. */
int64_t gizlang_native_write_f32(int32_t *status, Gizlang_Context *ctx, int64_t target, int64_t address, int64_t count) {
    (void)ctx;
    if (count < 0 || count > INT64_MAX / 4 || (count && (!target || !address))) { *status = GIZLANG_FAULT_OVERFLOW; return 0; }
    if (count) memcpy((void *)(uintptr_t)target, (const void *)(uintptr_t)address, (size_t)count * 4);
    return 0;
}
void gizlang_native_read_f32(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t count, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (count < 0 || count > INT64_MAX / 4 || (count && !address)) { *status = GIZLANG_FAULT_OVERFLOW; return; }
    if (!count) return;
    void *data = gizlang_buffer_allocate(ctx, (uint64_t)count * 4);
    if (!data) { *status = GIZLANG_FAULT_MEMORY; return; }
    memcpy(data, (const void *)(uintptr_t)address, (size_t)count * 4);
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, count};
}

/* C callbacks for a library that calls back on the caller's thread (NVDEC's
 * parser, a window's procedure): a fixed pool of functions of up to four integer
 * words, int f(void *user, void *arg) for most. A slot
 * forwards ARG to a native int TARGET(FIRST, ARG) when TARGET is set,
 * and answers RESULT when that returns 0 (0 otherwise, or RESULT with no
 * TARGET); with SIZE > 0 it also puts the SIZE bytes at ARG (none when ARG is
 * null) on RECORDS with the slot's TAG. RECORDS keeps the order of the calls
 * of every slot that shares it; the library drains it after its call returns. 
 * SIZE -32 makes a slot a procedure of four words (a Win32 window procedure,
 * hwnd, message, wParam, lParam): it records the four words and answers
 * TARGET(the four words) (DefWindowProcW), except for the message FIRST, which
 * it answers RESULT (WM_CLOSE: the program decides). */
enum { CALLBACKS = 64 };
typedef struct Record { struct Record *next; int64_t tag, size; unsigned char data[]; } Record;
typedef struct { _Atomic(Record *) head; } Records;
typedef struct { _Atomic int used; W target, first; int64_t size, result, tag; Records *records; } Callback;
static Callback callbacks[CALLBACKS];
static W callback_run(int slot, W a0, W a1, W a2, W a3) {
    Callback *c = &callbacks[slot];
    if (c->size == -32) {
        W words[4] = {a0, a1, a2, a3};
        if (c->records) {
            Record *r = malloc(sizeof(Record) + 32);
            if (r) {
                r->tag = c->tag; r->size = 32; memcpy(r->data, words, 32);
                r->next = atomic_load(&c->records->head);
                while (!atomic_compare_exchange_weak(&c->records->head, &r->next, r)) {}
            }
        }
        if (a1 == c->first || !c->target) return (W)c->result;
        return ((W (*)(W, W, W, W))(uintptr_t)c->target)(a0, a1, a2, a3);
    }
    void *arg = (void *)(uintptr_t)a1;
    int answer = (int)c->result;
    if (c->target) answer = ((int (*)(W, W))(uintptr_t)c->target)(c->first, (W)(uintptr_t)arg) == 0 ? (int)c->result : 0;
    if (c->size != 0 && c->records) {
        /* -8 records the integer-class callback argument itself, including zero. */
        int64_t size = c->size == -8 ? 8 : arg && c->size > 0 ? c->size : 0;
        Record *r = malloc(sizeof(Record) + (size_t)size);
        if (!r) return 0;
        r->tag = c->tag; r->size = size;
        if (c->size == -8) { W word = (W)(uintptr_t)arg; memcpy(r->data, &word, 8); }
        else if (size) memcpy(r->data, arg, (size_t)size);
        r->next = atomic_load(&c->records->head);
        while (!atomic_compare_exchange_weak(&c->records->head, &r->next, r)) {}
    }
    return (W)(unsigned)answer;
}
#define SLOT(i) static W callback_##i(W a0, W a1, W a2, W a3) { return callback_run(i, a0, a1, a2, a3); }
SLOT(0) SLOT(1) SLOT(2) SLOT(3) SLOT(4) SLOT(5) SLOT(6) SLOT(7)
SLOT(8) SLOT(9) SLOT(10) SLOT(11) SLOT(12) SLOT(13) SLOT(14) SLOT(15)
SLOT(16) SLOT(17) SLOT(18) SLOT(19) SLOT(20) SLOT(21) SLOT(22) SLOT(23)
SLOT(24) SLOT(25) SLOT(26) SLOT(27) SLOT(28) SLOT(29) SLOT(30) SLOT(31)
SLOT(32) SLOT(33) SLOT(34) SLOT(35) SLOT(36) SLOT(37) SLOT(38) SLOT(39)
SLOT(40) SLOT(41) SLOT(42) SLOT(43) SLOT(44) SLOT(45) SLOT(46) SLOT(47)
SLOT(48) SLOT(49) SLOT(50) SLOT(51) SLOT(52) SLOT(53) SLOT(54) SLOT(55)
SLOT(56) SLOT(57) SLOT(58) SLOT(59) SLOT(60) SLOT(61) SLOT(62) SLOT(63)
static W (*const slots[CALLBACKS])(W, W, W, W) = {
    callback_0, callback_1, callback_2, callback_3, callback_4, callback_5, callback_6, callback_7,
    callback_8, callback_9, callback_10, callback_11, callback_12, callback_13, callback_14, callback_15,
    callback_16, callback_17, callback_18, callback_19, callback_20, callback_21, callback_22, callback_23,
    callback_24, callback_25, callback_26, callback_27, callback_28, callback_29, callback_30, callback_31,
    callback_32, callback_33, callback_34, callback_35, callback_36, callback_37, callback_38, callback_39,
    callback_40, callback_41, callback_42, callback_43, callback_44, callback_45, callback_46, callback_47,
    callback_48, callback_49, callback_50, callback_51, callback_52, callback_53, callback_54, callback_55,
    callback_56, callback_57, callback_58, callback_59, callback_60, callback_61, callback_62, callback_63};
/* A free slot set up as above: its function's address, or 0 when all are taken. */
int64_t gizlang_native_callback(int32_t *status, Gizlang_Context *ctx, int64_t target, int64_t first, int64_t size, int64_t result, int64_t tag, int64_t records) {
    (void)status; (void)ctx;
    for (int i = 0; i < CALLBACKS; i++) {
        int free = 0;
        if (!atomic_compare_exchange_strong(&callbacks[i].used, &free, 1)) continue;
        Callback *c = &callbacks[i];
        c->target = (W)target; c->first = (W)first; c->size = size; c->result = result; c->tag = tag;
        c->records = (Records *)(uintptr_t)records;
        return (int64_t)(uintptr_t)slots[i];
    }
    return 0;
}
/* Frees the slot of the function at ADDRESS. */
int64_t gizlang_native_uncallback(int32_t *status, Gizlang_Context *ctx, int64_t address) {
    (void)status; (void)ctx;
    for (int i = 0; i < CALLBACKS; i++) {
        if ((int64_t)(uintptr_t)slots[i] != address) continue;
        callbacks[i].target = 0; callbacks[i].records = NULL;
        atomic_store(&callbacks[i].used, 0);
    }
    return 0;
}
/* A new, empty list of records; gizlang_native_unrecord frees it and what it holds. */
int64_t gizlang_native_records(int32_t *status, Gizlang_Context *ctx) {
    (void)ctx;
    Records *r = calloc(1, sizeof(Records));
    if (!r) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    return (int64_t)(uintptr_t)r;
}
/* The records taken off R, oldest first. */
static Record *records_take(Records *r) {
    Record *list = atomic_exchange(&r->head, NULL), *ordered = NULL;
    while (list) { Record *next = list->next; list->next = ordered; ordered = list; list = next; }
    return ordered;
}
/* The records so far, oldest first, taken off the list: each is its tag and
 * size (8 bytes each, little-endian) and its bytes. */
void gizlang_native_recorded(int32_t *status, Gizlang_Context *ctx, int64_t records, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!records) return;
    Record *list = records_take((Records *)(uintptr_t)records);
    int64_t total = 0;
    for (Record *r = list; r; r = r->next) total += 16 + r->size;
    unsigned char *data = total ? gizlang_buffer_allocate(ctx, (uint64_t)total) : NULL;
    if (total && !data) *status = GIZLANG_FAULT_MEMORY;
    int64_t at = 0;
    while (list) {
        Record *next = list->next;
        if (data) { memcpy(data + at, &list->tag, 8); memcpy(data + at + 8, &list->size, 8); memcpy(data + at + 16, list->data, (size_t)list->size); }
        at += 16 + list->size;
        free(list); list = next;
    }
    if (data) *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, total};
}
int64_t gizlang_native_unrecord(int32_t *status, Gizlang_Context *ctx, int64_t records) {
    (void)status; (void)ctx;
    if (!records) return 0;
    Records *r = (Records *)(uintptr_t)records;
    Record *list = records_take(r);
    while (list) { Record *next = list->next; free(list); list = next; }
    free(r);
    return 0;
}
