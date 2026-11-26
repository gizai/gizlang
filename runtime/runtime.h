// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_NATIVE_RUNTIME_V1_H
#define GIZLANG_NATIVE_RUNTIME_V1_H
#include "memory.h"
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>
#include <stddef.h>
#include <string.h>

#ifdef __cplusplus
#define GIZLANG_ABI_ASSERT static_assert
#define GIZLANG_ALIGNOF alignof
#else
#define GIZLANG_ABI_ASSERT _Static_assert
#define GIZLANG_ALIGNOF _Alignof
#endif

/* An owned string, bytes or Vec value. A nonzero address points at data that
 * follows a Gizlang_BufferHeader; address 0 is the empty value. */
typedef struct { uint64_t address; int64_t length; } Gizlang_OwnedSlice;
/* A file's metadata in one record, with its error (gizlang_system_info), and a system text or its error
 * (gizlang_system_host, gizlang_system_user): the SDK reads them at these offsets on every host. */
typedef struct { int64_t size, modified, kind, mode, error; } SystemFileInfo;
typedef struct { Gizlang_OwnedSlice data; int64_t error; } Gizlang_SystemText;
/* The one check of an (address, length) pair that Gizlang passes to C: the length is not negative, and a nonzero
 * length has an address. An empty span may have address 0 (an owned value of length 0 is empty). */
static inline int gizlang_span_ok(uint64_t address, int64_t length) {
    return length >= 0 && (length == 0 || address != 0);
}
/* A bounded NUL-terminated copy, or NULL for an invalid length or embedded NUL. */
char *gizlang_cstring(char *out, size_t capacity, uint64_t address, int64_t length);
/* count > 0 is the number of owners (generated code updates it); count < 0
 * marks an immortal buffer that is never freed (literals, host input). */
typedef struct { int64_t count; int64_t capacity; } Gizlang_BufferHeader;
struct Gizlang_WorldServices;
/* The call context. Generated code reads grants (word 0), stack_floor
 * (word 2, gizlang_stack_floor: a cyclic function faults with 9 when its frame
 * is below it) and memory_remaining (word 4); word 3 points at the
 * task scheduler of a process call (runtime/task.h), zero elsewhere. A
 * function leaving with a fault adds its name and line to the trace (words 6-40,
 * compiler/llvm.giz emitExit), so it holds the faulting call path, innermost
 * first; a task's frames are dropped when it ends (runtime/task.c). */
enum { GIZLANG_TRACE = 16 };
enum { GIZLANG_TRACE_ARGUMENTS = 6, GIZLANG_TRACE_TEXT_BYTES = 32 };
enum { GIZLANG_GRANT_CONSOLE = 1 };
/* Fault codes are part of the generated/native call ABI. Native adapters
 * report the same codes as generated checks; they do not own another map. */
enum {
    GIZLANG_FAULT_INDEX = 1, GIZLANG_FAULT_DIVISION = 2,
    GIZLANG_FAULT_OVERFLOW = 3, GIZLANG_FAULT_ASSERTION = 4,
    GIZLANG_FAULT_SHIFT = 5, GIZLANG_FAULT_CONSOLE = 6,
    GIZLANG_FAULT_STACK = 9, GIZLANG_FAULT_VARIANT = 10,
    GIZLANG_FAULT_MEMORY = 11, GIZLANG_FAULT_CANCELLED = 12,
    GIZLANG_FAULT_DEADLOCK = 13, GIZLANG_FAULT_TASK = 14, GIZLANG_FAULT_LIBRARY = 15
};
typedef struct {
    /* Ambient authority of this call: GIZLANG_GRANT_* bits. A process main
     * holds the console; the compiler and library calls hold nothing. */
    int64_t grants;
    int64_t reserved1, stack_floor, reserved3;
    /* Bytes, headers included, that new buffers may still take; runtime fault
     * R011 when exhausted. Freed buffers return their bytes. */
    int64_t memory_remaining;
    /* Bound by the common service-call owner; NULL for unbound scalar calls.
     * Borrowed for the active call only. This pointer grants no filesystem or
     * other ambient authority and is never a Gizlang source value. */
    struct Gizlang_WorldServices *world_services;
    /* Frames added, and their names (the last word takes those past the
     * first GIZLANG_TRACE). */
    int64_t traced;
    const char *trace[GIZLANG_TRACE + 1];
    /* The line, within its declaration, each frame failed at; 0 when unknown. */
    int64_t lines[GIZLANG_TRACE + 1];
    /* The innermost frame's arguments: `name:t,...` (t is i, u, d, b for
     * scalars; y bytes, s string, v vector), NULL when it has none; each
     * one's bits (a scalar) or length, and a string's first 32 bytes. */
    const char *arguments;
    int64_t argument_bits[GIZLANG_TRACE_ARGUMENTS];
    char argument_text[GIZLANG_TRACE_ARGUMENTS][GIZLANG_TRACE_TEXT_BYTES];
} Gizlang_Context;

