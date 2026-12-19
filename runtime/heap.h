// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_HEAP_V1_H
#define VOK_HEAP_V1_H
#include "value_layout.h"
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Vok_Heap Vok_Heap;
/* (generation << 32) | (slot + 1) of the heap that made it; 0 is no object. */
typedef uint64_t Vok_Ref;
/* The exact schema of a heap object: its compiler layout (size, alignment,
 * every Ref edge) and its physical key (compiler/llvm.vok heapKeyType).
 * Typed access compares the key bytes; no integer type id exists. fields are
 * the key ranges of the top-level record fields in layout order, so live
 * migration (state.vok) never parses the key grammar. Compiler-emitted,
 * immutable and alive for as long as any object of the type. */
typedef struct { uint64_t name,name_end,type,type_end; } Vok_HeapFieldSpan;
VOK_ABI_ASSERT(sizeof(Vok_HeapFieldSpan)==32,"heap field span ABI mismatch");
/* A type's own walks, emitted by the compiler; each may be null, and then
 * the heap walks the layout (vok_value_retain, _drop, _trace). retain
 * gives each buffer of the value one more owner; drop takes one away (the
 * value's bytes are not used after it); trace calls vok_heap_edge(heap, edge) for
 * each Ref, and for each boxed word whose tag is in the mask with the short
 * form (1 << 63) | payload, and returns the first nonzero result. A
 * callable's environment is traced with vok_value_trace. */
typedef void (*Vok_HeapRetain)(void *value);
typedef void (*Vok_HeapDrop)(Vok_Context *context,void *value);
typedef int32_t (*Vok_HeapTrace)(const void *value,Vok_Heap *heap);
typedef struct {
    const Vok_ValueLayout *layout;
    const unsigned char *key;
    uint64_t key_size;
    const Vok_HeapFieldSpan *fields;
    uint64_t field_count;
    Vok_HeapRetain retain;
    Vok_HeapDrop drop;
    Vok_HeapTrace trace;
} Vok_HeapType;
VOK_ABI_ASSERT(sizeof(Vok_HeapType)==64,"heap type ABI mismatch");
typedef struct {
    const Vok_ValueLayout *layout;
    const void *value;      /* NULL until the slot is first used (compiler/ownership.vok clearSlots): no value yet */
} Vok_HeapValueRoot;
typedef struct Vok_HeapRoots {
    Vok_Heap *heap;
    struct Vok_HeapRoots *previous;
    const Vok_HeapValueRoot *values;
    uint32_t value_count;
    const void *activation; /* optional exact service context; heap push sets NULL */
} Vok_HeapRoots;
VOK_ABI_ASSERT(sizeof(Vok_HeapRoots)==40,"precise root frame ABI mismatch");
/* compiler/managed.vok writes and reads a frame at these offsets (enterManaged, leaveManaged). */
VOK_ABI_ASSERT(offsetof(Vok_HeapRoots,previous)==8&&offsetof(Vok_HeapRoots,values)==16&&
                   offsetof(Vok_HeapRoots,value_count)==24&&offsetof(Vok_HeapRoots,activation)==32,
                   "generated root frame offsets");
/* The root chain of a suspended task. Park moves the heap's current chain into
 * the stack and leaves the heap with none; resume moves it back. The collector
 * traces the current chain and every parked one, so each task keeps its own
 * LIFO frames while tasks interleave. */
typedef struct Vok_HeapStack {
    Vok_HeapRoots *roots;
    struct Vok_HeapStack *previous,*next;
    uint32_t linked;
} Vok_HeapStack;
VOK_ABI_ASSERT(sizeof(Vok_HeapValueRoot)==16,"precise value root ABI mismatch");
enum { VOK_HEAP_ARGUMENT=-40201, VOK_HEAP_THREAD=-40202,
       VOK_HEAP_BUSY=-40203, VOK_HEAP_LIMIT=-40204,
       VOK_HEAP_MEMORY=-40205, VOK_HEAP_TYPE=-40206,
       /* Collection found a dead or foreign handle in a root, hold or
        * traced edge: the root set itself is wrong (a compiler or runtime
        * defect), not the Ref that the allocating caller passed. */
       VOK_HEAP_ROOT=-40207,
       /* A Ref that names no live object of this heap. */
       VOK_HEAP_STALE=-40208 };
/* One heap per World, on the World's thread. The heap owns its objects: their
 * handles, their blocks (memory.vok) and their values. An object and the
 * buffers its value holds count against the World's memory budget (the
 * context of the call that made them, as buffers do): there is no second
 * heap quota. Budget refusal is fault 11 (R011), after a collection. */
Vok_Heap *vok_heap_create(void);
/* Busy with frames, holds or borrows. What is left is dropped, crediting no
 * budget: collect with the World's context first to give its bytes back. */
int32_t vok_heap_destroy(Vok_Heap *);
int32_t vok_heap_park_roots(Vok_Heap *,Vok_HeapStack *);
int32_t vok_heap_resume_roots(Vok_Heap *,Vok_HeapStack *);
int32_t vok_heap_can_destroy(Vok_Heap *); /* nonmutating same owner checks */
/* A new object holding VALUE: its fixed bytes are copied and its buffers get
 * one more owner (copy on write: no buffer is copied). Every Ref edge of the
 * value must be live in this heap. */
