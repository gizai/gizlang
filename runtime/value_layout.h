// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_VALUE_LAYOUT_V1_H
#define VOK_VALUE_LAYOUT_V1_H
#include "runtime.h"
#ifdef __cplusplus
extern "C" {
#endif
/* Immutable compiler-generated ABI metadata, not a second source type system.
 * SCALAR contains no references/storage; REF is an opaque generation handle.
 * BYTES is an OwnedSlice; VECTOR is an OwnedSlice with element stride=size.
 * PRODUCT fields describe inline members. VARIANT uses a checked i64 tag and
 * one field descriptor per case, visiting only that active case's payload.
 * Descriptor/value pointers are trusted native ABI inputs; source code cannot
 * create descriptors or their pointers. CALLABLE owns a counted
 * compiler box whose immutable header identifies code, destruction/sharing
 * callbacks and the precise captured-value layout. All referenced input
 * bytes must remain alive during the call.
 */
typedef struct Vok_ValueLayout Vok_ValueLayout;
typedef struct {size_t offset;const Vok_ValueLayout *layout;} Vok_ValueField;
struct Vok_ValueLayout {
    uint32_t kind;
    uint32_t count;
    size_t size,alignment;
    const Vok_ValueField *fields;
    const Vok_ValueLayout *element;
    size_t tag_offset;
    /* Present when kind's high bit is set: the live executable module's lease cell. */
    void **code_owner;
};
/* runtime/value.vok reads these words at L_FIELDS, L_TAG and L_OWNER (compiler/heaptype.vok emits them): keep the three equal. */
VOK_ABI_ASSERT(sizeof(Vok_ValueLayout)==56&&offsetof(Vok_ValueLayout,fields)==24,"value layout ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_ValueLayout,tag_offset)==40&&offsetof(Vok_ValueLayout,code_owner)==48,"value layout ABI mismatch");
static inline uint32_t vok_value_kind(const Vok_ValueLayout *layout) { return layout->kind & 0x7fffffffu; }
enum {VOK_VALUE_SCALAR=1,VOK_VALUE_REF=2,VOK_VALUE_BYTES=3,
      VOK_VALUE_VECTOR=4,VOK_VALUE_PRODUCT=5,VOK_VALUE_VARIANT=6,
      VOK_VALUE_CALLABLE=7,VOK_VALUE_BOXED=8};
/* A boxed word (Memory.Boxed, a NaN-boxed u64 such as a JS value): boxed when
 * its top 13 bits are set; then bits 48-50 are its tag and the low 48 bits its
 * payload. A tag in the layout's COUNT (a bit set of tags) has a reference
 * payload: the low 32 bits a heap slot, the next 16 bits the low bits of its
 * generation (runtime/heap.c expand). Any other word is a scalar (a double,
 * or a tag such as an array hole whose payload is no reference). */
#define VOK_VALUE_BOXED_SHIFT 48
#define VOK_VALUE_BOXED_PAYLOAD ((1ull<<48)-1)
static inline int vok_value_boxed_reference(uint64_t word,uint32_t tags){
    return (word>>51)==0x1FFFu&&((tags>>((word>>VOK_VALUE_BOXED_SHIFT)&7u))&1u)&&(word&VOK_VALUE_BOXED_PAYLOAD);
}
/* The compiler emits this prefix, followed by the capture value at its target
 * ABI offset. The box is a counted buffer: retain and drop count it, and its
 * last drop calls drop(context, box) for the captures. */
typedef struct {
    void (*code)(void);
    void (*drop)(void *,void *);
    void (*mark)(void *);
    const Vok_ValueLayout *captures;
    uint64_t capture_offset;
} Vok_CallableBox;
enum {VOK_VALUE_ARGUMENT=-40401,VOK_VALUE_LIMIT=-40402,
      VOK_VALUE_TAG=-40403};
/* One more owner of VALUE's buffers, as generated dup gives (no copy): a
 * later write to either copy copies what it changes (copy on write). */
void vok_value_retain(const Vok_ValueLayout *,const void *value);
void *vok_value_code_retain(const Vok_ValueLayout *);
void vok_value_code_release(const Vok_ValueLayout *);
/* VALUE's owner gives it up, as generated drop does: a buffer it held last is
 * freed, crediting CONTEXT's budget (none when NULL). VALUE is zeroed. */
void vok_value_drop(const Vok_ValueLayout *,void *value,Vok_Context *context);
/* A value as one storable buffer: the root, then each slice's bytes, slices
 * holding offsets into the buffer. With buffer NULL it only sets *used to the
 * size needed; a capacity below it fails LIMIT. Refs are copied as handles,
 * meaningless outside the process, so callers store only Ref-free types.
 * Callable code/descriptor addresses cannot be encoded or decoded. */
int32_t vok_value_encode(const Vok_ValueLayout *,const void *value,
                           unsigned char *buffer,uint64_t capacity,uint64_t *used);
/* Back from such a buffer: every slice a new buffer of CONTEXT. An offset or length outside the buffer fails ARGUMENT, with
 * everything allocated freed and destination zeroed. */
int32_t vok_value_decode(const Vok_ValueLayout *,const unsigned char *buffer,uint64_t length,
                           void *destination,Vok_Context *context);
/* A value as words a program reads without its layout (the flat form, runtime/value.vok), in a new buffer owned once;
 * and back from the LENGTH bytes at AT of DATA: OUT is zeroed, then built, or zeroed again on a failure. */
int32_t vok_value_flatten(Vok_Context *,const Vok_ValueLayout *,const void *value,Vok_OwnedSlice *out);
int32_t vok_value_unflatten(Vok_Context *,const Vok_ValueLayout *,const Vok_OwnedSlice *data,int64_t at,int64_t length,void *out);
/* Every active Ref, including nested vectors and variants, to HEAP's edge visit (vok_heap_edge); no conservative
 * stack scan or allocation. A type's compiled walk calls it for a callable's captures and a boxed word. */
int32_t vok_value_trace(const Vok_ValueLayout *,const void *,void *heap);
/* Whether a value of LAYOUT can reach a Ref (or a callable, whose captures
 * can): 0 means a trace of it never visits one. 1 when the layout is invalid. */
int vok_value_may_hold_refs(const Vok_ValueLayout *);
uint64_t vok_value_held(const Vok_ValueLayout *,const void *);
/* A World boundary admits no actual Ref, including erased callable captures.
 * Descriptor faults and nonzero Refs return TASK before any value is shared. */
int32_t vok_value_transfer(const Vok_ValueLayout *,const void *);
#ifdef __cplusplus
}
#endif
#endif
