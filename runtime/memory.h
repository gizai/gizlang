// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* runtime/memory.c: blocks whose size the caller passes back. */
#ifndef GIZLANG_MEMORY_H
#define GIZLANG_MEMORY_H
#include <stdint.h>
#include <stddef.h>
/* A runtime thread-local. Initial-exec on ELF: the runtime is linked into a program or loaded with it (DT_NEEDED),
 * never by dlopen, so its thread-locals are in the static TLS block. The default model in the runtime shared
 * object called __tls_get_addr at each access: each owner check, allocation and root frame, about 4% of an Express
 * request (JS 2026-10-15). Mach-O, COFF and Wasm have their own model. */
#if defined(__ELF__)
#define GIZLANG_TLS __thread __attribute__((tls_model("initial-exec")))
#else
#define GIZLANG_TLS __thread
#endif
/* The size a block of `size` really has (its class's), which a buffer may
 * use as capacity: appends then grow in place until it is full. */
uint64_t gizlang_block_size(uint64_t size);
/* A block of at least *size bytes, with *size set to the size it has. */
void *gizlang_block_take(uint64_t *size);
/* The same, zeroed (filled(n, 0)). */
void *gizlang_block_take_zeroed(uint64_t *size);
/* Refill a context's budget from the shared one it draws on (memory.c). */
int32_t gizlang_memory_more(int64_t *context, int64_t needed);
/* The calling thread, as the address of a thread-local no other live thread
 * shares: an owner check costs a compare, not pthread_self and _equal. */
extern GIZLANG_TLS char gizlang_thread_mark;
static inline const void *gizlang_thread(void) { return &gizlang_thread_mark; }
/* The lowest stack address the calling thread's Gizlang frames may reach:
 * its stack's end plus GIZLANG_STACK_RESERVE for the C code they call
 * (libuv, OpenSSL) and the frames outside every call cycle, which do not
 * check. Recursion past it faults with 9. */
#define GIZLANG_STACK_RESERVE (256 * 1024)
int64_t gizlang_stack_floor(void);
#define GIZLANG_MEMORY_LIMIT (4LL << 30)
/* GIZLANG_MEMORY_LIMIT bytes when set to a positive number, else 80% of the
 * machine's memory (cgroup limits included; 4 GiB where it is not known):
 * each World's budget, the bound on bytes shared between threads, and the
 * bound on all the process's blocks together (gizlang_memory_resident). */
int64_t gizlang_memory_limit(void);
/* 2 MiB pages for the SIZE bytes at BLOCK when free 2 MiB blocks hold TOUCHED of them (memory.c: a fragmented host compacts
 * and fails on each first write). */
void gizlang_memory_huge(void *block, uint64_t size, uint64_t touched);
#if defined(__linux__)
/* The process's cgroup v2 folder ("/sys/fs/cgroup" and the path in /proc/self/cgroup) into PATH: 0, or -1 without
 * cgroup v2, for a path that is not plain, or one longer than ROOM. The memory room, the CPU quota (parallel.c) and the
 * spawn limits (isolate.c) read it here. */
int gizlang_cgroup_folder(char *path, size_t room);
#endif
/* The allocator's blocks for Memory.census, over all threads (read without locks, so a count may be off by the blocks
 * a thread takes meanwhile): per size class the blocks in use and their bytes, the bytes of pages that hold some, of
 * empty pages kept, and of empty pages given back; blocks past the largest class, and those kept for reuse. */
enum { GIZLANG_BLOCK_CLASSES = 88 };
typedef struct {
    uint64_t size[GIZLANG_BLOCK_CLASSES], count[GIZLANG_BLOCK_CLASSES], bytes[GIZLANG_BLOCK_CLASSES];
    uint64_t used_pages, empty_pages, released_pages, large_count, large_bytes, kept_bytes;
} Gizlang_BlockCensus;
void gizlang_block_census(Gizlang_BlockCensus *census);
/* Buffers shared between threads (marked, compiler/ownership.giz) leave the
 * budget of the World that marked them: the mark adds their bytes to this
 * thread's gizlang_marked_bytes (a -2 reclaim taking one back subtracts
 * them), settled into a budget by gizlang_memory_settle. A shared buffer freed
 * on any thread lowers gizlang_shared_bytes and credits no World, so a writer
 * whose snapshots readers free keeps its budget. */
