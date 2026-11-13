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

/* The same enum declarations compile in C and Gizlang. No generated or copied event numbers. */
#define export
#include "../sdk/core/profile-format.giz"
;
#undef export

/* Nonzero while this process records. */
extern int64_t gizlang_profile_on;
/* The thread's running task and span as the profile names them, 0 for none; the operation it submitted last and the
 * one whose completion it handles now; what it parks for next. */
extern GIZLANG_TLS uint64_t gizlang_profile_task, gizlang_profile_span, gizlang_profile_submitted, gizlang_profile_completing;
extern GIZLANG_TLS int64_t gizlang_profile_reason;
extern GIZLANG_TLS int64_t gizlang_profile_resource;
/* The stack the thread's running task runs on, [low, high), 0 when it is the thread's own: the sampler reads the frames
 * there with loads, not process_vm_readv, which waits for the memory map's lock (a large mmap or munmap). */
extern GIZLANG_TLS int64_t gizlang_profile_stack_low, gizlang_profile_stack_high;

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
void gizlang_profile_ended(uint64_t task, int32_t fault, const char *report);
/* A socket write of BYTES ended on FD: the sampler records when the peer acknowledged them. */
void gizlang_profile_sent(int fd, uint64_t bytes);
/* The TCP_INFO of FD now, as an event (a connection made, accepted or closed). */
void gizlang_profile_socket(int fd);
/* A child this process started under PARENT was reaped: its pid, its argv (WORDS tab-separated words, io.c child_argv),
 * start, exit and its id SPAN (given at its start). */
void gizlang_profile_child(int64_t pid, const char *argv, int64_t words, uint64_t start, uint64_t span, uint64_t parent,
                          uint64_t task, int64_t status);
/* A child this process started (io.c): the sampler reads it and its descendants at each look (PROFILE_KIN). */
void gizlang_profile_child_started(int64_t pid);
/* A runtime thread starts (parallel.c, io.c): the sampler gives it its timer now. */
void gizlang_profile_thread(void);
/* The environment entry that tells a child it was started under SPAN (GIZLANG_PROFILE_PARENT), "" when nothing records. */
void gizlang_profile_parent_entry(uint64_t span, char *out, size_t size);
/* Whether this process records (system.c: an exec ignores SIGPROF then). */
int gizlang_profiling(void);
/* Complete this process image before exec replaces it. */
void gizlang_profile_exec(void);
void gizlang_profile_if_asked(void);
void gizlang_profile_forked(void);
void gizlang_profile_name(const void *at, uint64_t size, const char *name);
/* Set by the task runtime (parallel.c): a C function that writes Task.cores(), the allowed CPUs and the machine's into
 * the three words at its argument, for the end record. The compiler links no task runtime: there it stays 0. */
extern uint64_t gizlang_profile_cores;
#endif
