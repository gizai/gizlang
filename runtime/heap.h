// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_HEAP_V1_H
#define GIZLANG_HEAP_V1_H
#include "value_layout.h"
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Gizlang_Heap Gizlang_Heap;
/* (generation << 32) | (slot + 1) of the heap that made it; 0 is no object. */
typedef uint64_t Gizlang_Ref;
/* The exact schema of a heap object: its compiler layout (size, alignment,
 * every Ref edge) and its physical key (compiler/llvm.giz heapKeyType).
 * Typed access compares the key bytes; no integer type id exists. fields are
 * the key ranges of the top-level record fields in layout order, so live
 * migration (state.giz) never parses the key grammar. Compiler-emitted,
 * immutable and alive for as long as any object of the type. */
typedef struct { uint64_t name,name_end,type,type_end; } Gizlang_HeapFieldSpan;
GIZLANG_ABI_ASSERT(sizeof(Gizlang_HeapFieldSpan)==32,"heap field span ABI mismatch");
/* A type's own walks, emitted by the compiler; each may be null, and then
 * the heap walks the layout (gizlang_value_retain, _drop, _trace). retain
 * gives each buffer of the value one more owner; drop takes one away (the
 * value's bytes are not used after it); trace calls gizlang_heap_edge(heap, edge) for
 * each Ref, and for each boxed word whose tag is in the mask with the short
 * form (1 << 63) | payload, and returns the first nonzero result. A
 * callable's environment is traced with gizlang_value_trace. */
typedef void (*Gizlang_HeapRetain)(void *value);
typedef void (*Gizlang_HeapDrop)(Gizlang_Context *context,void *value);
typedef int32_t (*Gizlang_HeapTrace)(const void *value,Gizlang_Heap *heap);
typedef struct {
    const Gizlang_ValueLayout *layout;
    const unsigned char *key;
    uint64_t key_size;
    const Gizlang_HeapFieldSpan *fields;
    uint64_t field_count;
    Gizlang_HeapRetain retain;
    Gizlang_HeapDrop drop;
    Gizlang_HeapTrace trace;
} Gizlang_HeapType;
GIZLANG_ABI_ASSERT(sizeof(Gizlang_HeapType)==64,"heap type ABI mismatch");
typedef struct {
    const Gizlang_ValueLayout *layout;
    const void *value;      /* NULL until the slot is first used (compiler/ownership.giz clearSlots): no value yet */
} Gizlang_HeapValueRoot;
typedef struct Gizlang_HeapRoots {
    Gizlang_Heap *heap;
    struct Gizlang_HeapRoots *previous;
    const Gizlang_HeapValueRoot *values;
    uint32_t value_count;
    const void *activation; /* optional exact service context; heap push sets NULL */
} Gizlang_HeapRoots;
GIZLANG_ABI_ASSERT(sizeof(Gizlang_HeapRoots)==40,"precise root frame ABI mismatch");
/* compiler/managed.giz writes and reads a frame at these offsets (enterManaged, leaveManaged). */
GIZLANG_ABI_ASSERT(offsetof(Gizlang_HeapRoots,previous)==8&&offsetof(Gizlang_HeapRoots,values)==16&&
                   offsetof(Gizlang_HeapRoots,value_count)==24&&offsetof(Gizlang_HeapRoots,activation)==32,
                   "generated root frame offsets");
/* The root chain of a suspended task. Park moves the heap's current chain into
 * the stack and leaves the heap with none; resume moves it back. The collector
 * traces the current chain and every parked one, so each task keeps its own
 * LIFO frames while tasks interleave. */
typedef struct Gizlang_HeapStack {
    Gizlang_HeapRoots *roots;
    struct Gizlang_HeapStack *previous,*next;
    uint32_t linked;
} Gizlang_HeapStack;
GIZLANG_ABI_ASSERT(sizeof(Gizlang_HeapValueRoot)==16,"precise value root ABI mismatch");
enum { GIZLANG_HEAP_ARGUMENT=-40201, GIZLANG_HEAP_THREAD=-40202,
       GIZLANG_HEAP_BUSY=-40203, GIZLANG_HEAP_LIMIT=-40204,
       GIZLANG_HEAP_MEMORY=-40205, GIZLANG_HEAP_TYPE=-40206,
       /* Collection found a dead or foreign handle in a root, hold or
        * traced edge: the root set itself is wrong (a compiler or runtime
        * defect), not the Ref that the allocating caller passed. */
       GIZLANG_HEAP_ROOT=-40207,
       /* A Ref that names no live object of this heap. */
       GIZLANG_HEAP_STALE=-40208 };
/* One heap per World, on the World's thread. The heap owns its objects: their
 * handles, their blocks (memory.giz) and their values. An object and the
 * buffers its value holds count against the World's memory budget (the
 * context of the call that made them, as buffers do): there is no second
 * heap quota. Budget refusal is fault 11 (R011), after a collection. */
Gizlang_Heap *gizlang_heap_create(void);
/* Busy with frames, holds or borrows. What is left is dropped, crediting no
 * budget: collect with the World's context first to give its bytes back. */
int32_t gizlang_heap_destroy(Gizlang_Heap *);
int32_t gizlang_heap_park_roots(Gizlang_Heap *,Gizlang_HeapStack *);
int32_t gizlang_heap_resume_roots(Gizlang_Heap *,Gizlang_HeapStack *);
int32_t gizlang_heap_can_destroy(Gizlang_Heap *); /* nonmutating same owner checks */
/* A new object holding VALUE: its fixed bytes are copied and its buffers get
 * one more owner (copy on write: no buffer is copied). Every Ref edge of the
 * value must be live in this heap. */
