// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* kernel units (gizlang/functions load, tools/cli/functions.giz functionUnit): the entry of the compiled unit of one
 * kernel source, found by its sha256. A unit is a shared object in GIZLANG_CACHE/functions/HASH-TOOLCHAIN.so
 * (HASH-TOOLCHAIN-v4.so when compiled for that x86-64 level); a cache hit is one dlopen. A miss runs
 * `$GIZLANG_CLI function HASH` with the source on its standard input, which compiles the unit
 * and prints its path. The unit's SDK and runtime calls bind to this program, which exports them, and a unit of
 * another toolchain fails to load (its guard symbol is not here), so a stale unit is compiled again once. Without
 * GIZLANG_CLI or a `giz` of this toolchain beside the program (find_sibling), or when the unit cannot compile, the entry
 * is 0. Each hash loads once per process. A release links the
 * units of the sources its warm-up recorded (tools/cli/functions.giz staticUnits): their entries, by hash, are in
 * gizlang_function_units, which is looked up first and is absent (weak, null) from any other program. */
#ifndef _GNU_SOURCE
#define _GNU_SOURCE /* SCHED_IDLE */
#endif
#include <errno.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#include "win32.h"
#define UNIT_SUFFIX "dll"
#define UNIT_ABSOLUTE(path) ((path)[0] && (path)[1] == ':')
#else
#include <dirent.h>
#include <dlfcn.h>
#include <fcntl.h>
#include <poll.h>
#include <sched.h>
#include <spawn.h>
#include <sys/wait.h>
#include <unistd.h>
#define UNIT_SUFFIX "so"
#define UNIT_ABSOLUTE(path) ((path)[0] == '/')
#endif
#include "runtime.h"
#include "process.h"
#include "replay.h"

extern char **environ;

enum { FUNCTION_HASH_BYTES = 64, FUNCTION_PATH_CAPACITY = 4096 };
static const char FUNCTION_ENTRY_SYMBOL[] = "gizlang_function";

typedef struct StaticUnit { const char *hash; void *entry; } StaticUnit;
#if defined(__APPLE__)
/* Empty, and replaced by a program's own table at its link. ld64 refuses an undefined weak reference, and dyld refuses
 * the flat lookup that -U leaves in a program without a table (the live host). */
const StaticUnit gizlang_function_units[1] __attribute__((weak)) = {{0, 0}};
const int64_t gizlang_function_unit_count __attribute__((weak)) = 0;
#else
extern const StaticUnit gizlang_function_units[] __attribute__((weak));
extern const int64_t gizlang_function_unit_count __attribute__((weak));
#endif

static int64_t static_entry(const char *hash) {
    if (!&gizlang_function_unit_count) return 0;
    for (int64_t at = 0; at < gizlang_function_unit_count; at++)
        if (memcmp(gizlang_function_units[at].hash, hash, FUNCTION_HASH_BYTES) == 0) return (int64_t)(uintptr_t)gizlang_function_units[at].entry;
    return 0;
}

/* The units this process loaded, a cache of lookups: an entry the host has no memory for is not kept, and the next
 * call looks its unit up again. The unit list and the compile queue skip in the same way, never abort. */
typedef struct Loaded { struct Loaded *next; char hash[FUNCTION_HASH_BYTES]; int64_t entry; } Loaded;
static Loaded *loaded;
/* The ready calls that found no unit loaded: each caller ran on its interpreter instead (gizlang/functions missed). */
static int64_t ready_missed;
/* The kernel runs (gizlang/functions ran): a test checks with it that a compiled kernel answered. */
static int64_t kernel_runs;
static pthread_mutex_t loaded_lock = PTHREAD_MUTEX_INITIALIZER;