#ifdef _WIN32
/* Defined in the program (runtime/glibc235.c), whose generated code uses it: a DLL cannot share a thread-local variable. */
int64_t *gizlang_win32_marked(void);
#define gizlang_marked_bytes (*gizlang_win32_marked())
#else
extern GIZLANG_TLS int64_t gizlang_marked_bytes;
#endif
extern _Atomic int64_t gizlang_shared_bytes;
void gizlang_memory_settle(int64_t *context);
/* A budget scope (memory.c, Memory.budgeted), on the stack of the call it
 * bounds. REST is the outer budget set aside, BUDGET the outer word 1,
 * TRACED the trace depth at entry, LEFT the scope's budget while its task is
 * parked. */
typedef struct Gizlang_MemoryScope {
    struct Gizlang_MemoryScope *parent;
    int64_t rest, budget, traced, left;
} Gizlang_MemoryScope;
extern GIZLANG_TLS Gizlang_MemoryScope *gizlang_memory_scope;
void gizlang_memory_scope_enter(int64_t *context, Gizlang_MemoryScope *scope, int64_t bytes);
/* STATUS of the bounded call; 0 when it was the scope's refusal (fault 11),
 * which gizlang_memory_scope_failed then reports once. */
int32_t gizlang_memory_scope_leave(int64_t *context, Gizlang_MemoryScope *scope, int32_t status);
int64_t gizlang_memory_scope_failed(int32_t *status, void *context);
/* The running task's scopes leave and take back word 4 at a task switch. */
void gizlang_memory_scope_park(int64_t *context);
void gizlang_memory_scope_resume(int64_t *context);
/* This OS thread's tag in runtime handles and channel ids (memory.c). */
enum {
    GIZLANG_HANDLE_INDEX_BITS = 20, GIZLANG_HANDLE_THREAD_BITS = 12,
    GIZLANG_HANDLE_GENERATION_SHIFT = GIZLANG_HANDLE_INDEX_BITS + GIZLANG_HANDLE_THREAD_BITS,
    GIZLANG_HANDLE_INDEX_MASK = (1u << GIZLANG_HANDLE_INDEX_BITS) - 1,
    GIZLANG_HANDLE_THREAD_MASK = (1u << GIZLANG_HANDLE_THREAD_BITS) - 1
};
uint32_t gizlang_thread_tag(void);
void *gizlang_block_alloc(uint64_t size);
void gizlang_block_free(void *block, uint64_t size);
void *gizlang_block_resize(void *block, uint64_t old, uint64_t size);
/* Before a thread waits: the blocks other threads freed into its inbox go back to its pages, and its empty pages go
 * back to the system, all of them when ALL (the thread may sleep long), else those empty for IDLE_MS. */
void gizlang_memory_idle(int all);
/* Set by the Task.parallel pool once it has threads (parallel.c): over the limit, the allocator asks the threads that wait for a
 * section to give back what they keep (gizlang_memory_idle(1)) and waits until they did. */
extern void (*gizlang_memory_reclaim_waiting)(void);
/* Set by the event loops once one waits (io.c): over the limit, the allocator wakes the loops that wait to give back what their
 * threads keep and waits until they did, briefly. */
extern void (*gizlang_memory_reclaim_loops)(void);
/* The process's anonymous resident memory, less the freed large blocks it keeps for reuse (reclaim gives them back first):
 * what GIZLANG_MEMORY_LIMIT bounds for all Worlds together (memory.c charge). A request past it, or past the limit less a
 * reserve for a thread that is not essential, fails as a budget does: fault 11. */
