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
#include "process.h"
#include "value_layout.h"
#include "replay.h"
#ifdef _WIN32
#include "win32.h"
#else
#include <dlfcn.h>
#include <sys/mman.h>
#include <unistd.h>
#if defined(__APPLE__)
#include <mach-o/dyld.h>
#endif
#endif
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <string.h>
#if defined(__linux__)
#include <errno.h>
#include <sys/syscall.h>
#endif

enum { NATIVE_ARGUMENTS = 20 };

static char *terminated(const void *address, int64_t length, char *small, size_t room) {
    if (!gizlang_span_ok((uint64_t)(uintptr_t)address, length)) return NULL;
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
    void *data = length ? gizlang_buffer_allocate(ctx, (uint64_t)length) : NULL;
    if (!data && length) { *status = GIZLANG_FAULT_MEMORY; *out = (Gizlang_OwnedSlice){0, 0}; return; }
    if (length) memcpy(data, native_failure, length);
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, (int64_t)length};
}
/* Opens the library NAME: a bare file name first beside the program, where a program ships the libraries it loads
 * (gizlang/webgpu's wgpu-native; tools/cli/libraries.giz puts them there), then as the system's loader finds it. A path
 * is opened as it is. Every native load goes through here, so a declaration and gizlang/native find the same file. */