static int hex_hash(const char *hash, size_t length) {
    if (length != FUNCTION_HASH_BYTES) return 0;
    for (size_t i = 0; i < length; i++) if (!((hash[i] >= '0' && hash[i] <= '9') || (hash[i] >= 'a' && hash[i] <= 'f'))) return 0;
    return 1;
}
/* The units' folder of the CLI's store (tools/cli/files.giz environment): GIZLANG_CACHE, else XDG_CACHE_HOME/gizlang
 * (LOCALAPPDATA/gizlang/cache on Windows), else ~/.cache/gizlang. */
static int units_folder(char *path) {
    const char *cache = getenv("GIZLANG_CACHE"); const char *home = getenv("HOME");
    int n;
    if (cache && *cache) n = snprintf(path, FUNCTION_PATH_CAPACITY, "%s/functions", cache);
    else {
#ifdef _WIN32
        const char *xdg = getenv("LOCALAPPDATA");
        const char *folder = "gizlang/cache";
#else
        const char *xdg = gizlang_inputs_getenv("XDG_CACHE_HOME");
        const char *folder = "gizlang";
#endif
        if (xdg && *xdg) n = snprintf(path, FUNCTION_PATH_CAPACITY, "%s/%s/functions", xdg, folder);
        else if (home && *home) n = snprintf(path, FUNCTION_PATH_CAPACITY, "%s/.cache/gizlang/functions", home);
        else return 0;
    }
    return n > 0 && n < FUNCTION_PATH_CAPACITY;
}
/* A unit that does not load says why on stderr: its callers run the interpreter, which hid a unit that never loaded
 * (kernel_misses grew for minutes while kernel_runs stayed 0). QUIET drops the error of a load
 * that may fail by design: a cached unit of another toolchain (cached_entry). */
static int64_t entry_of(const char *path, int quiet) {
    gizlang_inputs_library(path);
    void *library = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    if (!library) {
        const char *said = dlerror();
        if (!quiet) fprintf(stderr, "gizlang: unit %s: %s\n", path, said ? said : "not loaded");
        return 0;
    }
    void *entry = dlsym(library, FUNCTION_ENTRY_SYMBOL);
    if (!entry) { fprintf(stderr, "gizlang: unit %s: no %s\n", path, FUNCTION_ENTRY_SYMBOL); dlclose(library); return 0; }
    return (int64_t)(uintptr_t)entry;
}
/* The folder's units (HASH-TOOLCHAIN.so), read once per process and sorted, so a lookup is a binary search: the folder
 * keeps every unit any tree on the host built (37k files), and a readdir of it per lookup made a warm npm CLI
 * start take seconds (ava --version loads 2,474 units; 10/17). A unit made after the read is a miss here, and its
 * compile (compile_unit) finds it in the store and gives its path. Called under loaded_lock. */
static char **unit_names;
static size_t unit_count;
static int units_read;
static int by_name(const void *a, const void *b) { return strcmp(*(char *const *)a, *(char *const *)b); }
static void read_units(const char *folder) {
    units_read = 1;
    DIR *listing = opendir(folder);
    if (!listing) return;
    size_t capacity = 0;
    const size_t suffix = strlen("." UNIT_SUFFIX);
    for (struct dirent *item = readdir(listing); item; item = readdir(listing)) {
        const char *name = item->d_name;
        /* Only units: the folder also keeps each warmed module's object (HASH-TOOLCHAIN.o) for release links, which no
         * dlopen loads (a fast build died on internal/errors' .o, 10/16). */
        size_t length = strlen(name);
        if (length <= FUNCTION_HASH_BYTES + suffix || name[FUNCTION_HASH_BYTES] != '-' || strcmp(name + length - suffix, "." UNIT_SUFFIX) != 0) continue;
        if (unit_count == capacity) {
            capacity = capacity ? capacity * 2 : 4096;
            char **grown = realloc(unit_names, capacity * sizeof *grown);
            if (!grown) break;
            unit_names = grown;
        }
        char *copy = strdup(name);
        if (!copy) break;
        unit_names[unit_count++] = copy;
    }
    closedir(listing);
    qsort(unit_names, unit_count, sizeof *unit_names, by_name);
}
/* The entry of this program's unit of HASH among the folder's HASH-TOOLCHAIN units (each toolchain writes its own, so
 * two trees on a host do not compile each other's over again): the first that loads. A unit of another toolchain fails
 * on its guard symbol and is no error of this program's: without GIZLANG_CLI it reads as none there, as a release
 * without the source in its warm-up should (it loaded a stale unit of the host's cache and died, 10/16). */
