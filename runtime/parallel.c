// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Task.parallel's threads (compiler/llvm.giz emitParallel): run(ctx, shared,
 * index, cell) for every index below count, handed out one at a time from a
 * shared counter to the caller's thread and a pool of threads that live as
 * long as the process (as rayon's): one per CPU the process may use (its
 * affinity, as Rust's available_parallelism), less the caller. Pool threads
 * keep their allocator caches (runtime/memory.giz), so a section's memory is
 * reused by the next. Each thread gets its own context: no ambient authority,
 * no services, and slices of the caller's memory budget taken as it needs them
 * (gizlang_memory_more, runtime/memory.giz), so one busy thread may use what the others do not
 * (it was a fixed 1/threads share: 256 MB of 4 GiB on 16 CPUs). What the body reads is
 * marked shared by the caller (compiler/ownership.giz emitMarkOp): threads change
 * its reference counts atomically. The
 * first fault stops the handing out and is the result. A section too small
 * to pay for waking the pool (by its body's last measure, SERIAL_NS) runs on
 * its caller. Up to POSTED sections share the pool at once: a pool thread
 * that is free joins the posted section with the fewest threads, and every
 * pool thread leaves its section after its current index when another is
 * posted and chooses again, so sections that run at the same time share the
 * pool evenly instead of the first keeping it and the others running alone
 * (a 400-index section beside a long one took 27 ms, waiting for the long one
 * to finish; 6.4 ms now on 32 CPUs). A section started from inside a body,
 * on a pool thread too, is posted as any other: the free threads leave their
 * sections for it (they have the most room), so a parallel sort inside a
 * parallel group uses every CPU (rayon's join). Its caller runs its indexes
 * and then waits only for the threads still on one of them, each deeper in the
 * nesting than it, so no wait closes a cycle. Past POSTED it runs on its
 * caller alone. */
#include "runtime.h"
#include "profile.h"
#include "replay.h"
#include "process.h"
#include <pthread.h>
#include <stdatomic.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
/* runtime/task.c: releases a gizlang_live_pin. */
void gizlang_live_unpin(void *publication);

/* What one index of a section costs, by its body (run), measured on the
 * caller's thread, whose indexes never include waiting for the pool. A section
 * whose indexes cost less than SERIAL_NS together runs on its caller alone:
 * waking and joining the pool costs about that much (10-30 us on 16 Zen 5
 * cores). A body not measured yet, or a larger section, is shared at once. */
#define SERIAL_NS 20000
#define COSTS 64
/* How long a pool thread watches for the next section before it sleeps. A
 * section posted within it starts without a wake-up: a training step posts one
 * every few tens of microseconds, and waking 15 sleeping threads (each taking
 * the lock in turn, on cores that had slowed down) cost more than a 0.3 ms
 * matmul's work on 16 cores. libgomp spins likewise before it sleeps. The next
 * gap is unknown, so the last one stands for it: a thread spins only when the
 * section it just finished started within SPIN_NS of the previous one's end
 * (section_gap, set as each section is posted). Without that, a server that
 * runs one section per request and is otherwise idle spends 15 x 100 us of CPU
 * after each, for nothing. */
#define SPIN_NS 100000
static _Atomic int64_t section_end;           /* when the last section finished (monotonic ns) */
static _Atomic int64_t section_gap = SPIN_NS; /* from that end to the next section's start */
#if defined(__x86_64__)
#define RELAX() __builtin_ia32_pause()
#elif defined(__aarch64__)
#define RELAX() __asm__ __volatile__("yield")
#else
#define RELAX() ((void)0)
#endif
static _Atomic uintptr_t cost_body[COSTS];
static _Atomic int64_t cost_ns[COSTS];

typedef int32_t (*Gizlang_ParallelRun)(Gizlang_Context *, void *, int64_t, void *);
typedef struct {
    Gizlang_ParallelRun run;
    void *shared;
    char *cells;
    int64_t count, size;
    /* The caller's budget, which every thread takes from as it allocates
     * (gizlang_memory_more): one group's worker may use what the others do not. */
    _Atomic int64_t budget;
    /* What the threads take from: the budget, or for a parallel inside a
     * body the outer one's, so nesting does not split a slice again. */
    _Atomic int64_t *pool;
    atomic_int_fast64_t next;
    atomic_int status;
    /* Under `lock`: pool threads it may take (0 once its caller is done),
     * and pool threads in it now. */
    int64_t wanted, active;
    /* When the caller suspends on the event loop (signal != NULL), pool threads run every index and the last one
     * removes posted[place], stores done, and fires signal to wake the caller task. */
    int place;
    Gizlang_IOOp *signal;
    int64_t ran_total, spent_total;
    _Atomic int done;
    void *live_generation;
    /* The caller's task and span (runtime/profile.h): a pool thread's samples in the section are theirs. */
    uint64_t profile_task, profile_span;
    /* The frames of the first index that faulted, as its thread's context held them: the caller's report goes on from
     * them. Without them a fault in a body named only `parallel` and its callers, not where it failed. */
    Gizlang_Context fault;
} Work;

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t wake = PTHREAD_COND_INITIALIZER, finished = PTHREAD_COND_INITIALIZER, reclaim_done_cond = PTHREAD_COND_INITIALIZER;
static pthread_once_t parallel_once = PTHREAD_ONCE_INIT;
enum { POSTED = 64 };
static Work *posted[POSTED];    /* the sections pool threads may join (under `lock`) */
static uint64_t generation;     /* sections posted so far (written under `lock`, watched without it) */
static int64_t pool;            /* pool threads started */
/* Under `lock`: pool threads that wait for a section, the reclaims asked of them and the answers given (reclaim_waiting). */
static int64_t parked;
static uint64_t reclaims, reclaimed;
/* Under `lock`: Task.thread work (task.c start_thread) handed to waiting pool threads, so one set of OS threads runs
 * both; a thread whose work returned comes back to the pool, and one whose work faulted exits (gizlang_pool_run). */
typedef struct Job { int (*run)(void *); void *argument; struct Job *next; } Job;
static Job *jobs;
static int64_t jobs_queued;
enum { RECLAIM_WAIT_NS = 100000000 };
#ifndef _WIN32
/* A forked child (live.giz, compiler.giz) inherits no pool threads: reset pool state so the child never deadlocks
 * waiting on vanished parent threads or a mutex held across fork(). */
static void parallel_atfork_prepare(void) { pthread_mutex_lock(&lock); }
static void parallel_atfork_parent(void) { pthread_mutex_unlock(&lock); }
static void parallel_atfork_child(void) {
    pthread_mutex_init(&lock, NULL);
    pthread_cond_init(&wake, NULL);
    pthread_cond_init(&finished, NULL);
    pthread_cond_init(&reclaim_done_cond, NULL);
    memset(posted, 0, sizeof posted);
    pool = 0; parked = 0; jobs = NULL; jobs_queued = 0;
    reclaims = 0; reclaimed = 0;
    __atomic_store_n(&generation, 0, __ATOMIC_RELAXED);
}
static void parallel_setup(void) {
    pthread_atfork(parallel_atfork_prepare, parallel_atfork_parent, parallel_atfork_child);
}
#else
static void parallel_setup(void) {}
#endif
/* Under `lock`: wake up to NEED parked threads without causing a thundering herd across the entire idle pool. */
static void wake_parked(int64_t need) {
    if (parked <= 0 || need <= 0) return;
    if (need >= parked) { pthread_cond_broadcast(&wake); return; }
    for (int64_t i = 0; i < need; i++) pthread_cond_signal(&wake);
}
/* Over the memory limit (memory.giz reclaim): each waiting pool thread gives back what it keeps, and this waits for them, at
 * most RECLAIM_WAIT_NS, so the next measure sees it. A thread that runs a section frees into its pages as it goes. */
static void reclaim_waiting(void) {
    pthread_mutex_lock(&lock);
    if (parked > 0) {
        uint64_t want = reclaimed + (uint64_t)parked;
        reclaims++;
        pthread_cond_broadcast(&wake);
        struct timespec until; clock_gettime(CLOCK_REALTIME, &until);
        until.tv_nsec += RECLAIM_WAIT_NS; if (until.tv_nsec >= 1000000000) { until.tv_sec++; until.tv_nsec -= 1000000000; }
        while (reclaimed < want) {
            int r = pthread_cond_timedwait(&reclaim_done_cond, &lock, &until);
            if (r != 0 && r != EINTR) break;
        }
    }
    pthread_mutex_unlock(&lock);
}
/* The fault report of FROM (its frames, lines and innermost arguments) into TO. */
static void traced(Gizlang_Context *to, const Gizlang_Context *from) {
    to->traced = from->traced; memcpy(to->trace, from->trace, sizeof to->trace); memcpy(to->lines, from->lines, sizeof to->lines);
    to->arguments = from->arguments; memcpy(to->argument_bits, from->argument_bits, sizeof to->argument_bits);
    memcpy(to->argument_text, from->argument_text, sizeof to->argument_text);
}

/* Run indexes until none is left or one faulted, on a stack whose limit is
 * FLOOR: the caller's own (a spawned task runs on a stack of its own, below
 * its thread's), or a pool thread's; the slice left goes back. */
/* ... or until UNTIL (monotonic ns; 0: none) has passed after an index, or, for
 * a pool thread, until a section is posted after JOINED (the generation it
 * joined at; NULL: the caller), counting the indexes it ran in RAN. */
static void work_on(Work *work, int64_t floor, int64_t until, const uint64_t *joined, int64_t *ran) {
    Gizlang_Context context = gizlang_context();
    context.stack_floor = floor;
    context.reserved1 = (int64_t)(uintptr_t)work->pool;
    context.memory_remaining = 0;
    void *previous_generation=gizlang_live_generation;
    __atomic_store_n(&gizlang_live_generation,work->live_generation,__ATOMIC_RELEASE);
    const uint64_t task=gizlang_profile_task,span=gizlang_profile_span;
    gizlang_profile_task=work->profile_task;gizlang_profile_span=work->profile_span;
    for (;;) {
        if (atomic_load_explicit(&work->status, memory_order_relaxed)) break;
        if (joined && __atomic_load_n(&generation, __ATOMIC_ACQUIRE) != *joined) break;
        int64_t index = atomic_fetch_add_explicit(&work->next, 1, memory_order_relaxed);
        if (index >= work->count) break;
        int32_t status = work->run(&context, work->shared, index, work->cells + index * work->size);
        if (status) { int expected = 0; if (atomic_compare_exchange_strong(&work->status, &expected, status)) traced(&work->fault, &context); break; }
        (*ran)++;
        if (until && gizlang_clock_ns() >= until) break;
    }
    /* The slice it did not use, what it freed and what it shared go back. */
    gizlang_memory_settle((int64_t *)&context);
    atomic_fetch_add_explicit(work->pool, context.memory_remaining, memory_order_relaxed);
    gizlang_profile_task=task;gizlang_profile_span=span;
    __atomic_store_n(&gizlang_live_generation,previous_generation,__ATOMIC_RELEASE);
}
/* A thread starts from the sections posted before its own creation, so it
 * joins the section being posted as it is created (it used to read the count
 * after that post and wait for the next: a process's first section ran on its
 * caller alone). */
/* Under `lock`: the posted section that wants a thread and has the fewest, or NULL. */
static Work *joinable(void) {
    Work *best = NULL;
    for (int i = 0; i < POSTED; i++) {
        Work *work = posted[i];
        /* Never re-join a faulted section: re-joining before the last active thread exits keeps work->active > 0 and
         * livelocks a parked caller's completion signal. */
        if (work && work->active < work->wanted
            && atomic_load_explicit(&work->next, memory_order_relaxed) < work->count
            && atomic_load_explicit(&work->status, memory_order_relaxed) == 0
            && (!best || work->active < best->active)) best = work;
    }
    return best;
}
/* Under `lock`: pool threads still needed by active posted sections, capped at gizlang_cpus(). */
static int64_t posted_demand(void) {
    int64_t demand = 0;
    for (int i = 0; i < POSTED; i++) {
        Work *work = posted[i];
        if (work && work->wanted > 0
            && atomic_load_explicit(&work->next, memory_order_relaxed) < work->count
            && atomic_load_explicit(&work->status, memory_order_relaxed) == 0)
            demand += work->wanted;
    }
    const int64_t cap = gizlang_cpus();
    return demand > cap ? cap : demand;
}
/* Under `lock`, which it holds again on return: JOB on this thread, outside the pool's count meanwhile; 0 when its
 * work faulted and the thread must exit. */
static int run_job(Job *job) {
    pool--;
    pthread_mutex_unlock(&lock);
    int ended = job->run(job->argument); free(job);
    if (ended) return 0;
    gizlang_memory_idle(1);
    pthread_mutex_lock(&lock); pool++;
    return 1;
}
static void pool_loop(uint64_t seen) {
    int did_work = 0;
    for (;;) {
        /* Never let a long-lived Task.thread job take the last pool thread while posted parallel work awaits one:
         * a parked listening caller waiting on work->signal would deadlock forever if that Task.thread waits on it. */
        if (jobs && (pool > 1 || posted_demand() == 0)) {
            Job *job = jobs; jobs = job->next; jobs_queued--;
            if (!run_job(job)) return;
            did_work = 0;
            seen = __atomic_load_n(&generation, __ATOMIC_RELAXED); continue;
        }
        Work *work = joinable();
        if (!work) {
            if (did_work && __atomic_load_n(&generation, __ATOMIC_ACQUIRE) == seen) {
                pthread_mutex_unlock(&lock);
                int64_t until = atomic_load_explicit(&section_gap, memory_order_relaxed) < SPIN_NS ? gizlang_clock_ns() + SPIN_NS : 0;
                for (int turn = 1; until && __atomic_load_n(&generation, __ATOMIC_ACQUIRE) == seen; turn++) {
                    RELAX();
                    if ((turn & 255) == 0 && gizlang_clock_ns() >= until) break;
                }
                gizlang_memory_idle(0);
                pthread_mutex_lock(&lock);
            }
            did_work = 0;
            while (__atomic_load_n(&generation, __ATOMIC_RELAXED) == seen && !jobs) {
                uint64_t asked = reclaims;
                parked++;
                while (__atomic_load_n(&generation, __ATOMIC_RELAXED) == seen && reclaims == asked && !jobs) pthread_cond_wait(&wake, &lock);
                parked--;
                if (reclaims == asked) break;
                pthread_mutex_unlock(&lock); gizlang_memory_idle(1); pthread_mutex_lock(&lock);
                reclaimed++; pthread_cond_broadcast(&reclaim_done_cond);
            }
            seen = __atomic_load_n(&generation, __ATOMIC_RELAXED);
            continue;
        }
        did_work = 1;
        work->active++;
        const uint64_t joined = __atomic_load_n(&generation, __ATOMIC_RELAXED);
        seen = joined;
        const int suspended = work->signal != NULL;
        pthread_mutex_unlock(&lock);
        int64_t ran = 0;
        int64_t t0 = suspended ? gizlang_clock_ns() : 0;
        work_on(work, gizlang_stack_floor(), 0, &joined, &ran);
        int64_t elapsed = t0 ? gizlang_clock_ns() - t0 : 0;
        pthread_mutex_lock(&lock);
        if (suspended) { work->ran_total += ran; work->spent_total += elapsed; }
        const int done_work = atomic_load_explicit(&work->next, memory_order_relaxed) >= work->count
            || atomic_load_explicit(&work->status, memory_order_relaxed) != 0;
        if (done_work) work->wanted = 0;
        if (--work->active == 0) {
            if (work->signal && done_work) {
                Gizlang_IOOp *sig = work->signal;
                work->signal = NULL;
                posted[work->place] = NULL;
                atomic_store_explicit(&section_end, gizlang_clock_ns(), memory_order_relaxed);
                atomic_store_explicit(&work->done, 1, memory_order_release);
                pthread_mutex_unlock(&lock);
                gizlang_io_signal(sig);
                pthread_mutex_lock(&lock);
            } else {
                pthread_cond_broadcast(&finished);
            }
        }
    }
}
static void *pool_main(void *before) {
    gizlang_signal_stack();
    gizlang_profile_thread();
    pthread_mutex_lock(&lock);
    pool_loop((uint64_t)(uintptr_t)before);
    pthread_mutex_unlock(&lock);
    return NULL;
}
static void *job_main(void *first) {
    gizlang_signal_stack();
    gizlang_profile_thread();
    Job *job = first;
    int ended = job->run(job->argument); free(job);
    if (ended) return NULL;
    gizlang_memory_idle(1);
    const int64_t max_idle = gizlang_cpus() * 2;
    pthread_mutex_lock(&lock);
    /* Keep finished Task.thread workers up to a bounded cap so thread bursts reuse threads without bloating the pool forever. */
    if (pool < max_idle || jobs || posted_demand() > 0) {
        pool++;
        pool_loop(__atomic_load_n(&generation, __ATOMIC_RELAXED));
    }
    pthread_mutex_unlock(&lock);
    return NULL;
}
/* A pool thread: the stack of a main thread on Linux (8 MiB), as macOS gives another thread 512 KiB, which a parser's
 * recursion passed (GizDB faulted with R009 on its first SELECT). */
static int start_pool_thread(void *(*main)(void *), void *argument) {
    pthread_attr_t attributes; pthread_t id;
    if (pthread_attr_init(&attributes) != 0) return 0;
    pthread_attr_setstacksize(&attributes, 8u << 20);
    const int created = pthread_create(&id, &attributes, main, argument) == 0;
    pthread_attr_destroy(&attributes);
    if (created) pthread_detach(id);
    return created;
}
/* RUN(ARGUMENT) on a waiting pool thread, else on a new one that joins the pool after; RUN returns nonzero when the
 * thread must exit instead (task.c: work that faulted). 0 when no OS thread could be had. */
int gizlang_pool_run(int (*run)(void *), void *argument) {
    pthread_once(&parallel_once, parallel_setup);
    Job *job = malloc(sizeof *job);
    if (!job) return 0;
    job->run = run; job->argument = argument; job->next = NULL;
    pthread_mutex_lock(&lock);
    /* Only borrow a genuinely surplus parked thread: stealing a thread needed by posted parallel work drops `pool`
     * below demand before the woken worker runs `joinable()`, deadlocking a parked caller waiting on work->signal. */
    if (parked > jobs_queued && pool - jobs_queued - 1 >= posted_demand()) {
        Job **tail = &jobs; while (*tail) tail = &(*tail)->next;
        *tail = job; jobs_queued++;
        pthread_cond_signal(&wake); pthread_mutex_unlock(&lock); return 1;
    }
    pthread_mutex_unlock(&lock);
    if (start_pool_thread(job_main, job)) return 1;
    free(job); return 0;
}
/* The CPUs this process may use (its affinity), at least 1, or fewer when
 * GIZLANG_THREADS=N says so (1: every section on its caller): the one count
 * behind the pool, GIZLANG_WORKERS=auto and Task.cores(). */
/* A container's CPU quota (cgroup v2 cpu.max, "quota period"), rounded up; 0 when
 * unlimited or unknown. A container may see every CPU of its host while allowed
 * only a few: on a 512-CPU host limited to 16, one thread per visible CPU ran 32
 * threads per CPU and made a parallel section several times slower. */
#if defined(__linux__)
static int64_t cgroup_quota(const char *path) {
    FILE *file = fopen(path, "r");
    if (!file) return 0;
    char quota[32], period_text[32];
    int read = fscanf(file, "%31s %31s", quota, period_text);
    fclose(file);
    if (read != 2) return 0;
    char *end; errno = 0;
    long long amount = strtoll(quota, &end, 10);
    if (errno || *end != 0 || amount <= 0) return 0; /* "max": unlimited */
    errno = 0;
    long long period = strtoll(period_text, &end, 10);
    if (errno || *end != 0 || period <= 0) return 0;
    return (int64_t)(amount / period + (amount % period != 0));
}
static int64_t cgroup_cpus(void) {
    const size_t root = strlen("/sys/fs/cgroup");
    char path[4096];
    if (gizlang_cgroup_folder(path, sizeof path)) strcpy(path, "/sys/fs/cgroup");
    /* A delegated leaf's quota and every visible ancestor constrain it; reading
     * only the mount root overstates Task.cores() and all runtime worker pools. */
    int64_t lowest = 0;
    for (;;) {
        char limit[sizeof(path) + 16];
        snprintf(limit, sizeof(limit), "%s/cpu.max", path);
        int64_t quota = cgroup_quota(limit);
        if (quota && (!lowest || quota < lowest)) lowest = quota;
        if (strlen(path) <= root) break;
        char *slash = strrchr(path, '/');
        if (!slash || (size_t)(slash - path) < root) break;
        *slash = 0;
    }
    return lowest;
}
#endif
/* The CPUs this process may use: its affinity (machine.c), then the cgroup quota on Linux. */
int64_t gizlang_cpus_allowed(void) {
    int64_t n = gizlang_machine_cpus();
#if defined(__linux__)
    int64_t quota = cgroup_cpus();
    if (quota >= 1 && quota < n) n = quota;
#endif
    return n;
}
/* gizlang_cpus_allowed, then GIZLANG_THREADS, which only lowers it.
 * Found once: the quota is a file read and every parallel section asks. */
static _Atomic int64_t cpus_found;
int64_t gizlang_cpus(void) {
    int64_t found = atomic_load_explicit(&cpus_found, memory_order_relaxed);
    if (found) return found;
    int64_t n = gizlang_cpus_allowed();
    const char *text = gizlang_inputs_getenv("GIZLANG_THREADS"); /* an input of what runs: a pass under one count is not one under another */
    if (text) { char *end; long long wanted = strtoll(text, &end, 10); if (*end == 0 && wanted >= 1 && wanted < n) n = wanted; }
    atomic_store_explicit(&cpus_found, n, memory_order_relaxed);
    return n;
}
int64_t gizlang_task_cores(int32_t *status, Gizlang_Context *ctx) { (void)status; (void)ctx; return gizlang_cpus(); }
int64_t gizlang_task_cores_allowed(int32_t *status, Gizlang_Context *ctx) { (void)status; (void)ctx; return gizlang_cpus_allowed(); }
/* The cores for the profile's end record (profile.h gizlang_profile_cores): the profile does not link this file. */
static void profile_cores(int64_t *out) { out[0] = gizlang_cpus(); out[1] = gizlang_cpus_allowed(); out[2] = gizlang_machine_cpus(); }
__attribute__((constructor)) static void profile_cores_hook(void) { gizlang_profile_cores = (uint64_t)(uintptr_t)profile_cores; }
/* Task.stackLeft: the bytes between this frame and the floor below which a cyclic function faults with 9. */
int64_t gizlang_task_stack_left(int32_t *status, Gizlang_Context *ctx) {
    (void)status; int64_t left = (int64_t)(uintptr_t)__builtin_frame_address(0) - ctx->stack_floor;
    return left > 0 ? left : 0;
}
/* The caller's own indexes after work_on: what it ran and how long that took. */
static int64_t caller_work(Work *work, int64_t floor, int64_t until, int64_t *ran) {
    int64_t start = gizlang_clock_ns(), before = *ran;
    work_on(work, floor, until, NULL, ran);
    return *ran > before ? gizlang_clock_ns() - start : 0;
}
int32_t gizlang_parallel(Gizlang_Context *ctx, Gizlang_ParallelRun run, void *shared, int64_t count, void *cells, int64_t size) {
    if (count <= 0) return 0;
    /* Settle thread-local marked/shared counters before pool workers slice work.budget; a parked caller cannot settle them for workers. */
    gizlang_memory_settle((int64_t *)ctx);
    const int64_t initial_budget = ctx->memory_remaining;
    Work work = { run, shared, cells, count, size, initial_budget, NULL, 0, 0, 0, 0, -1, NULL, 0, 0, 0, NULL };
    work.live_generation = gizlang_live_pin(1);
    work.profile_task = gizlang_profile_task; work.profile_span = gizlang_profile_span;
    _Atomic int64_t *outer = (_Atomic int64_t *)(uintptr_t)ctx->reserved1;
    work.pool = outer ? outer : &work.budget;
    size_t slot = ((uintptr_t)run >> 4) % COSTS;
    int64_t each = atomic_load_explicit(&cost_body[slot], memory_order_relaxed) == (uintptr_t)run
        ? atomic_load_explicit(&cost_ns[slot], memory_order_relaxed) : -1;
    int64_t ran = 0, spent = 0;
    /* Small by its last measure (< SERIAL_NS total): run briefly inline before opening a signal or waking the pool,
     * even on a listening scheduler — hopping threads for sub-20us work costs more than running it inline. */
    const int tiny = each >= 0 && (each == 0 || count <= (SERIAL_NS - 1) / each);
    Gizlang_ParallelWait wait;
    Gizlang_IOOp *signal = (!outer && !tiny) ? gizlang_task_parallel_open(&wait) : NULL;
    int alone = !signal && count == 1;
    if (!signal && (alone || tiny)) {
        spent = caller_work(&work, ctx->stack_floor, alone ? 0 : gizlang_clock_ns() + 2 * SERIAL_NS, &ran);
        alone = alone || atomic_load(&work.next) >= count || atomic_load(&work.status);
        if (!alone && !outer) signal = gizlang_task_parallel_open(&wait);
    }
    int place = -1;
    if (!alone) {
        pthread_once(&parallel_once, parallel_setup);
        pthread_mutex_lock(&lock);
        for (int i = 0; i < POSTED && place < 0; i++) if (!posted[i]) place = i;
        if (place < 0) { pthread_mutex_unlock(&lock); spent += caller_work(&work, ctx->stack_floor, 0, &ran); alone = 1; }
    }
    if (!alone) {
        int64_t cpus = gizlang_cpus(), threads = cpus < count ? cpus : count;
        __atomic_store_n(&gizlang_memory_reclaim_waiting, reclaim_waiting, __ATOMIC_RELEASE);
        /* The pool grows to what every posted section wants together, up to one thread per CPU (all cpus when the
         * caller suspends, else cpus - 1 since the caller runs indexes too). */
        int64_t max_pool = signal ? cpus : cpus - 1;
        int64_t want_here = signal ? threads : threads - 1;
        int64_t demand = want_here + posted_demand();
        if (demand > max_pool) demand = max_pool;
        uint64_t cur_gen = __atomic_load_n(&generation, __ATOMIC_RELAXED);
        /* Threads already promised to queued Task.thread jobs will leave `pool` in run_job: exclude them from availability. */
        while (pool - jobs_queued < demand) {
            if (!start_pool_thread(pool_main, (void *)(uintptr_t)cur_gen)) break;
            pool++;
        }
        if (signal && pool - jobs_queued <= 0) {
            /* No OS thread could be created: fall back to running on the caller. */
            pthread_mutex_unlock(&lock);
            spent += caller_work(&work, ctx->stack_floor, 0, &ran);
        } else if (signal) {
            int64_t start = gizlang_clock_ns(), ended = atomic_load_explicit(&section_end, memory_order_relaxed);
            atomic_store_explicit(&section_gap, ended ? start - ended : SPIN_NS, memory_order_relaxed);
            work.wanted = want_here; work.place = place; work.signal = signal;
            posted[place] = &work; __atomic_store_n(&generation, cur_gen + 1, __ATOMIC_RELEASE);
            wake_parked(want_here);
            pthread_mutex_unlock(&lock);
            gizlang_task_parallel_park(&wait);
            (void)atomic_load_explicit(&work.done, memory_order_acquire);
            ran = work.ran_total; spent = work.spent_total;
            signal = NULL;
        } else {
            int64_t start = gizlang_clock_ns(), ended = atomic_load_explicit(&section_end, memory_order_relaxed);
            atomic_store_explicit(&section_gap, ended ? start - ended : SPIN_NS, memory_order_relaxed);
            work.wanted = want_here; posted[place] = &work; __atomic_store_n(&generation, cur_gen + 1, __ATOMIC_RELEASE);
            wake_parked(want_here);
            pthread_mutex_unlock(&lock);
            spent += caller_work(&work, ctx->stack_floor, 0, &ran);
            pthread_mutex_lock(&lock);
            /* No pool thread joins after this; wait for those that did. */
            work.wanted = 0; posted[place] = NULL;
            while (work.active > 0) pthread_cond_wait(&finished, &lock);
            atomic_store_explicit(&section_end, gizlang_clock_ns(), memory_order_relaxed);
            pthread_mutex_unlock(&lock);
        }
    }
    if (signal) { gizlang_io_signal(signal); gizlang_task_parallel_park(&wait); }
    if (ran > 0) {
        atomic_store_explicit(&cost_ns[slot], spent / ran, memory_order_relaxed);
        atomic_store_explicit(&cost_body[slot], (uintptr_t)run, memory_order_relaxed);
    }
    /* Apply the net budget delta rather than overwriting: while parked on a listening scheduler, sibling tasks mutate
     * ctx->memory_remaining on the same thread, and overwriting it loses their allocations/frees (leaked != 0). */
    if (!outer) ctx->memory_remaining += atomic_load_explicit(&work.budget, memory_order_acquire) - initial_budget;
    /* Every thread has left the section: its pin (gizlang_live_pin) is released. */
    gizlang_live_unpin(work.live_generation);
    const int32_t status = atomic_load(&work.status);
    if (status) traced(ctx, &work.fault);
    return status;
}