static void *native_load(const char *name, int flags) {
    if (name && !strchr(name, '/') && !strchr(name, '\\')) {
        char self[4096]; size_t length = gizlang_executable_path(self, sizeof self);
        while (length > 0 && self[length - 1] != '/' && self[length - 1] != '\\') length--;
        size_t n = strlen(name);
        if (length > 0 && length + n < sizeof self) {
            memcpy(self + length, name, n + 1);
            void *beside = dlopen(self, flags);
            if (beside) return beside;
            /* A file that lies there and does not load is the answer, with the loader's reason: the search of the
             * system after it said only that no such file was found. */
#if !defined(_WIN32)
            if (access(self, F_OK) == 0) return NULL;
#endif
        }
    }
    return dlopen(name, flags);
}
/* A library by path (as dlopen finds it), or 0 when it is not there. */
int64_t gizlang_native_open(int32_t *status, Gizlang_Context *ctx, int64_t address, int64_t length, int64_t global) {
    (void)status; (void)ctx;
    char small[256]; char *path = terminated((const void *)(uintptr_t)address, length, small, sizeof(small));
    if (!path) return 0;
    /* What a foreign library reads is not noted: a run that loads one keeps no pass (tools/cli/test.giz recordedInputs). */
    if (length) gizlang_inputs_note('x', -1, path, strlen(path));
    /* RTLD_GLOBAL: the libraries loaded after it bind to its symbols (a CPython runtime, libgiznapi). */
    void *library = length ? native_load(path, RTLD_NOW | (global ? RTLD_GLOBAL : RTLD_LOCAL)) : dlopen(NULL, RTLD_NOW | RTLD_LOCAL);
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
/* Loads a compiled Gizlang shared plugin at PATH, applies optional NUL-separated KEY=VALUE
 * environment entries in ENV, binds NUL-separated ARGS to sys.arguments(), and runs its
 * gizlang_entry in-process on the current World. Returns the plugin's exit code (0..255),
 * or -1 if dlopen failed, or -2 if gizlang_entry is absent (leaving Native.error() set). */
int64_t gizlang_native_run_plugin(
    int32_t *status, Gizlang_Context *ctx,
    int64_t path_addr, int64_t path_len,
    int64_t args_addr, int64_t args_len,
    int64_t env_addr, int64_t env_len
) {
    if (path_len <= 0 || !gizlang_span_ok((uint64_t)path_addr, path_len)) {
        native_failed("invalid plugin path"); return -1;
    }
    if (args_len < 0 || (args_len > 0 && !gizlang_span_ok((uint64_t)args_addr, args_len))) {
        native_failed("invalid plugin arguments"); return -1;
    }
    if (env_len < 0 || (env_len > 0 && !gizlang_span_ok((uint64_t)env_addr, env_len))) {
        native_failed("invalid plugin environment"); return -1;
    }
    char small_path[512];
    char *path = terminated((const void *)(uintptr_t)path_addr, path_len, small_path, sizeof(small_path));
    if (!path) { native_failed("out of memory"); return -1; }
    if (env_len > 0) {
        const char *env_raw = (const char *)(uintptr_t)env_addr;
        int64_t pos = 0;
        while (pos < env_len) {
            int64_t end = pos;
            while (end < env_len && env_raw[end] != '\0') end++;
            if (end > pos) {
                char *pair = (char *)malloc((size_t)(end - pos) + 1);
                if (pair) {
                    memcpy(pair, env_raw + pos, (size_t)(end - pos));
                    pair[end - pos] = '\0';
                    char *eq = strchr(pair, '=');
                    if (eq && eq > pair) {
                        *eq = '\0';
#ifdef _WIN32
                        _putenv_s(pair, eq + 1);
#else
                        setenv(pair, eq + 1, 1);
#endif
                    }
                    free(pair);
                }
            }
            pos = end + 1;
        }
    }
    void *library = native_load(path, RTLD_NOW | RTLD_GLOBAL);
    if (path != small_path) free(path);
    if (!library) { native_failed("the plugin does not load"); return -1; }
    Gizlang_Entry entry = (Gizlang_Entry)dlsym(library, "gizlang_entry");
    if (!entry) { native_failed("the plugin has no gizlang_entry"); return -2; }
    int32_t *kind_ptr = (int32_t *)dlsym(library, "gizlang_entry_kind");
    int32_t kind = kind_ptr ? *kind_ptr : 0;
    int argc = 0;
    char *args_copy = NULL;
    char **argv = NULL;
    if (args_len > 0) {
        args_copy = (char *)malloc((size_t)args_len + 1);
        if (!args_copy) { native_failed("out of memory"); return -1; }
        memcpy(args_copy, (const void *)(uintptr_t)args_addr, (size_t)args_len);
        args_copy[args_len] = '\0';
        int64_t pos = 0;
        while (pos < args_len) {
            argc++;
            while (pos < args_len && args_copy[pos] != '\0') pos++;
            pos++;
        }
        argv = (char **)malloc((size_t)(argc + 1) * sizeof(char *));
        if (!argv) { free(args_copy); native_failed("out of memory"); return -1; }
        int idx = 0;
        pos = 0;
        while (pos < args_len && idx < argc) {
            argv[idx++] = args_copy + pos;
            while (pos < args_len && args_copy[pos] != '\0') pos++;
            pos++;
        }
        argv[idx] = NULL;
    }
    int prev_argc = 0;
    char **prev_argv = NULL;
    gizlang_system_arguments_get(&prev_argc, &prev_argv);
    gizlang_system_arguments(argc, argv);
    int64_t result = entry(status, ctx);
    gizlang_system_arguments(prev_argc, prev_argv);
    free(argv);
    free(args_copy);
    /* Report any uncaught plugin fault and return non-zero so failed commands never exit 0. */
    if (*status) {
        gizlang_fault_report(ctx, *status);
        *status = 0;
        return 1;
    }
    return (int64_t)gizlang_main_status(result, kind);
}
/* Preloads extended SDK domain libraries (libgiz_sdk-sql, libgiz_sdk-media) into global symbol scope beside the thin
 * bin/gizlang executable so live generations resolve extended SDK symbols (sql, html, csv, graphics, etc.). */
#if !defined(_WIN32)
static pthread_once_t preload_sdk_once = PTHREAD_ONCE_INIT;
static void preload_sdk_one(const char *root, const char *name, const char *ext) {
    const char *dirs[2] = { "/lib/gizlang/domain/libgiz_", "/lib/libgiz_" };
    for (int i = 0; i < 2; i++) {
        char candidate[4096];
        int len = snprintf(candidate, sizeof(candidate), "%s%s%s.%s", root, dirs[i], name, ext);
        if (len > 0 && (size_t)len < sizeof(candidate) && access(candidate, R_OK) == 0) {
            if (dlopen(candidate, RTLD_NOW | RTLD_GLOBAL) != NULL) return;
        }
    }
}
static void preload_sdk_init(void) {
    char exe[4096];
    size_t n = gizlang_executable_path(exe, sizeof(exe));
    if (n == 0 || n >= sizeof(exe)) return;
    char *slash = strrchr(exe, '/');
    if (!slash) return;
    *slash = '\0';
    char *parent = strrchr(exe, '/');
    if (!parent) return;
    *parent = '\0';
#if defined(__APPLE__)
    const char *ext = "dylib";
#else
    const char *ext = "so";
#endif
    preload_sdk_one(exe, "sdk-sql", ext);
    preload_sdk_one(exe, "sdk-media", ext);
}
#endif
void gizlang_live_preload_sdk(void) {
#if !defined(_WIN32)
    pthread_once(&preload_sdk_once, preload_sdk_init);
#endif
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
            void *library = native_load(path, RTLD_NOW | RTLD_GLOBAL);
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
    *status = gizlang_fault_because(GIZLANG_FAULT_LIBRARY, "a native function is not in the libraries the program loaded: "); gizlang_fault_adding(text);
    return NULL;
}
typedef uint64_t W;
/* FUNCTION called with the little-endian words of ARGUMENTS (at most 20);
 * its integer result, or 0 for a void function. Status 3 for more words. */
int64_t gizlang_native_call(int32_t *status, Gizlang_Context *ctx, int64_t function, int64_t address, int64_t length) {
    (void)ctx;
    if (!function || !gizlang_span_ok(address, length) || length % 8 || length / 8 > NATIVE_ARGUMENTS) {
        *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW,
            "a native call's arguments are not whole words, or are more than it takes"); return 0; }
    W a[NATIVE_ARGUMENTS] = {0};
    if (length) memcpy(a, (const void *)(uintptr_t)address, (size_t)length);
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
    if (!gizlang_span_ok(address, length) || length % 8 || length / 8 > 6) {
        *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW,
            "a native call's arguments are not whole words, or are more than it takes"); return 0; }