int64_t gizlang_memory_resident(void);
/* The bytes the host can still give before its kernel kills a process (cgroup and machine room); INT64_MAX where unknown. */
int64_t gizlang_memory_room(void);
/* How many times the allocator found the process past 3 / 4 of its limit and grown by a step since the last time (memory.c
 * measured): a World collects when it moved. */
uint64_t gizlang_memory_pressed(void);
/* Marks the calling thread as one that must not fail while others still use the limit (a server's engine loop): it may take the
 * reserve. */
void gizlang_memory_essential(int on);
/* The runtime's monotonic clocks (memory.c). Milliseconds from the coarse clock, a few ns to read and ticking every few ms:
 * for timeouts, idle pages and task slices. Nanoseconds from the precise one: for measured costs. */
int64_t gizlang_clock_ms(void);
int64_t gizlang_clock_ns(void);
/* A buffer of BYTES owned once (its count 1 and capacity, then the data), charged to the budget of CONTEXT (word 4):
 * what generated code's gizlang_rc_alloc (compiler/ownership.giz) and runtime.h's gizlang_buffer_allocate take. The
 * data address, or 0 when the budget or the system refuses. */
uint64_t gizlang_buffer_take(int64_t *context, uint64_t bytes, int32_t zeroed);
/* Bit 62 of the capacity word marks a buffer whose bytes are all ASCII (compiler/ownership.giz gizlang_rc_ascii). Only
 * generated code sets it, so a compiler built by an older seed never meets it. Every reader of the capacity masks it
 * here: an unmasked read frees a wrong size and corrupts the heap. */
#define GIZLANG_BUFFER_ASCII (INT64_C(1) << 62)
static inline int64_t gizlang_buffer_capacity(const int64_t *block) { return block[1] & (GIZLANG_BUFFER_ASCII - 1); }
/* The uniquely owned buffer at ADDRESS with room for BYTES, its contents kept (gizlang_rc_grow): the same address or
 * a new one, or 0 when the budget or the system refuses (the old buffer is then unchanged). */
uint64_t gizlang_buffer_grow(int64_t *context, uint64_t address, uint64_t bytes);
/* Their bodies, which memory.c and wasm.c define them with, where the block allocator inlines: one call each. */
static inline uint64_t gizlang_buffer_take_in(int64_t *context, uint64_t bytes, int32_t zeroed) {
    if (bytes >= (UINT64_C(1) << 62)) return 0;
    /* The block's own size is charged: a large one is rounded to its grid (gizlang_block_size). */
    uint64_t total = gizlang_block_size(bytes + 16);
    while ((int64_t)total > context[4]) if (!gizlang_memory_more(context, (int64_t)total)) return 0;
    int64_t *block = zeroed ? gizlang_block_take_zeroed(&total) : gizlang_block_take(&total);
    if (!block) return 0;
    context[4] -= (int64_t)total; block[0] = 1; block[1] = (int64_t)total - 16;
    return (uint64_t)(uintptr_t)(block + 2);
}
static inline uint64_t gizlang_buffer_grow_in(int64_t *context, uint64_t address, uint64_t bytes) {
    if (bytes >= (UINT64_C(1) << 62)) return 0;
    int64_t *block = (int64_t *)(uintptr_t)address - 2;
    uint64_t total = gizlang_block_size(bytes + 16);
    int64_t extra = (int64_t)total - 16 - gizlang_buffer_capacity(block);
    while (extra > context[4]) if (!gizlang_memory_more(context, extra)) return 0;
    int64_t *moved = gizlang_block_resize(block, (uint64_t)gizlang_buffer_capacity(block) + 16, total);
    if (!moved) return 0;
    context[4] -= extra; moved[1] = (int64_t)total - 16;
    return (uint64_t)(uintptr_t)(moved + 2);
}
#endif
