// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_NATIVE_RUNTIME_V1_H
#define VOK_NATIVE_RUNTIME_V1_H
#include "memory.h"
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>
#include <stddef.h>
#include <string.h>

#ifdef __cplusplus
#define VOK_ABI_ASSERT static_assert
#define VOK_ALIGNOF alignof
#else
#define VOK_ABI_ASSERT _Static_assert
#define VOK_ALIGNOF _Alignof
#endif

/* An owned string, bytes or Vec value. A nonzero address points at data that
 * follows a Vok_BufferHeader; address 0 is the empty value. */
typedef struct { uint64_t address; int64_t length; } Vok_OwnedSlice;
/* A file's metadata in one record, with its error (vok_system_info), and a system text or its error
 * (vok_system_host, vok_system_user): the SDK reads them at these offsets on every host. */
typedef struct { int64_t size, modified, kind, mode, error; } SystemFileInfo;
typedef struct { Vok_OwnedSlice data; int64_t error; } Vok_SystemText;
/* The one check of an (address, length) pair that Vok passes to C: the length is not negative, and a nonzero
 * length has an address. An empty span may have address 0 (an owned value of length 0 is empty). */
static inline int vok_span_ok(uint64_t address, int64_t length) {
    return length >= 0 && (length == 0 || address != 0);
}
/* A bounded NUL-terminated copy, or NULL for an invalid length or embedded NUL. */
char *vok_cstring(char *out, size_t capacity, uint64_t address, int64_t length);
/* count > 0 is the number of owners (generated code updates it); count < 0
 * marks an immortal buffer that is never freed (literals, host input). */
typedef struct { int64_t count; int64_t capacity; } Vok_BufferHeader;
struct Vok_WorldServices;
/* The call context. Generated code reads grants (word 0), stack_floor
 * (word 2, vok_stack_floor: a cyclic function faults with 9 when its frame
 * is below it) and memory_remaining (word 4); word 3 points at the
 * task scheduler of a process call (runtime/task.h), zero elsewhere. A
 * function leaving with a fault adds its name and line to the trace (words 6-40,
 * compiler/llvm.vok emitExit), so it holds the faulting call path, innermost
 * first; a task's frames are dropped when it ends (runtime/task.c). */
enum { VOK_TRACE = 16 };
enum { VOK_TRACE_ARGUMENTS = 6, VOK_TRACE_TEXT_BYTES = 32 };
enum { VOK_GRANT_CONSOLE = 1 };
/* Fault codes are part of the generated/native call ABI. Native adapters
 * report the same codes as generated checks; they do not own another map. */
enum {
    VOK_FAULT_INDEX = 1, VOK_FAULT_DIVISION = 2,
    VOK_FAULT_OVERFLOW = 3, VOK_FAULT_ASSERTION = 4,
    VOK_FAULT_SHIFT = 5, VOK_FAULT_CONSOLE = 6,
    VOK_FAULT_STACK = 9, VOK_FAULT_VARIANT = 10,
    VOK_FAULT_MEMORY = 11, VOK_FAULT_CANCELLED = 12,
    VOK_FAULT_DEADLOCK = 13, VOK_FAULT_TASK = 14, VOK_FAULT_LIBRARY = 15
};
typedef struct {
    /* Ambient authority of this call: VOK_GRANT_* bits. A process main
     * holds the console; the compiler and library calls hold nothing. */
    int64_t grants;
    int64_t reserved1, stack_floor, reserved3;
    /* Bytes, headers included, that new buffers may still take; runtime fault
     * R011 when exhausted. Freed buffers return their bytes. */
    int64_t memory_remaining;
    /* Bound by the common service-call owner; NULL for unbound scalar calls.
     * Borrowed for the active call only. This pointer grants no filesystem or
     * other ambient authority and is never a Vok source value. */
    struct Vok_WorldServices *world_services;
    /* Frames added, and their names (the last word takes those past the
     * first VOK_TRACE). */
    int64_t traced;
    const char *trace[VOK_TRACE + 1];
    /* The line, within its declaration, each frame failed at; 0 when unknown. */
    int64_t lines[VOK_TRACE + 1];
    /* The innermost frame's arguments: `name:t,...` (t is i, u, d, b for
     * scalars; y bytes, s string, v vector), NULL when it has none; each
     * one's bits (a scalar) or length, and a string's first 32 bytes. */
    const char *arguments;
    int64_t argument_bits[VOK_TRACE_ARGUMENTS];
    char argument_text[VOK_TRACE_ARGUMENTS][VOK_TRACE_TEXT_BYTES];
} Vok_Context;

VOK_ABI_ASSERT(sizeof(void *) == 8, "Vok native ABI requires 64-bit pointers");
VOK_ABI_ASSERT(sizeof(Vok_BufferHeader) == 16, "buffer ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_Context, memory_remaining) == 32, "context ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_Context, world_services) == 40, "context ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_Context, traced) == 48, "context ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_Context, arguments) == 41 * 8, "context ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_Context, argument_text) == 48 * 8, "context ABI mismatch");
VOK_ABI_ASSERT(sizeof(Vok_Context) == 72 * 8, "context ABI mismatch");