#if defined(__linux__)
    W a[6] = {0};
    if (length) memcpy(a, (const void *)(uintptr_t)address, (size_t)length);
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
    if (bytes < 0) { *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "a native allocation of a negative size"); return 0; }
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
/* A CPU kernel run on every core: void kernel(const uint64_t *arguments,
 * int64_t begin, int64_t end) over [0, count) in chunks of GRAIN, on
 * Task.parallel's one pool (runtime/parallel.c). */
typedef void (*Kernel)(const uint64_t *, int64_t, int64_t);
typedef struct { Kernel kernel; const uint64_t *arguments; int64_t count, grain; } Launch;
int32_t gizlang_parallel(Gizlang_Context *ctx, int32_t (*run)(Gizlang_Context *, void *, int64_t, void *), void *shared, int64_t count, void *cells, int64_t size);
static int32_t run_chunk(Gizlang_Context *ctx, void *shared, int64_t index, void *cell) {
    (void)ctx; (void)cell;
    Launch *launch = shared;
    int64_t begin = index * launch->grain, left = launch->count - begin;
    int64_t end = left < launch->grain ? launch->count : begin + launch->grain;
    launch->kernel(launch->arguments, begin, end);
    return 0;
}
int64_t gizlang_native_parallel(int32_t *status, Gizlang_Context *ctx, int64_t kernel, int64_t arguments, int64_t count, int64_t grain) {
    if (!kernel || count < 0 || grain <= 0) { *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "Task.parallel over a native kernel: no kernel, a negative count or a grain under 1"); return 0; }
    if (!count) return 0;
    Launch launch = { (Kernel)(uintptr_t)kernel, (const uint64_t *)(uintptr_t)arguments, count, grain };
    int64_t chunks = 1 + (count - 1) / grain;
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
/* REFS: the queue's owner (Native.queue) and each Owned that names it. Once the owner is gone (CLOSED, queue_free), a
 * drop runs nothing (the memory went with its owner's ledger) and the last reference frees the queue. */