/* The x86-64 level a unit was compiled for, from its name's suffix (HASH-TOOLCHAIN-v4.so, tools/cli/functions.giz
 * unitPath): 4, 3, or 2 for the baseline. */
static int32_t unit_level(const char *name) {
    const char *dot = strrchr(name, '.');
    if (!dot || dot - name < 3 || dot[-3] != '-' || dot[-2] != 'v') return 2;
    return dot[-1] == '4' ? 4 : dot[-1] == '3' ? 3 : 2;
}
static int64_t cached_entry(const char *hash) {
    char folder[FUNCTION_PATH_CAPACITY], path[FUNCTION_PATH_CAPACITY];
    if (!units_folder(folder)) return 0;
    if (!units_read) read_units(folder);
    size_t low = 0, high = unit_count;
    while (low < high) { size_t mid = low + (high - low) / 2; if (strncmp(unit_names[mid], hash, FUNCTION_HASH_BYTES) < 0) low = mid + 1; else high = mid; }
    int64_t entry = 0;
    for (size_t at = low; at < unit_count && !entry && strncmp(unit_names[at], hash, FUNCTION_HASH_BYTES) == 0; at++) {
        if (unit_level(unit_names[at]) > gizlang_cpu_level()) continue;
        int n = snprintf(path, sizeof path, "%s/%s", folder, unit_names[at]);
        if (n <= 0 || n >= (int)sizeof path) continue;
        entry = entry_of(path, 1);
    }
    return entry;
}
/* The wall time of the compiles that ended (ns), and the start of the compile that runs now (0: none), for
 * gizlang_function_compile_ns. A seqlock prevents double-counting when compiled_ns updates before compiling_since_ns clears. */
static int64_t compiled_ns, compiling_since_ns;
static _Atomic uint64_t compile_time_seq;
/* Set by a test runner: its background compiles run at normal priority, since its tests wait on them. */
int gizlang_function_compile_foreground;
/* The wall time spent compiling units in this process so far, the running compile's included. Async-signal-safe. */
int64_t gizlang_function_compile_ns(void) {
    for (int tries = 0; tries < 8; tries++) {
        const uint64_t s1 = atomic_load_explicit(&compile_time_seq, memory_order_acquire);
        if (s1 & 1) continue;
        const int64_t done = __atomic_load_n(&compiled_ns, __ATOMIC_RELAXED);
        const int64_t since = __atomic_load_n(&compiling_since_ns, __ATOMIC_RELAXED);
        const uint64_t s2 = atomic_load_explicit(&compile_time_seq, memory_order_acquire);
        if (s1 == s2) return since ? done + gizlang_clock_ns() - since : done;
    }
    return __atomic_load_n(&compiled_ns, __ATOMIC_RELAXED);
}
static int compile_unit_timed(char *path, const char *hash, const char *source, size_t length, int idle);
/* `$GIZLANG_CLI function HASH` with SOURCE on its standard input: the unit's path on its first output line, else "".
 * IDLE (a compile in the background, gizlang_function_ready) runs it, and the compilers it starts, at the idle
 * priority: they use only CPU time the program leaves, so a database's queries do not wait for their own kernels. A
 * test runner compiles at normal priority (gizlang_function_compile_foreground). One compile runs at a time per caller
 * thread; the time counts once even when two overlap, which is rare (a load beside the background queue). */
