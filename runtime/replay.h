// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_REPLAY_H
#define GIZLANG_REPLAY_H
#include "runtime.h"
#include "value_layout.h"
/* Deterministic replay of a process's inputs (docs/internals/runtime.md "Replay").
 * GIZLANG_RECORD=FILE logs, in the order they happen, each declared I/O
 * call's result (R: task, kind, status, value by its layout) and each batch
 * of tasks the I/O loop woke (W: where, the tasks). GIZLANG_REPLAY=FILE runs
 * no I/O: a call returns its logged result once the log reaches it, and the
 * scheduler wakes the logged batches where the I/O loop would have run, so
 * the one FIFO scheduler repeats the recorded run. Anything else is a
 * divergence: "gizlang: replay diverged" and exit status 76, never a wrong
 * result. Both variables are cleared at start, so children do not inherit. */
enum {GIZLANG_REPLAY_OFF=0,GIZLANG_REPLAY_RECORD=1,GIZLANG_REPLAY_REPLAY=2};
/* Read by generated code around each declared I/O call. */
extern int32_t gizlang_replay_mode;
/* After a call (recording): its status and, when it succeeded, its result. */
void gizlang_replay_put(int32_t *status,Gizlang_Context *context,int64_t kind,
                        const Gizlang_ValueLayout *layout,const void *value);
/* Instead of a call (replaying): its logged status and result. */
void gizlang_replay_take(int32_t *status,Gizlang_Context *context,int64_t kind,
                         const Gizlang_ValueLayout *layout,void *value);
/* The scheduler's I/O points (task.c). Recording: wakes between begin and
 * end form one batch, logged at end when there were any. Replaying: deliver
 * wakes the next batch when it belongs here (yield: its number) and returns
 * whether it did; at an idle point there must be one. */
void gizlang_replay_batch_begin(void);
void gizlang_replay_woke(int64_t task);
void gizlang_replay_batch_end(int where,int64_t point);
int gizlang_replay_deliver(void *scheduler,int where,int64_t point,int idle);
/* Task.now's clock, an input like any other. */
int64_t gizlang_replay_clock(Gizlang_Context *context,int64_t now);
/* GIZLANG_INPUTS=FILE (made by the test runner with its first line `s`) has what the process and the Gizlang programs
 * it starts observe beyond their own code, one line each as `KIND PID REST`: `g EXE` a Gizlang program that starts,
 * `r PATH` a file read or a library loaded, `l PATH` a folder listed, `i PATH` a path inspected, `w PATH` a path
 * written, made, renamed or removed, `e NAME=VALUE` a variable read (`e NAME` when unset), `p EXE` a program started
 * (or exec'd), `b PORT` a port it listens on, `c ADDRESS:PORT` a connection or datagram it sent, `u PATH` a unix socket
 * it connected to, `n WHAT` a clock or a random number read, `t FINGERPRINT` and `d FINGERPRINT` the start and end
 * of a test, and `x WHAT` an input no file names (a name resolved by the network, a program not found or started
 * without the variable). A PATH relative to a folder is given from that folder (DIR, or the working folder when DIR is negative).
 * A process that cannot append empties the file, which then certifies nothing. The test runner reuses a pass whose
 * inputs are unchanged (tools/cli/test.giz recordedInputs). */
void gizlang_inputs_note(char kind,int dir,const char *path,size_t length);
/* PROGRAM about to start in CWD (NULL: this one) with ENV (NULL: this environment): `p` its file, or `x`. */
void gizlang_inputs_spawn(const char *program,const char *cwd,char *const *env);
/* The library at PATH about to be loaded: `r` its file, or `x` when PATH is not absolute. */
void gizlang_inputs_library(const char *path);
/* The variable NAME as the runtime reads it for its own behavior, noted as `e` like a program's own read. */
const char *gizlang_inputs_getenv(const char *name);
/* A clock or a random number this process read (WHAT says which): `n`, once a test. No file holds what it gave, so a
 * test that read one keeps no pass (tools/cli/test.giz recordedInputs). */
void gizlang_inputs_unseen(const char *what);
/* An isolated process gives up the inputs file and the replay log before it confines itself (runtime/isolate.c
 * descriptors): what it reads is its own folder, made by the parent that noted its program, and a log outside cannot
 * be reached after the pivot (a replay stops with 76). Kept, a descriptor closes with the rest and its number goes to
 * the I/O loop, whose epoll a failed note then closed (tools/isolate guest: libuv abort). */
void gizlang_replay_confined(void);
/* task.c's, for replay.c. */
int64_t gizlang_task_id_of(Gizlang_Context *context);
void gizlang_task_wake_id(void *scheduler,int64_t id);
#endif