typedef struct { _Atomic(Released *) head; _Atomic int64_t refs; _Atomic int closed; } Queue;
static void queue_unref(Queue *q) {
    if (atomic_fetch_sub(&q->refs, 1) != 1) return;
    Released *at = atomic_exchange(&q->head, NULL);
    while (at) { Released *next = at->next; free(at); at = next; }
    free(q);
}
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
    if (owned->queue && atomic_load(&owned->queue->closed)) { queue_unref(owned->queue); return; }
    if (owned->queue) {
        Released *item = malloc(sizeof(*item));
        if (item) {
            *item = (Released){NULL, owned->release, owned->a, owned->b};
            Released *head = atomic_load(&owned->queue->head);
            do item->next = head; while (!atomic_compare_exchange_weak(&owned->queue->head, &head, item));
            queue_unref(owned->queue);
            return;
        }
        /* Re-check closed on OOM so we never release a resource whose owning ledger already tore down the device. */
        if (atomic_load(&owned->queue->closed)) { queue_unref(owned->queue); return; }
    }
    ((void (*)(W, W))(uintptr_t)owned->release)(owned->a, owned->b);
    if (owned->queue) queue_unref(owned->queue);
}
static void owned_mark(void *data) { (void)data; }
int64_t gizlang_native_own(int32_t *status, Gizlang_Context *ctx, int64_t value, int64_t release, int64_t a, int64_t b, int64_t queue) {
    OwnedBox *owned = gizlang_buffer_allocate(ctx, sizeof(OwnedBox));
    if (!owned) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    if (queue && release) atomic_fetch_add(&((Queue *)(uintptr_t)queue)->refs, 1);
    *owned = (OwnedBox){{(void (*)(void))owned_code, (void (*)(void *, void *))owned_drop, (void (*)(void *))owned_mark, &owned_captures, offsetof(OwnedBox, captures)},
                        {(W)value, (W)release, (W)a, (W)b, (Queue *)(uintptr_t)queue}};
    return (int64_t)(uintptr_t)owned;
}
int64_t gizlang_native_queue(int32_t *status, Gizlang_Context *ctx) {
    (void)ctx;
    Queue *queue = calloc(1, sizeof(Queue));
    if (!queue) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    atomic_store(&queue->refs, 1);
    return (int64_t)(uintptr_t)queue;
}
/* A ledger (Native.ledger): the releases of what a native library took and has not given back yet (a driver's memory,
 * a window, a session, a context it retained), each RELEASE(A, B, C, D) (a C function of up to four integer words: one
 * of fewer arguments ignores the rest). The value that holds it runs them when it is dropped, as when its World ends:
 * FIRST() (a device's synchronize, or 0) and then each, newest first; Native.close runs them at once (a dispose), and
 * the ledger stays, empty. Native.leave takes one out when the library gave it back itself. A World that ended kept
 * all the device memory its Gpu had taken before (2.6 GB after 30 tests in one process, 2026-11-20). A lock: a World's
 * tasks may run on threads. */
