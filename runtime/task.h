// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_TASK_V1_H
#define GIZLANG_TASK_V1_H
#include "services.h"
#ifdef __cplusplus
extern "C" {
#endif
/* Structured tasks: stackful coroutines on the owner thread and its I/O loop.
 * A blocking operation (join, sleep, I/O) suspends only the calling task.
 * Every task belongs to the task that spawned it; when a task's work returns,
 * its unjoined children are cancelled and awaited before it completes, so no
 * task outlives its parent. Cancellation is a fault (R012) delivered at the
 * task's next suspension point, which unwinds it through the ordinary exits.
 *
 * Generated code passes the process context; word 3 points at the scheduler.
 * Every entry point returns 0 or a runtime fault for the calling task. */
typedef struct Gizlang_Scheduler Gizlang_Scheduler;
typedef struct Gizlang_Task Gizlang_Task;
/* A task's work: run the closure stored in the box and leave its result at
 * the start of the box. Returns the work's status. */
typedef int32_t (*Gizlang_TaskRun)(Gizlang_Context *, void *box);
enum { GIZLANG_TASK_DROP_CLOSURE = 0, GIZLANG_TASK_DROP_RESULT = 1, GIZLANG_TASK_DROP_EMPTY = 2 };
/* Release what the box still owns: the closure (state 0, never ran) or the
 * result (state 1, finished and not taken). */
typedef void (*Gizlang_TaskDrop)(Gizlang_Context *, void *box, int32_t state);

Gizlang_Scheduler *gizlang_scheduler_create(Gizlang_Services *, Gizlang_WorldServices *);
/* Make the context's call the root task (context word 3). */
void gizlang_scheduler_bind(Gizlang_Scheduler *, Gizlang_Context *);
/* The root task's end: cancel and await its children and free their records. */
int32_t gizlang_scheduler_finish(Gizlang_Context *);
void gizlang_scheduler_destroy(Gizlang_Scheduler *);

/* *box receives box_size zeroed bytes for the caller to store the closure in
 * (at closure_offset); the task first runs at the parent's next suspension
 * point. `key` spells the result's value layout (constant storage); take
 * checks it. A closure or result holding Refs passes its value layout, and
 * the heap holds it while it is in the box. SITE names where its closure is, `NAME (FILE:LINE)`, for
 * the report of a task that holds its thread (constant storage). */
int32_t gizlang_task_spawn(Gizlang_Context *, Gizlang_TaskRun, Gizlang_TaskDrop, uint64_t box_size,
                           const char *key, int64_t key_length,
                           const Gizlang_ValueLayout *result, const Gizlang_ValueLayout *closure, uint64_t closure_offset,
                           void **box, int64_t *id, const char *site);
/* Wait for a child; *fault is its status: 0, a runtime fault or 12. */
int32_t gizlang_task_join(Gizlang_Context *, int64_t id, int64_t *fault);
/* The successful child's box, whose result the caller now owns (once), when
 * `key` matches the spawned result layout; otherwise fault 14. */
int32_t gizlang_task_take(Gizlang_Context *, int64_t id, const char *key, int64_t key_length, void **box);
/* *accepted is 1 when this request cancelled a running or waiting task. */
int32_t gizlang_task_cancel(Gizlang_Context *, int64_t id, int64_t *accepted);
int32_t gizlang_task_sleep(Gizlang_Context *, int64_t milliseconds);
int32_t gizlang_task_yield(Gizlang_Context *);
/* Task.thread: the closure in the box ({result, closure} as a task's) runs on an
 * OS thread of its own, in a World of its own (event loop, scheduler, handles,
 * memory budget), given that World's root System handle; what it captured
 * was marked shared by the caller. The spawning task owns it: join parks
 * only that task (the thread's end signals its loop), a task that ends with a
 * thread unjoined cancels its work at the next suspension point and waits for it. Finished OS
 * threads wait for the next Task.thread, so their allocators stay drained. */
typedef int32_t (*Gizlang_ThreadRun)(Gizlang_Context *, void *box, int64_t system);
int32_t gizlang_thread_spawn(Gizlang_Context *, Gizlang_ThreadRun, Gizlang_TaskDrop, uint64_t box_size,
                             const Gizlang_ValueLayout *result, const Gizlang_ValueLayout *closure_layout,
                             const char *key, int64_t key_length, const void *closure, uint64_t closure_size,
                             uint64_t closure_offset, int64_t *id, const char *site);
int32_t gizlang_thread_join(Gizlang_Context *, int64_t id, int64_t *fault);
int64_t gizlang_thread_vital(int32_t *status, Gizlang_Context *, int64_t id);
int32_t gizlang_thread_take(Gizlang_Context *, int64_t id, const char *key, int64_t key_length, void **box);
/* Monotonic milliseconds. */
int32_t gizlang_task_now(Gizlang_Context *, int64_t *milliseconds);
int64_t gizlang_task_nanos(int32_t *status, Gizlang_Context *);
/* Task.within: join ID, cancelling it once MILLISECONDS pass; its fault (0 when it returned). */
/* Task.turn: a count that changes each time a task of this thread leaves the CPU. */
int64_t gizlang_task_turn(int32_t *status, Gizlang_Context *);
int64_t gizlang_task_shield(int32_t *status, Gizlang_Context *, int64_t delta);
/* Task.contained: RUN with the caller's PLACE, its fault held (task.c). */
int32_t gizlang_task_contained(Gizlang_Context *, int32_t (*run)(Gizlang_Context *, void *box, void *place), void *box, void *place);
/* Task.contained: the fault that the last contained call held, taken once; 0 when it returned. */
int64_t gizlang_task_contained_fault(int32_t *status, Gizlang_Context *);
int64_t gizlang_task_join_within(int32_t *status, Gizlang_Context *, int64_t id, int64_t milliseconds);
int64_t gizlang_channel_wait_within(int32_t *status, Gizlang_Context *, int64_t id, int64_t milliseconds);

/* For runtime adapters (I/O, channels): block the current task until another
 * party wakes it. Returns 12 if the task was cancelled while waiting; the
 * adapter must then settle its operation before returning the fault. */
Gizlang_Task *gizlang_task_current(Gizlang_Context *);
/* A listener opened (+1) or closed (-1) in the process: only a process that listens has clients that a task holding
 * its thread delays, so only then does the scheduler name one (task.c held, watch). */
void gizlang_task_listening(int delta);
int32_t gizlang_task_park(Gizlang_Context *);
/* Park without observing cancellation: for settling an operation that was
 * already cancelled. */
void gizlang_task_settle(Gizlang_Context *);
/* Runs WORK(STATE), which can block in the kernel, off a thread that has another task to run (task.c). */
int32_t gizlang_task_blocking(Gizlang_NativeWork work, void *state);
/* Parks a task in a listening World while Task.parallel computes on pool threads (parallel.c), so other tasks run. */
typedef struct { Gizlang_Task *task; int done; } Gizlang_ParallelWait;
Gizlang_IOOp *gizlang_task_parallel_open(Gizlang_ParallelWait *wait);
void gizlang_task_parallel_park(Gizlang_ParallelWait *wait);
/* The taker mark of a Ref taken now, the mark a busy answer met, and the text that names its task (R-40203). */
int64_t gizlang_task_taker(void);
void gizlang_task_busy(int64_t mark);
/* Sets the current thread's diagnostic phase (static C string pointer, 0 to clear) for held-thread notices. */
int64_t gizlang_task_phase(int64_t phase);
const char *gizlang_task_holder(void);
/* The calling thread's running task into TEXT, `main` or `task N (SITE)`; empty where no scheduler runs. */
void gizlang_task_running(char *text, size_t size);
void gizlang_task_wake(Gizlang_Task *);
int gizlang_task_cancelled(Gizlang_Task *);
/* Work that runs when the current task ends, after its children, newest
 * first (closing the resources the task opened). It may suspend. */
typedef struct Gizlang_TaskDefer {
    void (*run)(Gizlang_Context *, struct Gizlang_TaskDefer *);
    struct Gizlang_TaskDefer *previous, *next;
    Gizlang_Task *task;
} Gizlang_TaskDefer;
void gizlang_task_defer(Gizlang_Context *, Gizlang_TaskDefer *);
void gizlang_task_undefer(Gizlang_TaskDefer *);
int gizlang_task_defer_root(Gizlang_Context *, Gizlang_TaskDefer *);
/* Channels (task.c): bounded FIFO queues of one value type, keyed by its
 * layout like task results. Send moves the value in (blocking while full; a
 * closed channel drops it and reports 0); wait blocks until a value is
 * queued (1) or the channel is closed and empty (0); take moves the oldest
 * value out. A crossing channel (any thread's tasks may use it; values hold no
 * Refs, else fault 14) is described in task.c. A channel closes and drops what is left when the task that
 * created it ends. */
typedef void (*Gizlang_ChannelDrop)(Gizlang_Context *, void *value);
/* Marks a value shared (compiler/ownership.giz markShared): a crossing
 * channel's values may be dropped on another thread. NULL when it holds no buffer. */
typedef void (*Gizlang_ChannelMark)(void *value);
int32_t gizlang_channel_create(Gizlang_Context *, int64_t capacity, const char *key, int64_t key_length,
                               uint64_t size, Gizlang_ChannelDrop, const Gizlang_ValueLayout *managed,
                               int64_t crossing, Gizlang_ChannelMark, int64_t *id);
enum { GIZLANG_CHANNEL_REPLACE = 1, GIZLANG_CHANNEL_NONBLOCKING = 2, GIZLANG_CHANNEL_WEAK = 4 };
/* send with REPLACE drops the oldest value of a full channel instead of
 * waiting; take with KEEP copies the oldest value out, leaving it queued, and
 * DUP (the item type's dup, or NULL) adds the copy's reference: a capacity-1
 * crossing channel used both ways is Task.Cell. NONBLOCKING reports 0 without
 * waiting or enqueueing when full or closed. DROP is the caller's value type's
 * disposer: send consumes VALUE even when a stale handle fails before lookup. */
int32_t gizlang_channel_send(Gizlang_Context *, int64_t id, const char *key, int64_t key_length, void *value, int64_t mode, Gizlang_ChannelDrop drop, int64_t *sent);
int32_t gizlang_channel_wait(Gizlang_Context *, int64_t id, int64_t *ready);
/* LOCAL (Task.Cell.loadLocal), when not null: the kept copy is made of this thread's own buffers (see task.c localize). */
int32_t gizlang_channel_take(Gizlang_Context *, int64_t id, const char *key, int64_t key_length, void *out, int64_t keep, Gizlang_ChannelMark dup);
int32_t gizlang_channel_take_local(Gizlang_Context *, int64_t id, const char *key, int64_t key_length, void *out, int64_t keep, Gizlang_ChannelMark dup, const struct Gizlang_ValueLayout *local);
/* _channel_exchange: VALUE moves into channel TO (straight into an exchanging receiver), then BACK's next value moves into it (task.c). */
int32_t gizlang_channel_exchange(Gizlang_Context *, int64_t to, int64_t back, const char *key, int64_t key_length, void *value, int64_t size, Gizlang_ChannelDrop drop, int64_t *sent);
int32_t gizlang_channel_close(Gizlang_Context *, int64_t id, int64_t *closed);
int32_t gizlang_channel_watch(int64_t id, Gizlang_IOOp *signal, int64_t *now);
int gizlang_channel_unwatch(int64_t id, Gizlang_IOOp *signal);
#ifdef __cplusplus
}
#endif
#endif