static int compile_unit(char *path, const char *hash, const char *source, size_t length, int idle) {
    const int64_t began = gizlang_clock_ns();
    int64_t none = 0;
    const int first = __atomic_compare_exchange_n(&compiling_since_ns, &none, began, 0, __ATOMIC_SEQ_CST, __ATOMIC_SEQ_CST);
    const int made = compile_unit_timed(path, hash, source, length, idle && !gizlang_function_compile_foreground);
    if (first) {
        atomic_fetch_add_explicit(&compile_time_seq, 1, memory_order_release);
        __atomic_fetch_add(&compiled_ns, gizlang_clock_ns() - began, __ATOMIC_RELAXED);
        __atomic_store_n(&compiling_since_ns, 0, __ATOMIC_RELAXED);
        atomic_fetch_add_explicit(&compile_time_seq, 1, memory_order_release);
    }
    return made;
}
/* `CLI function WORD` with SOURCE on its standard input: true when it exited with 0, its first output line in OUT. QUIET
 * drops its errors: a probe of a program that may not be the CLI (GizOS's /bin/giz is its package manager) printed them. */
static int run_cli(const char *cli, const char *word, const char *source, size_t length, int idle, int quiet, char *out, size_t capacity) {
    int input[2], output[2];
    if (gizlang_process_lifeline(input) != 0) return 0;
    if (gizlang_process_lifeline(output) != 0) { close(input[0]); close(input[1]); return 0; }
    posix_spawn_file_actions_t actions; posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_adddup2(&actions, input[0], 0); posix_spawn_file_actions_adddup2(&actions, output[1], 1);
    posix_spawn_file_actions_addclose(&actions, input[1]); posix_spawn_file_actions_addclose(&actions, output[0]);
    if (quiet) posix_spawn_file_actions_addopen(&actions, 2, "/dev/null", O_WRONLY, 0);
    char *argv[] = { (char *)cli, "function", (char *)word, NULL };
    pid_t child;
    gizlang_inputs_spawn(cli, NULL, NULL);
    posix_spawnattr_t *chosen = NULL;
#if defined(__linux__) && defined(SCHED_IDLE)
    posix_spawnattr_t attributes; posix_spawnattr_init(&attributes);
    if (idle) {
        struct sched_param param; memset(&param, 0, sizeof param);
        posix_spawnattr_setschedpolicy(&attributes, SCHED_IDLE); posix_spawnattr_setschedparam(&attributes, &param);
        posix_spawnattr_setflags(&attributes, POSIX_SPAWN_SETSCHEDULER); chosen = &attributes;
    }
#else
    (void)idle;
#endif
    const int spawned = posix_spawnp(&child, cli, &actions, chosen, argv, environ) == 0;
#if defined(__linux__) && defined(SCHED_IDLE)
    posix_spawnattr_destroy(&attributes);
#endif
    posix_spawn_file_actions_destroy(&actions);
    close(input[0]); close(output[1]);
    size_t got = 0;
    if (spawned) {
#ifdef _WIN32
        /* CRT pipes on Windows are blocking and cannot be passed to WSAPoll (win32.c poll); the child reads stdin to EOF before writing its output line. */
        size_t written = 0;
        while (written < length) {
            ssize_t n = write(input[1], source + written, length - written);
            if (n > 0) { written += (size_t)n; }
            else if (n < 0 && errno == EINTR) {}
            else break;
        }
        close(input[1]);
        for (;;) {
            char discard[256];
            void *buf = got + 1 < capacity ? (void *)(out + got) : (void *)discard;
            size_t want = got + 1 < capacity ? capacity - 1 - got : sizeof discard;
            ssize_t n = read(output[0], buf, want);
            if (n > 0) { if (got + 1 < capacity) got += (size_t)n; }
            else if (n < 0 && errno == EINTR) {}
            else break;
        }
        close(output[0]);
#else
        int in_fl = fcntl(input[1], F_GETFL, 0);
        if (in_fl >= 0) fcntl(input[1], F_SETFL, in_fl | O_NONBLOCK);
        int out_fl = fcntl(output[0], F_GETFL, 0);
        if (out_fl >= 0) fcntl(output[0], F_SETFL, out_fl | O_NONBLOCK);
        size_t written = 0;
        int in_open = length > 0;
        if (!in_open) close(input[1]);
        int out_open = 1;
        while (in_open || out_open) {
            struct pollfd pfds[2]; nfds_t nfds = 0;
            int in_idx = -1, out_idx = -1;
            if (in_open) { in_idx = (int)nfds; pfds[nfds++] = (struct pollfd){ .fd = input[1], .events = POLLOUT }; }
            if (out_open) { out_idx = (int)nfds; pfds[nfds++] = (struct pollfd){ .fd = output[0], .events = POLLIN }; }
            if (poll(pfds, nfds, -1) < 0) {
                if (errno == EINTR) continue;
                break;
            }
            if (in_idx >= 0 && (pfds[in_idx].revents & (POLLOUT | POLLERR | POLLHUP))) {
                ssize_t n = write(input[1], source + written, length - written);
                if (n > 0) {
                    written += (size_t)n;
                    if (written >= length) { close(input[1]); in_open = 0; }
                } else if (n < 0 && (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK)) {
                } else {
                    close(input[1]); in_open = 0;
                }
            }
            if (out_idx >= 0 && (pfds[out_idx].revents & (POLLIN | POLLERR | POLLHUP))) {
                char discard[256];
                void *buf = got + 1 < capacity ? (void *)(out + got) : (void *)discard;
                size_t want = got + 1 < capacity ? capacity - 1 - got : sizeof discard;
                ssize_t n = read(output[0], buf, want);
                if (n > 0) {
                    if (got + 1 < capacity) got += (size_t)n;
                } else if (n < 0 && (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK)) {
                } else {
                    close(output[0]); out_open = 0;
                }
            }
        }
        if (in_open) close(input[1]);
        if (out_open) close(output[0]);
#endif
    } else {
        close(input[1]); close(output[0]);
    }
    out[got] = 0;
    char *end = strchr(out, '\n'); if (end) { *end = 0; if (end > out && end[-1] == '\r') end[-1] = 0; }
    int status = 0;
    if (!spawned) return 0;
    while (waitpid(child, &status, 0) < 0) if (errno != EINTR) return 0;
    return WIFEXITED(status) && WEXITSTATUS(status) == 0;
}
/* Whether the `giz` at PATH compiles units of this program's toolchain: `giz function --toolchain` names theirs, and
 * this program defines gizlang_toolchain_KEY (tools/cli/build.giz kernelLoading). One line says when it does not. In a
 * source checkout GIZLANG_CLI is the launcher, which follows the sources: after they changed under a running program
 * it compiled each new kernel for the new toolchain, and each unit failed to load with a line of its own. */