typedef struct { W release, a, b, c, d; } LedgerEntry;
typedef struct { atomic_flag lock; W first; LedgerEntry *entries; int64_t count, capacity; } Ledger;
static void ledger_lock(Ledger *l) {
    while (atomic_flag_test_and_set_explicit(&l->lock, memory_order_acquire)) {
#if defined(__x86_64__)
        __builtin_ia32_pause();
#elif defined(__aarch64__)
        __asm__ __volatile__("yield");
#endif
    }
}
static void ledger_unlock(Ledger *l) { atomic_flag_clear_explicit(&l->lock, memory_order_release); }
int64_t gizlang_native_ledger(int32_t *status, Gizlang_Context *ctx, int64_t first) {
    (void)ctx;
    Ledger *l = calloc(1, sizeof(Ledger));
    if (!l) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    atomic_flag_clear(&l->lock); l->first = (W)first;
    return (int64_t)(uintptr_t)l;
}
int64_t gizlang_native_ledger_enter(int32_t *status, Gizlang_Context *ctx, int64_t ledger, int64_t release,
                                    int64_t a, int64_t b, int64_t c, int64_t d) {
    (void)ctx;
    Ledger *l = (Ledger *)(uintptr_t)ledger; if (!l || !release) return 0;
    ledger_lock(l);
    if (l->count == l->capacity) {
        int64_t grown = l->capacity ? l->capacity * 2 : 16;
        LedgerEntry *more = realloc(l->entries, (size_t)grown * sizeof(LedgerEntry));
        if (!more) { ledger_unlock(l); *status = GIZLANG_FAULT_MEMORY; return 0; }
        l->entries = more; l->capacity = grown;
    }
    l->entries[l->count++] = (LedgerEntry){(W)release, (W)a, (W)b, (W)c, (W)d};
    ledger_unlock(l);
    return 0;
}
/* Takes out the newest entry of RELEASE whose first COUNT (1 or 2) words are A and B: the library gave it back itself. */
int64_t gizlang_native_ledger_leave(int32_t *status, Gizlang_Context *ctx, int64_t ledger, int64_t release,
                                    int64_t count, int64_t a, int64_t b) {
    (void)status; (void)ctx;
    Ledger *l = (Ledger *)(uintptr_t)ledger; if (!l) return 0;
    ledger_lock(l);
    for (int64_t i = l->count - 1; i >= 0; i--) {
        if (l->entries[i].release == (W)release && l->entries[i].a == (W)a && (count < 2 || l->entries[i].b == (W)b)) {
            memmove(&l->entries[i], &l->entries[i + 1], (size_t)(l->count - i - 1) * sizeof(LedgerEntry));
            l->count--;
            break;
        }
    }
    ledger_unlock(l);
    return 0;
}
/* FIRST and the entries, newest first, outside the lock: a release may enter or leave (a session's end). */
static void ledger_run(Ledger *l) {
    ledger_lock(l);
    LedgerEntry *entries = l->entries; int64_t count = l->count;
    l->entries = NULL; l->count = 0; l->capacity = 0;
    ledger_unlock(l);
    if (count > 0 && l->first) ((void (*)(void))(uintptr_t)l->first)();
    for (int64_t i = count - 1; i >= 0; i--) {
        LedgerEntry e = entries[i];
        ((void (*)(W, W, W, W))(uintptr_t)e.release)(e.a, e.b, e.c, e.d);
    }
    free(entries);
}
int64_t gizlang_native_ledger_run(int32_t *status, Gizlang_Context *ctx, int64_t ledger) {
    (void)status; (void)ctx;
    if (ledger) ledger_run((Ledger *)(uintptr_t)ledger);
    return 0;
}
static void ledger_close(W ledger, W unused) {
    (void)unused;
    Ledger *l = (Ledger *)(uintptr_t)ledger; if (!l) return;
    ledger_run(l); free(l);
}
/* Native.allocate's memory given back, as a release (an Owned's or a ledger entry's). */
static void block_free(W address, W unused) {
    (void)unused;
#ifdef _WIN32
    _aligned_free((void *)(uintptr_t)address);
#else
    free((void *)(uintptr_t)address);
#endif
}
/* The owner of a queue (Native.queue) is gone: the releases on it are dropped without running (what they gave back
 * went with the owner's ledger), later drops run none, and the last reference frees it. */
static void queue_free(W queue, W unused) {
    (void)unused;
    Queue *q = (Queue *)(uintptr_t)queue; if (!q) return;
    atomic_store(&q->closed, 1);
    Released *at = atomic_exchange(&q->head, NULL);
    while (at) { Released *next = at->next; free(at); at = next; }
    queue_unref(q);
}
/* The releases queued so far, oldest first, as words (release, a, b), taken
 * off the queue: the library runs them once the device is done. */