int32_t gizlang_heap_allocate(Gizlang_Heap *,Gizlang_Context *,const Gizlang_HeapType *,const void *,Gizlang_Ref *);
int32_t gizlang_heap_read(Gizlang_Heap *,Gizlang_Ref,const Gizlang_HeapType *,const void **value,const Gizlang_HeapType **actual);
int32_t gizlang_heap_field(Gizlang_Heap *,Gizlang_Ref,const Gizlang_HeapType *,void *output,uint64_t offset,uint64_t size);
/* The exact schema of an object (immutable metadata, borrowed). */
int32_t gizlang_heap_type_of(Gizlang_Heap *,Gizlang_Ref,const Gizlang_HeapType **);
/* VALUE replaces the object's value, as allocate takes it; the old value is
 * dropped. A bad edge leaves the old value. A borrowed object cannot be
 * replaced. */
int32_t gizlang_heap_replace(Gizlang_Heap *,Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,const void *);
/* Memory.update: the value moves out to OUTPUT (SIZE bytes) and the object is
 * BUSY until a replace puts a value back, which then drops nothing. */
/* Memory.region: while one runs, a collection keeps its survivors young.
 * Its body runs between enter and leave (a fault leaves too); then, with the
 * result rooted, collect_young frees what it made and did not keep. */
void gizlang_heap_region_enter(Gizlang_Heap *);
void gizlang_heap_region_leave(Gizlang_Heap *);
int32_t gizlang_heap_collect_young(Gizlang_Heap *,Gizlang_Context *,uint64_t *reclaimed);
uint64_t gizlang_heap_minor_collections(const Gizlang_Heap *);
/* allocate for a compiler that dups by type: the object takes VALUE as is.
 * On an error the value is still the caller's to drop. */
int32_t gizlang_heap_put(Gizlang_Heap *,Gizlang_Context *,const Gizlang_HeapType *,const void *value,Gizlang_Ref *output);
int32_t gizlang_heap_swap(Gizlang_Heap *,Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,const void *value,void *old);
int32_t gizlang_heap_take(Gizlang_Heap *,Gizlang_Ref,const Gizlang_HeapType *,void *output,uint64_t size);
int32_t gizlang_heap_lend(Gizlang_Heap *,Gizlang_Ref,const Gizlang_HeapType *,void **payload);
int32_t gizlang_heap_return(Gizlang_Heap *,Gizlang_Ref);
/* Memory.upgrade: the Ref when its object is alive and of TYPE, else 0. A
 * generation is never reused for a slot, so a Weak (always the full 64-bit
 * Ref) never names a later object. */
Gizlang_Ref gizlang_heap_upgrade(Gizlang_Heap *,Gizlang_Ref,const Gizlang_HeapType *);
/* The full Ref of a boxed word's 48-bit payload (GIZLANG_VALUE_BOXED), or 0. */
uint64_t gizlang_heap_expand(Gizlang_Heap *,uint64_t payload);
int32_t gizlang_heap_pin(Gizlang_Heap *,Gizlang_Ref,int32_t pinning);
void gizlang_heap_unpin_all(Gizlang_Heap *);
/* Collections so far: a weak table drops its dead entries when it changes. */
uint64_t gizlang_heap_collections(Gizlang_Heap *);
/* A frame of compiler values (each by its layout, Refs nested at any depth)
 * that stay roots until the LIFO pop. Every slot is zero or valid at each
 * safepoint; borrowed payloads are also roots until returned. There is no
 * conservative scan of a C stack or of integer-looking words. */
int32_t gizlang_heap_push_value_roots(Gizlang_Heap *,Gizlang_HeapRoots *,
                                   const Gizlang_HeapValueRoot *,uint32_t);
int32_t gizlang_heap_pop_roots(Gizlang_HeapRoots *);
/* A value outside every frame (a task's closure or result, a queued channel
 * value, a live state binding's Ref) whose Refs stay live while held. Holds
 * are released in any order; the value must stay at its address, valid,
 * until then. A hold blocks heap destruction. */
typedef struct Gizlang_HeapHold {
    Gizlang_Heap *heap;
    struct Gizlang_HeapHold *previous,*next;
    Gizlang_HeapValueRoot root;
} Gizlang_HeapHold;
int32_t gizlang_heap_hold(Gizlang_Heap *,Gizlang_HeapHold *,const Gizlang_ValueLayout *,const void *);
/* Releasing an unheld (zeroed) hold does nothing. */
void gizlang_heap_release_hold(Gizlang_HeapHold *);
/* Frees every object no root reaches; their bytes credit CONTEXT's budget. */
int32_t gizlang_heap_collect(Gizlang_Heap *,Gizlang_Context *,uint64_t *reclaimed);
uint64_t gizlang_heap_live_objects(const Gizlang_Heap *);
uint64_t gizlang_heap_live_bytes(const Gizlang_Heap *);
/* EACH with each live object's type and block bytes, in slot order (Memory.census); it allocates nothing. */
void gizlang_heap_visit(const Gizlang_Heap *,void (*each)(void *user,const Gizlang_HeapType *type,uint64_t bytes),void *user);
const Gizlang_HeapType *gizlang_heap_owner(const Gizlang_Heap *,uint64_t address,int64_t *field);
void gizlang_heap_visit_fields(const Gizlang_Heap *,const Gizlang_HeapType *type,void (*each)(void *user,int64_t field,uint64_t bytes),void *user);
#ifdef __cplusplus
}
#endif
#endif