GIZLANG_ABI_ASSERT(sizeof(void *) == 8, "Gizlang native ABI requires 64-bit pointers");
GIZLANG_ABI_ASSERT(sizeof(Gizlang_BufferHeader) == 16, "buffer ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_Context, memory_remaining) == 32, "context ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_Context, world_services) == 40, "context ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_Context, traced) == 48, "context ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_Context, arguments) == 41 * 8, "context ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_Context, argument_text) == 48 * 8, "context ABI mismatch");
GIZLANG_ABI_ASSERT(sizeof(Gizlang_Context) == 72 * 8, "context ABI mismatch");

/* Borrowed immutable publication of the executing activation. The scheduler
 * saves it per coroutine; threads and pure workers inherit it explicitly.
 * Its lifetime is retained by the Live host, independently of the native ABI. */
extern GIZLANG_TLS void *gizlang_live_generation;
/* An uncaught thrown string, or a failed expectation's message (gizlang/test), said after a fault's trace (fault.giz
 * gizlang_fault_thrown): a copy of its first GIZLANG_THROWN_BYTES, made on the first fault; length -1 when none. A diff
 * of two values is many lines, so the bound is 64 KiB. */
enum { GIZLANG_THROWN_BYTES = 65536 };
extern GIZLANG_TLS char *gizlang_thrown_text;
extern GIZLANG_TLS int64_t gizlang_thrown_length;
/* What the thrown text is: a thrown string or a failed expectation (0), or a failed assert's source (fault.giz
 * gizlang_fault_assert), which the report says after the fault's name. */
enum { GIZLANG_THROWN_ASSERT = 1, GIZLANG_THROWN_EXPECTATION = 2 };
extern GIZLANG_TLS int64_t gizlang_thrown_kind;
/* A fault with its reason, which the report says after the fault's name as it says a failed assert's source
 * (fault.giz gizlang_fault_reason): what was refused and what to do instead, where the name alone does not say it
 * ("R014 used after it ended or closed" has many causes). gizlang_fault_more adds to the reason: TEXT, then NUMBER
 * when it is not negative. Every fault the runtime itself starts gives its reason this way. gizlang_thrown_fault is
 * the fault a reason belongs to (0: a failed assert's source): the report says a reason only with its own fault. */
extern GIZLANG_TLS int64_t gizlang_thrown_fault;
void gizlang_fault_reason(int64_t fault, int64_t address, int64_t length);
void gizlang_fault_more(int64_t address, int64_t length, int64_t number);
static inline int32_t gizlang_fault_because(int32_t fault, const char *why) {
    gizlang_fault_reason(fault, (int64_t)(intptr_t)why, (int64_t)strlen(why)); return fault;
}
static inline void gizlang_fault_adding(const char *more) { gizlang_fault_more((int64_t)(intptr_t)more, (int64_t)strlen(more), -1); }
/* What runs where a fault starts, in its innermost frame, before anything unwinds (fault.giz gizlang_fault_frame):
 * a function (context, the frame's name), or 0. */
extern int64_t gizlang_fault_hook;
/* The path of a thrown error (fault.giz gizlang_error_frame): pairs of a frame's name and file line, and how many
 * frames the error left through; the report of an uncaught throw says the first GIZLANG_ERROR_FRAMES. */
