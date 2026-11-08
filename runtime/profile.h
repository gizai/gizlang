// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* runtime/profile.giz: the one recorder of a profile (GIZLANG_PROFILE). The task scheduler (task.c), the I/O loop (io.c),
 * the system calls (system.c) and Gizlang code (gizlang/profile) report what they do through these calls; each costs
 * one test of gizlang_profile_on while nothing records. tools/perf/format.giz reads the file. */
#ifndef GIZLANG_PROFILE_H
#define GIZLANG_PROFILE_H
#include <stdint.h>
#include <stddef.h>
#include "memory.h"

/* The kinds of record (format.giz decode reads the same numbers; sdk/core/profile.giz repeats those Gizlang code
 * writes). A sample is kind 1; every other record is an event of the fixed fields of gizlang_profile_event. */
enum {
    PROFILE_SAMPLE = 1,
    /* Gizlang code (gizlang/profile): a phase starts, a span (start..end), an instant, a counter's value, and a link of
     * a span to its parent in another process (a = the parent span). */
    PROFILE_PHASE = 2, PROFILE_SPAN = 3, PROFILE_MARK = 4, PROFILE_COUNTER = 5, PROFILE_LINK = 6,
    /* Tasks (task.c), the subject task in span and the acting one in task: spawned (text its site), a run (task, start..end
     * on its thread; a = why it stopped, b = what for, resource = the operation or task it waits for), woken (task = the
     * waker, a = the I/O operation whose completion woke it), ended (status its fault); a thread's name. */
    PROFILE_TASK_SPAWN = 8, PROFILE_TASK_RUN = 9, PROFILE_TASK_WAKE = 10, PROFILE_TASK_END = 11, PROFILE_THREAD = 12,
    /* I/O (io.c): an operation (a = its kind, 15 a TLS handshake of tls.c with its host and result; b = its wait in the
     * pool's queue, resource = its descriptor); a child
     * process (resource = its pid, a = the task that started it); a socket's sent bytes acknowledged (start = the
     * write's end, end = the acknowledgement seen); a socket's TCP_INFO. */
    PROFILE_IO = 16, PROFILE_CHILD = 17, PROFILE_NET_ACK = 18, PROFILE_NET_INFO = 19,
    /* GPU work (gizhw/gpu), resource = the stream: a kernel (bytes = its blocks, status = threads a block), a copy (bytes)
     * and a graph replay, timed on the GPU and mapped to this clock (a = the CPU submit, b = the mapping's error; a copy
     * the CPU waited for has b = -1), the device memory (bytes = used, a = taken from the driver), and a CPU wait for
     * the GPU (text: sync or settle). */
    PROFILE_GPU_KERNEL = 24, PROFILE_GPU_COPY = 25, PROFILE_GPU_GRAPH = 26, PROFILE_GPU_MEMORY = 27, PROFILE_GPU_SYNC = 29,
    /* The sampler's readings: a thread off the CPU (its kernel wchan: an estimate), a thread's scheduler counters
     * (/proc/self/task/TID/schedstat), resident bytes, the mappings with their Pss, a sampled malloc block given and
     * freed, a thread's CPU when its timer started, /proc/self/io, /proc/diskstats lines that changed, the pages
     * on each NUMA node (with the mappings: text "N0=PAGES N1=PAGES"), and the end. */
    PROFILE_WAIT = 32, PROFILE_SCHED = 33, PROFILE_MEMORY = 34, PROFILE_MAPPINGS = 35, PROFILE_HEAP_GIVEN = 36,
    PROFILE_HEAP_FREED = 37, PROFILE_TIMER = 38, PROFILE_PROC_IO = 39, PROFILE_DISK = 40, PROFILE_NUMA = 41, PROFILE_END = 48,
    /* A guest's function (gizvm), which samples name by its info (a); text: its name, file and line. */
    PROFILE_GUEST = 42,
    /* A device buffer of gizhw/gpu given (resource = its address, bytes = its size, text = the stack that asked for it, as
     * a heap sample's) and dropped (resource = its address). */
    PROFILE_DEVICE_GIVEN = 43, PROFILE_DEVICE_FREED = 44,
    /* A kernel's work (gizhw/gpu Gpu.work), beside its kernel event: a = its operations, b = the bytes it moves. */
    PROFILE_GPU_WORK = 45,
    /* A process this one started, or one of its descendants, over one look of the sampler (tid = its pid, resource =
     * its parent's pid; a = its nanoseconds on a CPU, b = its nanoseconds runnable without one, both summed over its
     * threads; text = its name, a tab, and the wait channel of its first thread at the look's start). A program that is
     * not Gizlang writes no profile: these are what the critical path knows inside it. */
    PROFILE_KIN = 49
};
/* Why a task's run ended (PROFILE_TASK_RUN a): it yielded, parked (resource names what for), or finished. */
enum { PROFILE_RAN_YIELD = 1, PROFILE_RAN_PARK = 2, PROFILE_RAN_DONE = 3 };
/* What a parked task waits for (PROFILE_TASK_RUN b), which the code that parks it sets in gizlang_profile_reason. */
enum {
    PROFILE_FOR_IO = 1, PROFILE_FOR_JOIN = 2, PROFILE_FOR_SLEEP = 3, PROFILE_FOR_CHANNEL = 4, PROFILE_FOR_THREAD = 5,
    PROFILE_FOR_LOCK = 6, PROFILE_FOR_CHILD = 7, PROFILE_FOR_OTHER = 8
};