void gizlang_native_drain(int32_t *status, Gizlang_Context *ctx, int64_t queue, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!queue) return;
    Queue *pending = (Queue *)(uintptr_t)queue;
    Released *list = atomic_exchange(&pending->head, NULL);
    int64_t count = 0;
    for (Released *at = list; at; at = at->next) count++;
    if (!count) return;
    W *words = gizlang_buffer_allocate(ctx, (uint64_t)count * 24);
    if (!words) {
        /* Keep older releases behind any concurrently queued ones; a failed drain gives up no ownership. */
        for (;;) {
            Released *newer = atomic_exchange(&pending->head, NULL);
            if (newer) { Released *tail = newer; while (tail->next) tail = tail->next; tail->next = list; list = newer; }
            Released *empty = NULL;
            if (atomic_compare_exchange_strong(&pending->head, &empty, list)) break;
        }
        *status = GIZLANG_FAULT_MEMORY; return;
    }
    int64_t i = count * 3;
    while (list) { Released *next = list->next; i -= 3; words[i] = list->release; words[i + 1] = list->a; words[i + 2] = list->b; free(list); list = next; }
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)words, count * 24};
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
typedef struct { _Atomic(Record *) head; _Atomic int64_t refs; } Records;
static Record *records_take(Records *r);
static void records_retain(Records *r) { if (r) atomic_fetch_add_explicit(&r->refs, 1, memory_order_relaxed); }
static void records_release(Records *r) {
    if (!r || atomic_fetch_sub_explicit(&r->refs, 1, memory_order_acq_rel) != 1) return;
    Record *list = records_take(r);
    while (list) { Record *next = list->next; free(list); list = next; }
    free(r);
}
typedef struct { int used, active; W target, first; int64_t size, result, tag; Records *records; } Callback;
static Callback callbacks[CALLBACKS];
static pthread_mutex_t callbacks_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t callbacks_cond = PTHREAD_COND_INITIALIZER;
static _Thread_local int callback_current_slot = -1;
static W callback_run(int slot, W a0, W a1, W a2, W a3) {
    pthread_mutex_lock(&callbacks_lock);
    Callback *c = &callbacks[slot];
    if (c->used != 1) { pthread_mutex_unlock(&callbacks_lock); return 0; }
    Callback snap = *c;
    records_retain(snap.records);
    c->active++;
    pthread_mutex_unlock(&callbacks_lock);
    int prev_slot = callback_current_slot;
    callback_current_slot = slot;
    W ret = 0;
    if (snap.size == -32) {
        W words[4] = {a0, a1, a2, a3};
        if (snap.records) {
            Record *r = malloc(sizeof(Record) + 32);
            if (r) {
                r->tag = snap.tag; r->size = 32; memcpy(r->data, words, 32);
                r->next = atomic_load(&snap.records->head);
                while (!atomic_compare_exchange_weak(&snap.records->head, &r->next, r)) {}
            }
        }
        if (a1 == snap.first || !snap.target) ret = (W)snap.result;
        else ret = ((W (*)(W, W, W, W))(uintptr_t)snap.target)(a0, a1, a2, a3);
    } else {
        void *arg = (void *)(uintptr_t)a1;
        int answer = (int)snap.result;
        if (snap.target) answer = ((int (*)(W, W))(uintptr_t)snap.target)(snap.first, (W)(uintptr_t)arg) == 0 ? (int)snap.result : 0;
        if (snap.size != 0 && snap.records) {
            /* -8 records the integer-class callback argument itself, including zero. */
            int64_t size = snap.size == -8 ? 8 : arg && snap.size > 0 ? snap.size : 0;
            Record *r = malloc(sizeof(Record) + (size_t)size);
            if (!r) answer = 0;
            else {
                r->tag = snap.tag; r->size = size;
                if (snap.size == -8) { W word = (W)(uintptr_t)arg; memcpy(r->data, &word, 8); }
                else if (size) memcpy(r->data, arg, (size_t)size);
                r->next = atomic_load(&snap.records->head);
                while (!atomic_compare_exchange_weak(&snap.records->head, &r->next, r)) {}
            }
        }
        ret = (W)(unsigned)answer;
    }
    callback_current_slot = prev_slot;
    records_release(snap.records);
    pthread_mutex_lock(&callbacks_lock);
    if (--c->active == 0 && c->used == 2) pthread_cond_broadcast(&callbacks_cond);
    pthread_mutex_unlock(&callbacks_lock);
    return ret;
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
    pthread_mutex_lock(&callbacks_lock);
    for (int i = 0; i < CALLBACKS; i++) {
        if (callbacks[i].used != 0 || callbacks[i].active != 0) continue;
        Callback *c = &callbacks[i];
        c->target = (W)target; c->first = (W)first; c->size = size; c->result = result; c->tag = tag;
        c->records = (Records *)(uintptr_t)records;
        c->used = 1;
        pthread_mutex_unlock(&callbacks_lock);
        return (int64_t)(uintptr_t)slots[i];
    }
    pthread_mutex_unlock(&callbacks_lock);
    return 0;
}
/* Frees the slot of the function at ADDRESS. */
int64_t gizlang_native_uncallback(int32_t *status, Gizlang_Context *ctx, int64_t address) {
    (void)status; (void)ctx;
    pthread_mutex_lock(&callbacks_lock);
    for (int i = 0; i < CALLBACKS; i++) {
        if ((int64_t)(uintptr_t)slots[i] != address) continue;
        callbacks[i].used = 2;
        if (callback_current_slot != i) {
            while (callbacks[i].active > 0) pthread_cond_wait(&callbacks_cond, &callbacks_lock);
        }
        callbacks[i].target = 0; callbacks[i].records = NULL;
        callbacks[i].used = 0;
        break;
    }
    pthread_mutex_unlock(&callbacks_lock);
    return 0;
}
/* A new, empty list of records; gizlang_native_unrecord frees it and what it holds. */
int64_t gizlang_native_records(int32_t *status, Gizlang_Context *ctx) {
    (void)ctx;
    Records *r = calloc(1, sizeof(Records));
    if (!r) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    atomic_store_explicit(&r->refs, 1, memory_order_relaxed);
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
        if (data) {
            memcpy(data + at, &list->tag, 8);
            memcpy(data + at + 8, &list->size, 8);
            if (list->size > 0) memcpy(data + at + 16, list->data, (size_t)list->size);
        }
        at += 16 + list->size;
        free(list); list = next;
    }
    if (data) *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, total};
}
int64_t gizlang_native_unrecord(int32_t *status, Gizlang_Context *ctx, int64_t records) {
    (void)status; (void)ctx;
    if (!records) return 0;
    records_release((Records *)(uintptr_t)records);
    return 0;
}
/* A C callback (Native.callback) and a records list (Native.records) given back, as releases. */
static void callback_free(W address, W unused) { int32_t status = 0; (void)unused; gizlang_native_uncallback(&status, NULL, (int64_t)address); }
static void records_free(W records, W unused) { int32_t status = 0; (void)unused; gizlang_native_unrecord(&status, NULL, (int64_t)records); }
/* A file descriptor closed, as a release. */
static void descriptor_close(W fd, W unused) {
    (void)unused;
#ifdef _WIN32
    _close((int)fd);
#else
    close((int)fd);
#endif
}
/* A mapping of LENGTH bytes at ADDRESS given back, as a release: a file's view (System.map) or a reservation
 * (Native.reserve), which Windows gives back by two different calls. */