static int same_toolchain(const char *path) {
    char key[128], symbol[160];
    if (!run_cli(path, "--toolchain", "", 0, 0, 1, key, sizeof key) || !key[0]) return 0;
    snprintf(symbol, sizeof symbol, "gizlang_toolchain_%s", key);
    if (dlsym(RTLD_DEFAULT, symbol)) return 1;
    fprintf(stderr, "gizlang: %s compiles units of toolchain %s, not this program's (its sources changed after this "
        "program was built: start it again): new kernels run interpreted\n", path, key);
    return 0;
}
/* The `giz` beside this program, when the units it compiles are this program's: `giz function --toolchain` names their
 * toolchain, and this program defines gizlang_toolchain_KEY (tools/cli/build.giz kernelLoading). A release's bin/gizdb
 * run without the launcher (which sets GIZLANG_CLI) ran every new kernel shape on its interpreter. The path of this
 * program is gizlang_executable_path's (process.c); on Windows its sibling is giz.exe. */
static char sibling[FUNCTION_PATH_CAPACITY];
static pthread_once_t sibling_once = PTHREAD_ONCE_INIT;
static void find_sibling(void) {
    /* GIZLANG_CLI names the compiler; else the `giz` beside this program. Either must be of this program's toolchain. */
    const char *named = getenv("GIZLANG_CLI");
    if (named && *named) {
        if (strlen(named) < sizeof sibling && same_toolchain(named)) memcpy(sibling, named, strlen(named) + 1);
        return;
    }
    char path[FUNCTION_PATH_CAPACITY];
    if (!gizlang_executable_path(path, sizeof path - 8)) return;
#ifdef _WIN32
    char *slash = strrchr(path, '\\');
    if (!slash) return;
    memcpy(slash + 1, "giz.exe", 8);
    if (access(path, 0) != 0) return;
#else
    char *slash = strrchr(path, '/');
    if (!slash) return;
    memcpy(slash + 1, "giz", 4);
    if (access(path, X_OK) != 0) return;
#endif
    if (same_toolchain(path)) memcpy(sibling, path, sizeof path);
}
/* The compiler of units (find_sibling), of this program's toolchain; NULL when there is none. */
static const char *unit_cli(void) {
    pthread_once(&sibling_once, find_sibling);
    return sibling[0] ? sibling : NULL;
}
static int compile_unit_timed(char *path, const char *hash, const char *source, size_t length, int idle) {
    const char *cli = unit_cli();
    if (!cli) return 0;
    char word[FUNCTION_HASH_BYTES + 1]; memcpy(word, hash, FUNCTION_HASH_BYTES); word[FUNCTION_HASH_BYTES] = 0;
    if (!run_cli(cli, word, source, length, idle, 0, path, FUNCTION_PATH_CAPACITY)) return 0;
    if (!UNIT_ABSOLUTE(path)) { fprintf(stderr, "gizlang: unit %s: %s function gave no path\n", word, cli); return 0; }
    return 1;
}
/* Collect mode (`giz build --warmup`, tools/cli/build.giz collectFunctions): a kernel source the program does
 * not link is written to GIZLANG_COLLECT/HASH.EXT, and a release built after links its unit (staticUnits). */