/* Nonzero while this process records. */
extern int64_t gizlang_profile_on;
/* The thread's running task and span as the profile names them, 0 for none; the operation it submitted last and the
 * one whose completion it handles now; what it parks for next. */
extern GIZLANG_TLS uint64_t gizlang_profile_task, gizlang_profile_span, gizlang_profile_submitted, gizlang_profile_completing;
extern GIZLANG_TLS int64_t gizlang_profile_reason;
extern GIZLANG_TLS int64_t gizlang_profile_resource;

/* An id no other task, span or operation of this process has (0 while nothing records). */
uint64_t gizlang_profile_id(void);
/* CLOCK_MONOTONIC nanoseconds, the profile's one clock. */
uint64_t gizlang_profile_ns(void);
/* Appends an event of KIND on the calling thread, with its running task and span (SPAN replaces the running span
 * when nonzero). It never blocks: a full ring drops the event and counts it. */
void gizlang_profile_event(int kind, uint64_t start, uint64_t end, uint64_t span, uint64_t parent, int64_t resource,
                           int64_t bytes, int64_t status, int64_t a, int64_t b, const void *text, size_t length);
/* The scheduler's hooks (task.c): the running task stops (why, what it waits for), a task starts running, one is
 * woken, spawned, or ends. */
void gizlang_profile_stop(int ran);
void gizlang_profile_run(uint64_t task, uint64_t span);
void gizlang_profile_wake(uint64_t task);
void gizlang_profile_spawned(uint64_t task, const char *site);
void gizlang_profile_ended(uint64_t task, int32_t fault);
/* A socket write of BYTES ended on FD: the sampler records when the peer acknowledged them. */
void gizlang_profile_sent(int fd, uint64_t bytes);
/* The TCP_INFO of FD now, as an event (a connection made, accepted or closed). */
void gizlang_profile_socket(int fd);
/* A child this process started under PARENT was reaped: its pid, name, start, exit and its id SPAN (given at its start). */
void gizlang_profile_child(int64_t pid, const char *program, uint64_t start, uint64_t span, uint64_t parent, uint64_t task,
                          int64_t status);
/* A child this process started (io.c): the sampler reads it and its descendants at each look (PROFILE_KIN). */
void gizlang_profile_child_started(int64_t pid);
/* A runtime thread starts (parallel.c, io.c): the sampler gives it its timer now. */
void gizlang_profile_thread(void);
/* The environment entry that tells a child it was started under SPAN (GIZLANG_PROFILE_PARENT), "" when nothing records. */
void gizlang_profile_parent_entry(uint64_t span, char *out, size_t size);
/* Whether this process records (system.c: an exec ignores SIGPROF then). */
int gizlang_profiling(void);
void gizlang_profile_if_asked(void);
void gizlang_profile_forked(void);
void gizlang_profile_name(const void *at, uint64_t size, const char *name);
/* Set by the task runtime (parallel.c): a C function that writes Task.cores(), the allowed CPUs and the machine's into
 * the three words at its argument, for the end record. The compiler links no task runtime: there it stays 0. */
extern uint64_t gizlang_profile_cores;
#endif