enum { GIZLANG_ERROR_FRAMES = 16 };
extern GIZLANG_TLS int64_t *gizlang_error_trace;
extern GIZLANG_TLS int64_t gizlang_error_count;
/* Set by the native runtime: moduleGet's initializer bracket (fault.giz gizlang_module_making). */
extern void (*gizlang_module_hook)(Gizlang_Context *, int64_t);
/* The running test's mark, time limit and failed soft expectations (fault.giz gizlang_test_mark, gizlang_test_soft_failed), and the soft messages, which run_test reads. */
extern GIZLANG_TLS int64_t gizlang_test_marked;
extern GIZLANG_TLS int64_t gizlang_test_limit_ms;
extern GIZLANG_TLS int64_t gizlang_test_soft;
extern GIZLANG_TLS char *gizlang_test_soft_text;
extern GIZLANG_TLS int64_t gizlang_test_soft_length;
/* The running test's toMatchSnapshot values, one escaped line each (fault.giz gizlang_test_snapshot), which run_test reports. */
extern GIZLANG_TLS char *gizlang_test_snapshots;
extern GIZLANG_TLS int64_t gizlang_test_snapshots_length;
void *gizlang_live_snapshot(void);
void *gizlang_live_pin(int keep);
void gizlang_live_publish(void *publication);
/* Publish PUBLICATION only while EXPECTED is published; whether it was. */
int gizlang_live_replace(void *expected, void *publication);
/* runtime/functions.c: the wall time this process spent compiling kernel units (ns), and whether its background
 * compiles run at normal priority (a test runner sets it). */
int64_t gizlang_function_compile_ns(void);
extern int gizlang_function_compile_foreground;
/* Wakes every task in Live.changed (runtime/task.c): a live host calls it at each publication and rejected build. */
void gizlang_live_notify(void);
/* The CPUs this process may run on, at least 1 (machine.c). */
int64_t gizlang_machine_cpus(void);
/* gizlang_machine_cpus, lowered by the cgroup quota on Linux (parallel.c). */
int64_t gizlang_cpus_allowed(void);
/* The x86 features that the runtime asks for (cpu.giz): the leaf of CPUID (0 for 1, 1 for 7.0, 2 for 7.1, 3 for
 * 0x80000001), its register (eax ebx ecx edx), the bit, and the vector state that the OS must save (XCR0: 1 for AVX's,
 * 2 for AVX-512's too). */
