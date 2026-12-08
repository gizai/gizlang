// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_PROCESS_V1_H
#define GIZLANG_PROCESS_V1_H
#include "task.h"
#ifdef __cplusplus
extern "C" {
#endif
/* A generated entry: a scalar result as i64 bits, failure in *status. */
typedef int64_t (*Gizlang_Entry)(int32_t *status,Gizlang_Context *context);
/* EXIT_ON_FAULT: a fault of the call ends the process at once (a program's main, process.c run_once). */
typedef struct { Gizlang_Services *services; Gizlang_WorldServices *world; Gizlang_Scheduler *scheduler; int exit_on_fault; } Gizlang_Process;
typedef struct { const char *name; uint64_t fingerprint; Gizlang_Entry run; } Gizlang_Test;

/* The platform's number of the language's signal ID (Linux's numbers, sdk/core/system.giz HUP..WINCH), -1 for none;
 * and the language's id of the platform's signal (a child's that ended it). macOS's differ (USR1 is 30, 10 is BUS). */
int gizlang_signal_platform(int64_t id);
/* This process's executable as the system names it, links resolved, NUL-ended in OUT of SIZE bytes: its length, or 0
 * (errno says why when it is set). The one place each system's way is (/proc/self/exe, _NSGetExecutablePath,
 * GetModuleFileNameW, in UTF-8 with its backslashes). */
size_t gizlang_executable_path(char *out,size_t size);
int64_t gizlang_signal_id(int platform);
/* gizlang_cpus_allowed (runtime.h), lowered by GIZLANG_THREADS (parallel.c). */
int64_t gizlang_cpus(void);
/* RUN(ARGUMENT) on a thread of the one OS thread pool (parallel.c); RUN returns nonzero when that thread must exit. */
int gizlang_pool_run(int (*run)(void *), void *argument);
/* Before threads: a close-on-exec pipe held open only by the supervisor,
 * and an in-process waiter signalling itself, or a forked guard signalling
 * its retained own process group, at EOF. Group callers establish their own
 * process group before installing the guard. Neither signals an external PID.
 * The protected process closes the write descriptor before installing its guard.
 * Failure refuses to run unguarded. */
int gizlang_process_lifeline(int descriptors[2]);
int gizlang_process_guard(int descriptor,int cancellation,int group);
int32_t gizlang_process_open(Gizlang_Process *);
/* Gives the calling thread a stack for the report of a signal that ends the process (process.c signal_report). */
void gizlang_signal_stack(void);
/* Extracts pc, fp and sp from an OS signal ucontext_t (process.c). */
void gizlang_ucontext_regs(const void *machine, uintptr_t *pc, uintptr_t *fp, uintptr_t *sp);
int32_t gizlang_process_close(Gizlang_Process *);
/* One activation of the process World with the console and the memory
 * limit, running as the root task: tasks it spawned are cancelled and awaited
 * when it returns. *leaked is the memory not returned by a successful entry. */
int32_t gizlang_process_call(Gizlang_Process *,Gizlang_Entry,int64_t *result,int64_t *leaked);
/* kind: 0 void (nothing printed), 1 i64, 2 u64, 3 f64, 4 bool. */
int gizlang_main_status(int64_t bits,int32_t kind);
void gizlang_fault_report(const Gizlang_Context *context,int32_t status);
/* The fault report as text that the caller frees (a joined task's or thread's, Task.Fault.message). */
char *gizlang_fault_text(const Gizlang_Context *context,int32_t status);
int gizlang_run_main(Gizlang_Entry,int32_t kind,int argc,char **argv);
/* Task.thread's body on the calling OS thread, in a fresh World as a process's
 * main runs (console, memory limit, root task, its root System): its status,
 * in *held the bytes it allocated and did not free (its result, values it sent
 * over crossing channels; negative for what it freed of other Worlds'), which the joiner now owns, and
 * in *report the text of its fault (NULL when it returned or was cancelled), in *ran 0 when the body did not run (the box holds its closure), 1 when it
 * failed (it holds nothing), 2 when it returned (it holds the result). HOOK
 * (with USER) enters before the body, validates a successful result, then
 * leaves while the World is still whole. A rejected result is dropped there;
 * its nonzero hook status makes the box empty, as a failed body does. */
enum { GIZLANG_THREAD_LEAVE = 0, GIZLANG_THREAD_ENTER = 1, GIZLANG_THREAD_RESULT = 2 };
typedef int32_t (*Gizlang_ThreadHook)(void *user, Gizlang_Context *, int phase);
int32_t gizlang_process_thread(Gizlang_ThreadRun,void *box,int64_t *held,int *ran,char **report,Gizlang_ThreadHook hook,void *user);
/* The arguments after the program name, as its System gives them (runtime/system.c). */
void gizlang_system_arguments(int count,char **values);
void gizlang_system_arguments_get(int *count,char ***values);
/* Unbind the process call's named live state (runtime/state.giz). */
void gizlang_live_release(Gizlang_Heap *);
int gizlang_test_main(int argc,char **argv,const Gizlang_Test *,int32_t count);
/* execvp's search for a program (process.c). */
int gizlang_program_path(const char *program,const char *cwd,char *const *env,char *path,size_t size);
#ifdef __cplusplus
}
#endif
#endif