/* Borrowed immutable publication of the executing activation. The scheduler
 * saves it per coroutine; threads and pure workers inherit it explicitly.
 * Its lifetime is retained by the Live host, independently of the native ABI. */
extern VOK_TLS void *vok_live_generation;
/* An uncaught thrown string, or a failed expectation's message (vok/test), said after a fault's trace (fault.vok
 * vok_fault_thrown): a copy of its first VOK_THROWN_BYTES, made on the first fault; length -1 when none. A diff
 * of two values is many lines, so the bound is 64 KiB. */
enum { VOK_THROWN_BYTES = 65536 };
extern VOK_TLS char *vok_thrown_text;
extern VOK_TLS int64_t vok_thrown_length;
/* What the thrown text is: a thrown string or a failed expectation (0), or a failed assert's source (fault.vok
 * vok_fault_assert), which the report says after the fault's name. */
enum { VOK_THROWN_ASSERT = 1, VOK_THROWN_EXPECTATION = 2 };
extern VOK_TLS int64_t vok_thrown_kind;
/* A fault with its reason, which the report says after the fault's name as it says a failed assert's source
 * (fault.vok vok_fault_reason): what was refused and what to do instead, where the name alone does not say it
 * ("R014 used after it ended or closed" has many causes). vok_fault_more adds to the reason: TEXT, then NUMBER
 * when it is not negative. Every fault the runtime itself starts gives its reason this way. vok_thrown_fault is
 * the fault a reason belongs to (0: a failed assert's source): the report says a reason only with its own fault. */
extern VOK_TLS int64_t vok_thrown_fault;
void vok_fault_reason(int64_t fault, int64_t address, int64_t length);
void vok_fault_more(int64_t address, int64_t length, int64_t number);
static inline int32_t vok_fault_because(int32_t fault, const char *why) {
    vok_fault_reason(fault, (int64_t)(intptr_t)why, (int64_t)strlen(why)); return fault;
}
static inline void vok_fault_adding(const char *more) { vok_fault_more((int64_t)(intptr_t)more, (int64_t)strlen(more), -1); }
/* What runs where a fault starts, in its innermost frame, before anything unwinds (fault.vok vok_fault_frame):
 * a function (context, the frame's name), or 0. */
extern int64_t vok_fault_hook;
/* The path of a thrown error (fault.vok vok_error_frame): pairs of a frame's name and file line, and how many
 * frames the error left through; the report of an uncaught throw says the first VOK_ERROR_FRAMES. */
enum { VOK_ERROR_FRAMES = 16 };
extern VOK_TLS int64_t *vok_error_trace;
extern VOK_TLS int64_t vok_error_count;
/* Set by the native runtime: moduleGet's initializer bracket (fault.vok vok_module_making). */
extern void (*vok_module_hook)(Vok_Context *, int64_t);
/* The running test's mark, time limit and failed soft expectations (fault.vok vok_test_mark, vok_test_soft_failed), and the soft messages, which run_test reads. */
extern VOK_TLS int64_t vok_test_marked;
extern VOK_TLS int64_t vok_test_limit_ms;
extern VOK_TLS int64_t vok_test_soft;
extern VOK_TLS char *vok_test_soft_text;
extern VOK_TLS int64_t vok_test_soft_length;
/* The running test's toMatchSnapshot values, one escaped line each (fault.vok vok_test_snapshot), which run_test reports. */
extern VOK_TLS char *vok_test_snapshots;
extern VOK_TLS int64_t vok_test_snapshots_length;
void *vok_live_snapshot(void);
void *vok_live_pin(int keep);
void vok_live_publish(void *publication);
/* Publish PUBLICATION only while EXPECTED is published; whether it was. */
int vok_live_replace(void *expected, void *publication);
/* runtime/functions.c: the wall time this process spent compiling kernel units (ns), and whether its background
 * compiles run at normal priority (a test runner sets it). */
int64_t vok_function_compile_ns(void);
extern int vok_function_compile_foreground;
/* Wakes every task in Live.changed (runtime/task.c): a live host calls it at each publication and rejected build. */
void vok_live_notify(void);
/* The CPUs this process may run on, at least 1 (machine.c). */
int64_t vok_machine_cpus(void);
/* vok_machine_cpus, lowered by the cgroup quota on Linux (parallel.c). */
int64_t vok_cpus_allowed(void);
/* The x86 features that the runtime asks for (cpu.vok): the leaf of CPUID (0 for 1, 1 for 7.0, 2 for 7.1, 3 for
 * 0x80000001), its register (eax ebx ecx edx), the bit, and the vector state that the OS must save (XCR0: 1 for AVX's,
 * 2 for AVX-512's too). */