#define GIZLANG_CPU_FEATURE(leaf, reg, bit, state) ((bit) | (reg) << 5 | (leaf) << 7 | (state) << 9)
enum {
    GIZLANG_CPU_SSE3 = GIZLANG_CPU_FEATURE(0, 2, 0, 0), GIZLANG_CPU_PCLMUL = GIZLANG_CPU_FEATURE(0, 2, 1, 0),
    GIZLANG_CPU_SSSE3 = GIZLANG_CPU_FEATURE(0, 2, 9, 0), GIZLANG_CPU_FMA = GIZLANG_CPU_FEATURE(0, 2, 12, 1),
    GIZLANG_CPU_SSE41 = GIZLANG_CPU_FEATURE(0, 2, 19, 0), GIZLANG_CPU_SSE42 = GIZLANG_CPU_FEATURE(0, 2, 20, 0),
    GIZLANG_CPU_POPCNT = GIZLANG_CPU_FEATURE(0, 2, 23, 0), GIZLANG_CPU_AES = GIZLANG_CPU_FEATURE(0, 2, 25, 0),
    GIZLANG_CPU_AVX = GIZLANG_CPU_FEATURE(0, 2, 28, 1), GIZLANG_CPU_F16C = GIZLANG_CPU_FEATURE(0, 2, 29, 1),
    GIZLANG_CPU_AVX2 = GIZLANG_CPU_FEATURE(1, 1, 5, 1), GIZLANG_CPU_BMI2 = GIZLANG_CPU_FEATURE(1, 1, 8, 0),
    GIZLANG_CPU_AVX512F = GIZLANG_CPU_FEATURE(1, 1, 16, 2), GIZLANG_CPU_AVX512DQ = GIZLANG_CPU_FEATURE(1, 1, 17, 2),
    GIZLANG_CPU_AVX512IFMA = GIZLANG_CPU_FEATURE(1, 1, 21, 2), GIZLANG_CPU_AVX512CD = GIZLANG_CPU_FEATURE(1, 1, 28, 2),
    GIZLANG_CPU_SHA = GIZLANG_CPU_FEATURE(1, 1, 29, 0), GIZLANG_CPU_AVX512BW = GIZLANG_CPU_FEATURE(1, 1, 30, 2),
    GIZLANG_CPU_AVX512VL = GIZLANG_CPU_FEATURE(1, 1, 31, 2), GIZLANG_CPU_AVX512VBMI = GIZLANG_CPU_FEATURE(1, 2, 1, 2),
    GIZLANG_CPU_AVX512VBMI2 = GIZLANG_CPU_FEATURE(1, 2, 6, 2), GIZLANG_CPU_GFNI = GIZLANG_CPU_FEATURE(1, 2, 8, 0),
    GIZLANG_CPU_VPCLMULQDQ = GIZLANG_CPU_FEATURE(1, 2, 10, 1), GIZLANG_CPU_AVX512VNNI = GIZLANG_CPU_FEATURE(1, 2, 11, 2),
    GIZLANG_CPU_AVX512BITALG = GIZLANG_CPU_FEATURE(1, 2, 12, 2),
    GIZLANG_CPU_AVX512VPOPCNTDQ = GIZLANG_CPU_FEATURE(1, 2, 14, 2),
    GIZLANG_CPU_AVX512VP2INTERSECT = GIZLANG_CPU_FEATURE(1, 3, 8, 2),
    GIZLANG_CPU_AVX512FP16 = GIZLANG_CPU_FEATURE(1, 3, 23, 2), GIZLANG_CPU_AVX512BF16 = GIZLANG_CPU_FEATURE(2, 0, 5, 2),
    GIZLANG_CPU_AVXVNNI = GIZLANG_CPU_FEATURE(2, 0, 4, 1),
    GIZLANG_CPU_AMXTILE = GIZLANG_CPU_FEATURE(1, 3, 24, 2), GIZLANG_CPU_AMXINT8 = GIZLANG_CPU_FEATURE(1, 3, 25, 2),
    GIZLANG_CPU_AMXBF16 = GIZLANG_CPU_FEATURE(1, 3, 22, 2),
};
/* Whether this CPU, and the OS for vector state, has FEATURE, a GIZLANG_CPU_*; 0 on another CPU. */
int32_t gizlang_cpu_has(int64_t feature);
/* The x86-64 level that vector functions run at: 4, 3 or 2 (cpu.giz). */
int32_t gizlang_cpu_level(void);
/* Integer matrix capabilities: AVX2, AVX-VNNI, AVX-512 VNNI, AMX INT8, Arm dot product. AMX still needs thread permission. */
int64_t gizlang_machine_integer_features(void);

/* A context for calls on the calling thread's stack. */
static inline Gizlang_Context gizlang_context(void) {
    return (Gizlang_Context){.stack_floor=gizlang_stack_floor(),.memory_remaining=GIZLANG_MEMORY_LIMIT};
}
/* A new buffer owned once, charged to the context as generated code does (gizlang_buffer_take).
 * Returns the data address, or NULL when the budget or the system refuses. */
static inline void *gizlang_buffer_allocate(Gizlang_Context *ctx,uint64_t bytes) {
    return ctx?(void *)(uintptr_t)gizlang_buffer_take((int64_t *)ctx,bytes,0):NULL;
}
/* Free a buffer this context allocated and no one else owns. */
static inline void gizlang_buffer_free(Gizlang_Context *ctx,void *data) {
    if(!data)return;
    Gizlang_BufferHeader *block=(Gizlang_BufferHeader *)data-1;
    int64_t total=gizlang_buffer_capacity((const int64_t *)block)+(int64_t)sizeof(Gizlang_BufferHeader);
    ctx->memory_remaining+=total;gizlang_block_free(block,(uint64_t)total);
}
#endif