static void collect_source(const char *hash, const char *source, size_t length, const char *ext) {
    const char *folder = getenv("GIZLANG_COLLECT");
    if (!folder || !*folder) return;
    char path[FUNCTION_PATH_CAPACITY];
    int n = snprintf(path, sizeof path, "%s/%.*s.%s", folder, FUNCTION_HASH_BYTES, hash, ext);
    if (n <= 0 || n >= (int)sizeof path) return;
    FILE *out = fopen(path, "wb");
    if (!out) return;
    fwrite(source, 1, length, out);
    fclose(out);
}
static void functions_fork_ensure(void);
static int64_t remember(const char *hash, int64_t entry);
int64_t gizlang_function_load(int32_t *status, Gizlang_Context *ctx, int64_t hash, int64_t hash_length, int64_t source, int64_t source_length) {
    (void)status; (void)ctx;
    const char *word = (const char *)(uintptr_t)hash;
    if (!gizlang_span_ok(hash, hash_length) || !hex_hash(word, (size_t)hash_length) || !gizlang_span_ok(source, source_length)) return 0;
    functions_fork_ensure();
    pthread_mutex_lock(&loaded_lock);
    for (Loaded *found = loaded; found; found = found->next) {
        if (memcmp(found->hash, word, FUNCTION_HASH_BYTES) == 0) { int64_t entry = found->entry; pthread_mutex_unlock(&loaded_lock); return entry; }
    }
    pthread_mutex_unlock(&loaded_lock);
    int64_t entry = static_entry(word);
    if (entry) return entry;
    char path[FUNCTION_PATH_CAPACITY];
    entry = cached_entry(word);
    /* Run subprocess compilation and dlopen outside loaded_lock so gizlang_function_ready hits on other threads never stall. */
    if (!entry && compile_unit(path, word, (const char *)(uintptr_t)source, (size_t)source_length, 0)) entry = entry_of(path, 0);
    if (entry) {
        pthread_mutex_lock(&loaded_lock);
        for (Loaded *found = loaded; found; found = found->next) {
            if (memcmp(found->hash, word, FUNCTION_HASH_BYTES) == 0) { entry = found->entry; pthread_mutex_unlock(&loaded_lock); return entry; }
        }
        remember(word, entry);
        pthread_mutex_unlock(&loaded_lock);
    }
    return entry;
}