#define VOK_CPU_FEATURE(leaf, reg, bit, state) ((bit) | (reg) << 5 | (leaf) << 7 | (state) << 9)
enum {
    VOK_CPU_SSE3 = VOK_CPU_FEATURE(0, 2, 0, 0), VOK_CPU_PCLMUL = VOK_CPU_FEATURE(0, 2, 1, 0),
    VOK_CPU_SSSE3 = VOK_CPU_FEATURE(0, 2, 9, 0), VOK_CPU_FMA = VOK_CPU_FEATURE(0, 2, 12, 1),
    VOK_CPU_SSE41 = VOK_CPU_FEATURE(0, 2, 19, 0), VOK_CPU_SSE42 = VOK_CPU_FEATURE(0, 2, 20, 0),
    VOK_CPU_POPCNT = VOK_CPU_FEATURE(0, 2, 23, 0), VOK_CPU_AES = VOK_CPU_FEATURE(0, 2, 25, 0),
    VOK_CPU_AVX = VOK_CPU_FEATURE(0, 2, 28, 1), VOK_CPU_F16C = VOK_CPU_FEATURE(0, 2, 29, 1),
    VOK_CPU_AVX2 = VOK_CPU_FEATURE(1, 1, 5, 1), VOK_CPU_BMI2 = VOK_CPU_FEATURE(1, 1, 8, 0),
    VOK_CPU_AVX512F = VOK_CPU_FEATURE(1, 1, 16, 2), VOK_CPU_AVX512DQ = VOK_CPU_FEATURE(1, 1, 17, 2),
    VOK_CPU_AVX512IFMA = VOK_CPU_FEATURE(1, 1, 21, 2), VOK_CPU_AVX512CD = VOK_CPU_FEATURE(1, 1, 28, 2),
    VOK_CPU_SHA = VOK_CPU_FEATURE(1, 1, 29, 0), VOK_CPU_AVX512BW = VOK_CPU_FEATURE(1, 1, 30, 2),
    VOK_CPU_AVX512VL = VOK_CPU_FEATURE(1, 1, 31, 2), VOK_CPU_AVX512VBMI = VOK_CPU_FEATURE(1, 2, 1, 2),
    VOK_CPU_AVX512VBMI2 = VOK_CPU_FEATURE(1, 2, 6, 2), VOK_CPU_GFNI = VOK_CPU_FEATURE(1, 2, 8, 0),
    VOK_CPU_VPCLMULQDQ = VOK_CPU_FEATURE(1, 2, 10, 1), VOK_CPU_AVX512VNNI = VOK_CPU_FEATURE(1, 2, 11, 2),
    VOK_CPU_AVX512BITALG = VOK_CPU_FEATURE(1, 2, 12, 2),
    VOK_CPU_AVX512VPOPCNTDQ = VOK_CPU_FEATURE(1, 2, 14, 2),
    VOK_CPU_AVX512VP2INTERSECT = VOK_CPU_FEATURE(1, 3, 8, 2),
    VOK_CPU_AVX512FP16 = VOK_CPU_FEATURE(1, 3, 23, 2), VOK_CPU_AVX512BF16 = VOK_CPU_FEATURE(2, 0, 5, 2),
    VOK_CPU_AVXVNNI = VOK_CPU_FEATURE(2, 0, 4, 1),
    VOK_CPU_AMXTILE = VOK_CPU_FEATURE(1, 3, 24, 2), VOK_CPU_AMXINT8 = VOK_CPU_FEATURE(1, 3, 25, 2),
    VOK_CPU_AMXBF16 = VOK_CPU_FEATURE(1, 3, 22, 2),
};
/* Whether this CPU, and the OS for vector state, has FEATURE, a VOK_CPU_*; 0 on another CPU. */
int32_t vok_cpu_has(int64_t feature);
/* The x86-64 level that vector functions run at: 4, 3 or 2 (cpu.vok). */
int32_t vok_cpu_level(void);
/* Integer matrix capabilities: AVX2, AVX-VNNI, AVX-512 VNNI, AMX INT8, Arm dot product. AMX still needs thread permission. */
int64_t vok_machine_integer_features(void);

/* A context for calls on the calling thread's stack. */
static inline Vok_Context vok_context(void) {
    return (Vok_Context){.stack_floor=vok_stack_floor(),.memory_remaining=VOK_MEMORY_LIMIT};
}
/* A new buffer owned once, charged to the context as generated code does (vok_buffer_take).
 * Returns the data address, or NULL when the budget or the system refuses. */
static inline void *vok_buffer_allocate(Vok_Context *ctx,uint64_t bytes) {
    return ctx?(void *)(uintptr_t)vok_buffer_take((int64_t *)ctx,bytes,0):NULL;
}
/* Free a buffer this context allocated and no one else owns. */
static inline void vok_buffer_free(Vok_Context *ctx,void *data) {
    if(!data)return;
    Vok_BufferHeader *block=(Vok_BufferHeader *)data-1;
    int64_t total=vok_buffer_capacity((const int64_t *)block)+(int64_t)sizeof(Vok_BufferHeader);
    ctx->memory_remaining+=total;vok_block_free(block,(uint64_t)total);
}
#endif