static void memory_unmap(W address, W length) {
#ifdef _WIN32
    (void)length;
    if (!UnmapViewOfFile((void *)(uintptr_t)address)) VirtualFree((void *)(uintptr_t)address, 0, MEM_RELEASE);
#else
    munmap((void *)(uintptr_t)address, (size_t)length);
#endif
}
/* The runtime's own releases, for an Owned or a ledger entry: 0 Native.allocate's memory, 1 a queue, 2 a ledger,
 * 3 a C callback, 4 a records list, 5 a file descriptor, 6 a mapping. */
int64_t gizlang_native_release(int32_t *status, Gizlang_Context *ctx, int64_t kind) {
    (void)ctx;
    switch (kind) {
    case 0: return (int64_t)(uintptr_t)block_free;
    case 1: return (int64_t)(uintptr_t)queue_free;
    case 2: return (int64_t)(uintptr_t)ledger_close;
    case 3: return (int64_t)(uintptr_t)callback_free;
    case 4: return (int64_t)(uintptr_t)records_free;
    case 5: return (int64_t)(uintptr_t)descriptor_close;
    case 6: return (int64_t)(uintptr_t)memory_unmap;
    default: *status = gizlang_fault_because(GIZLANG_FAULT_OVERFLOW, "no such native release"); return 0;
    }
}