/* gizlang/functions ready: the entry of a unit this process loaded, links or finds in the cache, else 0 at once. On the
 * first miss of a hash its unit joins a queue that one thread compiles in order, at the idle priority, and loads
 * (compile_unit, entry_of), so a later call finds it; a database statement runs without the unit meanwhile
 * (db/sql/exec/compiled.giz). A compile per miss, all at once at normal priority, took the cores of the queries that followed
 * (ClickBench at 1M rows: 12 units, the small queries after them 2 to 20 times slower). A hash whose compile failed is
 * not tried again in this process. */
typedef struct Pending { struct Pending *next; char hash[FUNCTION_HASH_BYTES]; } Pending;
static Pending *pending;
typedef struct Job { struct Job *next; char hash[FUNCTION_HASH_BYTES]; char *source; size_t length; } Job;
/* The units to compile, first in first out, and whether the thread that compiles them runs (both under loaded_lock). */
static Job *queued, *queued_last;
static int compiling;

static void forget_pending(const char *hash) {
    Pending **at = &pending;
    while (*at) {
        if (memcmp((*at)->hash, hash, FUNCTION_HASH_BYTES) == 0) {
            Pending *victim = *at; *at = victim->next; free(victim); return;
        }
        at = &(*at)->next;
    }
}
static int64_t remember(const char *hash, int64_t entry) {
    Loaded *made = malloc(sizeof *made);
    if (made) { memcpy(made->hash, hash, FUNCTION_HASH_BYTES); made->entry = entry; made->next = loaded; loaded = made; }
    forget_pending(hash);
    return entry;
}
static void *compile_jobs(void *argument) {
    (void)argument; gizlang_signal_stack();
    for (;;) {
        pthread_mutex_lock(&loaded_lock);
        Job *job = queued;
        if (!job) { compiling = 0; pthread_mutex_unlock(&loaded_lock); return NULL; }
        queued = job->next; if (!queued) queued_last = NULL;
        pthread_mutex_unlock(&loaded_lock);
        char path[FUNCTION_PATH_CAPACITY];
        const int64_t entry = compile_unit(path, job->hash, job->source, job->length, 1) ? entry_of(path, 0) : 0;
        if (entry) { pthread_mutex_lock(&loaded_lock); remember(job->hash, entry); pthread_mutex_unlock(&loaded_lock); }
        free(job->source); free(job);
    }
}
int64_t gizlang_function_ready(int32_t *status, Gizlang_Context *ctx, int64_t hash, int64_t hash_length, int64_t source, int64_t source_length) {
    (void)status; (void)ctx;
    const char *word = (const char *)(uintptr_t)hash;
    if (!gizlang_span_ok(hash, hash_length) || !hex_hash(word, (size_t)hash_length) || !gizlang_span_ok(source, source_length)) return 0;
    functions_fork_ensure();
    pthread_mutex_lock(&loaded_lock);
    for (Loaded *found = loaded; found; found = found->next) {
        if (memcmp(found->hash, word, FUNCTION_HASH_BYTES) == 0) { int64_t entry = found->entry; pthread_mutex_unlock(&loaded_lock); return entry; }
    }
    for (Pending *found = pending; found; found = found->next) {
        if (memcmp(found->hash, word, FUNCTION_HASH_BYTES) == 0) { ready_missed++; pthread_mutex_unlock(&loaded_lock); return 0; }
    }
    collect_source(word, (const char *)(uintptr_t)source, (size_t)source_length, "giz");
    int64_t entry = static_entry(word);
    if (!entry) entry = cached_entry(word);
    if (entry) { remember(word, entry); pthread_mutex_unlock(&loaded_lock); return entry; }
    ready_missed++;
    Pending *mark = malloc(sizeof *mark);
    Job *job = malloc(sizeof *job);
    char *copy = malloc(source_length > 0 ? (size_t)source_length : 1);
    if (!mark || !job || !copy) { free(mark); free(job); free(copy); pthread_mutex_unlock(&loaded_lock); return 0; }
    memcpy(mark->hash, word, FUNCTION_HASH_BYTES); mark->next = pending; pending = mark;
    memcpy(job->hash, word, FUNCTION_HASH_BYTES);
    if (source_length > 0) memcpy(copy, (const char *)(uintptr_t)source, (size_t)source_length);
    job->source = copy; job->length = (size_t)source_length; job->next = NULL;
    Job *previous_last = queued_last;
    if (queued_last) queued_last->next = job; else queued = job;
    queued_last = job;
    if (!compiling) {
        pthread_attr_t attributes; pthread_t thread;
        pthread_attr_init(&attributes); pthread_attr_setdetachstate(&attributes, PTHREAD_CREATE_DETACHED);
        compiling = pthread_create(&thread, &attributes, compile_jobs, NULL) == 0;
        pthread_attr_destroy(&attributes);
        if (!compiling) {
            if (previous_last) { previous_last->next = NULL; queued_last = previous_last; }
            else { queued = queued_last = NULL; }
            pending = mark->next; free(mark);
            free(copy); free(job);
        }
    }
    pthread_mutex_unlock(&loaded_lock);
    return 0;
}
/* gizlang/functions missed (WHICH 0), linked (1) and ran (2): the ready calls that found no unit loaded, the units the
 * program links, and the kernel runs. */