int32_t vok_heap_allocate(Vok_Heap *,Vok_Context *,const Vok_HeapType *,const void *,Vok_Ref *);
int32_t vok_heap_read(Vok_Heap *,Vok_Ref,const Vok_HeapType *,const void **value,const Vok_HeapType **actual);
int32_t vok_heap_payload(Vok_Heap *,Vok_Ref,const Vok_HeapType *,void **output);
/* The exact schema of an object (immutable metadata, borrowed). */
int32_t vok_heap_type_of(Vok_Heap *,Vok_Ref,const Vok_HeapType **);
/* VALUE replaces the object's value, as allocate takes it; the old value is
 * dropped. A bad edge leaves the old value. A borrowed object cannot be
 * replaced. */
int32_t vok_heap_replace(Vok_Heap *,Vok_Context *,Vok_Ref,const Vok_HeapType *,const void *);
/* Memory.update: the value moves out to OUTPUT (SIZE bytes) and the object is
 * BUSY until a replace puts a value back, which then drops nothing. */
/* Memory.region: while one runs, a collection keeps its survivors young.
 * Its body runs between enter and leave (a fault leaves too); then, with the
 * result rooted, collect_young frees what it made and did not keep. */
void vok_heap_region_enter(Vok_Heap *);
void vok_heap_region_leave(Vok_Heap *);
int32_t vok_heap_collect_young(Vok_Heap *,Vok_Context *,uint64_t *reclaimed);
uint64_t vok_heap_minor_collections(const Vok_Heap *);
/* allocate for a compiler that dups by type: the object takes VALUE as is.
 * On an error the value is still the caller's to drop. */
int32_t vok_heap_put(Vok_Heap *,Vok_Context *,const Vok_HeapType *,const void *value,Vok_Ref *output);
int32_t vok_heap_swap(Vok_Heap *,Vok_Context *,Vok_Ref,const Vok_HeapType *,const void *value,void *old);
int32_t vok_heap_take(Vok_Heap *,Vok_Ref,const Vok_HeapType *,void *output,uint64_t size);
int32_t vok_heap_lend(Vok_Heap *,Vok_Ref,const Vok_HeapType *,void **payload);
int32_t vok_heap_return(Vok_Heap *,Vok_Ref);
/* Memory.upgrade: the Ref when its object is alive and of TYPE, else 0. A
 * generation is never reused for a slot, so a Weak (always the full 64-bit
 * Ref) never names a later object. */
Vok_Ref vok_heap_upgrade(Vok_Heap *,Vok_Ref,const Vok_HeapType *);
/* The full Ref of a boxed word's 48-bit payload (VOK_VALUE_BOXED), or 0. */
uint64_t vok_heap_expand(Vok_Heap *,uint64_t payload);
int32_t vok_heap_pin(Vok_Heap *,Vok_Ref,int32_t pinning);
void vok_heap_unpin_all(Vok_Heap *);
/* Collections so far: a weak table drops its dead entries when it changes. */
uint64_t vok_heap_collections(Vok_Heap *);
/* A frame of compiler values (each by its layout, Refs nested at any depth)
 * that stay roots until the LIFO pop. Every slot is zero or valid at each
 * safepoint; borrowed payloads are also roots until returned. There is no
 * conservative scan of a C stack or of integer-looking words. */
int32_t vok_heap_push_value_roots(Vok_Heap *,Vok_HeapRoots *,
                                   const Vok_HeapValueRoot *,uint32_t);
int32_t vok_heap_pop_roots(Vok_HeapRoots *);
/* A value outside every frame (a task's closure or result, a queued channel
 * value, a live state binding's Ref) whose Refs stay live while held. Holds
 * are released in any order; the value must stay at its address, valid,
 * until then. A hold blocks heap destruction. */
typedef struct Vok_HeapHold {
    Vok_Heap *heap;
    struct Vok_HeapHold *previous,*next;
    Vok_HeapValueRoot root;
} Vok_HeapHold;
int32_t vok_heap_hold(Vok_Heap *,Vok_HeapHold *,const Vok_ValueLayout *,const void *);
/* Releasing an unheld (zeroed) hold does nothing. */
void vok_heap_release_hold(Vok_HeapHold *);
/* Frees every object no root reaches; their bytes credit CONTEXT's budget. */
int32_t vok_heap_collect(Vok_Heap *,Vok_Context *,uint64_t *reclaimed);
uint64_t vok_heap_live_objects(const Vok_Heap *);
uint64_t vok_heap_live_bytes(const Vok_Heap *);
/* EACH with each live object's type and block bytes, in slot order (Memory.census); it allocates nothing. */
void vok_heap_visit(const Vok_Heap *,void (*each)(void *user,const Vok_HeapType *type,uint64_t bytes),void *user);
void vok_heap_owners(const Vok_Heap *,uint64_t *table,int64_t count);
void vok_heap_visit_fields(const Vok_Heap *,const Vok_HeapType *type,void (*each)(void *user,int64_t field,uint64_t bytes),void *user);
#ifdef __cplusplus
}
#endif
#endif