int64_t gizlang_function_counts(int32_t *status, Gizlang_Context *ctx, int64_t which) {
    (void)status; (void)ctx;
    if (which == 0) { pthread_mutex_lock(&loaded_lock); const int64_t missed = ready_missed; pthread_mutex_unlock(&loaded_lock); return missed; }
    if (which == 2) { return __atomic_load_n(&kernel_runs, __ATOMIC_RELAXED); }
    return &gizlang_function_unit_count ? gizlang_function_unit_count : 0;
}
static pthread_once_t functions_fork_once = PTHREAD_ONCE_INIT;
#ifndef _WIN32
static void functions_atfork_prepare(void) { pthread_mutex_lock(&loaded_lock); }
static void functions_atfork_parent(void) { pthread_mutex_unlock(&loaded_lock); }
static void functions_atfork_child(void) {
    pthread_mutex_init(&loaded_lock, NULL);
    /* Parent's compile_jobs thread does not exist in the child: reset compiling and queued jobs so child never stalls. */
    compiling = 0; queued = queued_last = NULL; pending = NULL;
}
static void functions_fork_setup(void) {
    pthread_atfork(functions_atfork_prepare, functions_atfork_parent, functions_atfork_child);
}
#else
static void functions_fork_setup(void) {}
#endif
static void functions_fork_ensure(void) { pthread_once(&functions_fork_once, functions_fork_setup); }
/* gizlang/functions run: calls ENTRY, a kernel unit's `gizlang_function(io: mut Columns): void`, whose convention
 * (status, context, the address of io) is this declaration's own after ENTRY, so the call forwards them unchanged. */
void gizlang_function_kernel(int32_t *status, Gizlang_Context *ctx, int64_t entry, void *io) {
    __atomic_fetch_add(&kernel_runs, 1, __ATOMIC_RELAXED);
    ((void (*)(int32_t *, Gizlang_Context *, void *))(uintptr_t)entry)(status, ctx, io);
}
