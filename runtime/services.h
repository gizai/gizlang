// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_SERVICES_V1_H
#define GIZLANG_SERVICES_V1_H
#include "heap.h"
#include "fs.h"
#ifdef __cplusplus
extern "C" {
#endif
/* Shared native SDK platform boundary. The semantic World/Session supplies the
 * epoch and owns definitions/publication/logical object identity. This owner
 * only binds physical storage, calls and IO lifetimes; no second object registry,
 * source checker, scheduler or language-specific IO implementation lives here.
 * All methods except retained cancellation-token methods run on the owner thread.
 * Native pointers are trusted retained host handles, never source values. */
typedef struct Gizlang_Services Gizlang_Services;
typedef struct Gizlang_WorldServices Gizlang_WorldServices;
typedef struct {
    uint32_t resources,borrows,worlds,reserved;
    uint64_t pending;
} Gizlang_ServiceLimits;
/* A process's (process.c, wasm.c): one World. Pending I/O (timers, reads,
 * writes) and TCP handles share the last limit: a server holds one read per
 * connection and a sleeping task one timer, so it is sized for 64K-connection
 * servers, not 1024. `resources` counts handles (files, sockets, processes).
 * Heap objects have no count of their own: they and their buffers count
 * against the World's memory budget (GIZLANG_MEMORY_LIMIT), as every value does. */
#define GIZLANG_PROCESS_LIMITS {65536,65536,1,0,1u<<20}
typedef struct Gizlang_ServiceCall {
    Gizlang_Context context;
    Gizlang_WorldServices *world;
    struct Gizlang_ServiceCall *previous;
    Gizlang_HeapRoots roots;
} Gizlang_ServiceCall;
GIZLANG_ABI_ASSERT(offsetof(Gizlang_ServiceCall,context)==0,"service call context ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_ServiceCall,world)==sizeof(Gizlang_Context),"service call World ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_ServiceCall,previous)==sizeof(Gizlang_Context)+8,"service call chain ABI mismatch");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_ServiceCall,roots)==sizeof(Gizlang_Context)+16,"service call roots ABI mismatch");
GIZLANG_ABI_ASSERT(sizeof(Gizlang_ServiceCall)==sizeof(Gizlang_Context)+56,"service call storage ABI mismatch");
enum {GIZLANG_SERVICES_ARGUMENT=-40501,GIZLANG_SERVICES_THREAD=-40502,
      GIZLANG_SERVICES_BUSY=-40503,GIZLANG_SERVICES_LIMIT=-40504,
      GIZLANG_SERVICES_WORLD=-40505,GIZLANG_SERVICES_MEMORY=-40506,
      GIZLANG_SERVICES_UNBOUND=-40507};
enum {GIZLANG_BARRIER_CALL=1,GIZLANG_BARRIER_IO=2,
      GIZLANG_BARRIER_HEAP_LEASE=4,GIZLANG_BARRIER_RESOURCE=8};
typedef struct {
    uint64_t world,active_calls,pending,live_objects,live_bytes;
    uint32_t blockers;
    uint32_t external_effects_reversible; /* always zero; not an effect transaction */
} Gizlang_ServiceBarrier;
Gizlang_Services *gizlang_services_create(Gizlang_ServiceLimits);
/* Pointer ABI for generated language code: C aggregate argument classification
 * differs across targets. This reuses the same service owner and quota policy. */
Gizlang_Services *gizlang_services_create_with_limits(const Gizlang_ServiceLimits *);
/* BUSY leaves *services unchanged. On successful destruction, including a
 * reported ordinary-resource destructor error, *services becomes NULL. No wait,
 * implicit cancellation, hidden resource migration or external effect rollback. */
int32_t gizlang_services_destroy(Gizlang_Services **);
int32_t gizlang_services_run(Gizlang_Services *,int32_t wait);
/* Submitted I/O operations whose completion has not been delivered yet. */
uint64_t gizlang_services_io_pending(Gizlang_Services *, int standing);
int32_t gizlang_world_services_create(Gizlang_Services *,uint64_t epoch,Gizlang_WorldServices **);
int32_t gizlang_world_services_retain(Gizlang_WorldServices *);
/* Consumes one caller reference on success and clears *world. The last release
 * is BUSY with calls, IO, live ordinary resources, precise roots or borrows.
 * It does not cancel or invalidate older Worlds to admit a new one. */
int32_t gizlang_world_services_release(Gizlang_WorldServices **);
int32_t gizlang_world_services_barrier(Gizlang_WorldServices *,Gizlang_ServiceBarrier *);
/* Borrowed trusted ABI pointer; the service owner alone destroys this heap. */
Gizlang_Heap *gizlang_world_services_heap(Gizlang_WorldServices *);
/* Resolve only a currently bound native call context; NULL is an unbound or
 * wrong-thread context. Does not retain storage beyond the caller's activation. */
Gizlang_WorldServices *gizlang_services_context(Gizlang_Context *);
/* The heap of the World CONTEXT is the active call of, or NULL: what heap.giz
 * reaches. services.c defines it natively and wasm.c on Wasm. */
Gizlang_Heap *gizlang_services_heap(Gizlang_Context *);
/* The census (Memory.census) of the context's World, TOP rows a part, through SINK, from static storage: what a
 * memory-limit fault report prints after its stack, when the heap ran out (census.c). One caller at a time. */
void gizlang_memory_census_fault(Gizlang_Context *,int64_t top,int (*sink)(void *user,const char *bytes,size_t n),void *user);
/* Memory operations bind through that exact context, not a per-language heap.
 * Every operation checks the object's exact schema (Gizlang_HeapType).
 * Ref load returns an independent immutable value snapshot: nested backing is
 * copied into the caller's buffers before the borrow ends. A later store or
 * collection cannot invalidate its strings/vectors. Refs within the result
 * keep identity and must be rooted by the caller at every safepoint. */
int32_t gizlang_services_ref_create(Gizlang_Context *,const Gizlang_HeapType *,const void *,Gizlang_Ref *);
int32_t gizlang_services_ref_load(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,void *out,uint64_t size);
int32_t gizlang_services_ref_take(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,void *out,uint64_t size);
int32_t gizlang_services_ref_lend(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,void **payload);
int32_t gizlang_services_ref_return(Gizlang_Context *,Gizlang_Ref);
int32_t gizlang_services_ref_upgrade(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,Gizlang_Ref *out);
int64_t gizlang_memory_collections(int32_t *status,Gizlang_Context *);
int64_t gizlang_memory_expand(int32_t *status,Gizlang_Context *,int64_t payload);
int64_t gizlang_memory_pin(int32_t *status,Gizlang_Context *,int64_t reference,int64_t pinning);
int32_t gizlang_services_ref_store(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,const void *);
/* ref_load and ref_store without the layout walks, for a compiler that dups
 * and drops by type: copy gives the bits (the caller dups them); swap stores
 * an owned value as is and gives the old bits to OLD (the caller drops them;
 * zero after Memory.update's take). */
int64_t gizlang_memory_region_end(int32_t *status,Gizlang_Context *);
int64_t gizlang_memory_minor_collections(int32_t *status,Gizlang_Context *);
int64_t gizlang_memory_flat(int32_t *status,Gizlang_Context *);
void gizlang_memory_object(int32_t *status,Gizlang_Context *,int64_t address,int64_t length,Gizlang_OwnedSlice *out);
void gizlang_memory_json(int32_t *status,Gizlang_Context *,int64_t address,int64_t length,Gizlang_OwnedSlice *out);
int32_t gizlang_services_ref_put(Gizlang_Context *,const Gizlang_HeapType *,const void *value,Gizlang_Ref *out);
int32_t gizlang_services_ref_copy(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,void *out,uint64_t size);
int32_t gizlang_services_ref_field(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,void *out,uint64_t offset,uint64_t size);
int32_t gizlang_services_ref_swap(Gizlang_Context *,Gizlang_Ref,const Gizlang_HeapType *,const void *value,void *old);
/* Physical identity within one World, not value equality. Both handles are
 * validated even when numerically equal. No allocation or collection. */
int32_t gizlang_services_ref_same(Gizlang_Context *,Gizlang_Ref,Gizlang_Ref,const Gizlang_HeapType *,uint32_t *same);
int32_t gizlang_services_collect(Gizlang_Context *,uint64_t *reclaimed);
int32_t gizlang_services_live_objects(Gizlang_Context *,uint64_t *count);
/* Compiled function frames share the bound call's depth and memory budget. Only
 * their precise roots are pushed; no nested service call, quota reset or new
 * heap is created. Pop on every normal/status-failure return before releasing
 * the enclosing ServiceCall. All intermediate Ref-bearing values need slots,
 * including f() while evaluating g() in h(f(),g()). Push/pop perform no
 * allocation, collection or user callback. This permits a returned value to be
 * copied into an already-registered caller result slot without a safepoint gap.
 * A pop failure is a trusted activation/root-chain invariant violation; compiled
 * code must not return with dangling stack roots. */
int32_t gizlang_services_roots_push(Gizlang_Context *,Gizlang_HeapRoots *,
                                  const Gizlang_HeapValueRoot *,uint32_t count);
int32_t gizlang_services_roots_pop(Gizlang_Context *,Gizlang_HeapRoots *);
int32_t gizlang_services_enter(Gizlang_WorldServices *,Gizlang_ServiceCall *,
                             const Gizlang_HeapValueRoot *,uint32_t count);
/* Calls form one LIFO stack even across Worlds. A zero-initialized frame roots
 * all live inline values. Leave pops roots and frees only that call's arena;
 * transferred result roots must already belong to caller/retained host storage. */
int32_t gizlang_services_leave(Gizlang_ServiceCall *);
/* An operation another thread completes once with gizlang_io_signal (io.h). */
int32_t gizlang_services_signal_open(Gizlang_WorldServices *,int standing,Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_services_timer(Gizlang_WorldServices *,uint64_t delay_ms,
                             Gizlang_IOCallback,void *,Gizlang_IOOp **);
/* No ambient authority: only the trusted host can grant a directory. All file
 * operations reuse fs.c/resource generations and the same services IO loop. */
int32_t gizlang_services_fs_grant(Gizlang_WorldServices *,int32_t root_fd,uint32_t permissions,Gizlang_FSCap *);
int32_t gizlang_services_fs_attenuate(Gizlang_WorldServices *,Gizlang_FSCap,uint32_t permissions,Gizlang_FSCap *);
int32_t gizlang_services_fs_open(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length,uint32_t permissions,Gizlang_File *);
int32_t gizlang_services_fs_open_path(Gizlang_WorldServices *,const char *,uint32_t length,uint32_t permissions,Gizlang_File *);
int32_t gizlang_services_fs_read(Gizlang_WorldServices *,Gizlang_File,Gizlang_Buffer *,
                               uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback,void *,Gizlang_IOOp **);
/* gizlang_fs_read_now for this World: 0 and the count, or GIZLANG_FS_LATER. */
int32_t gizlang_services_fs_read_now(Gizlang_WorldServices *,Gizlang_File,Gizlang_Buffer *,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred);
/* gizlang_fs_read_many_now for this World. */
int32_t gizlang_services_fs_read_many_now(Gizlang_WorldServices *,Gizlang_File,Gizlang_Buffer *,const int64_t *parts,int64_t count,uint64_t total);
int32_t gizlang_services_fs_write(Gizlang_WorldServices *,Gizlang_File,Gizlang_Buffer *,
                                uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback,void *,Gizlang_IOOp **);
/* gizlang_fs_write_now for this World: 0 and the count, or GIZLANG_FS_LATER. */
int32_t gizlang_services_fs_write_now(Gizlang_WorldServices *,Gizlang_File,Gizlang_Buffer *,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred);
int32_t gizlang_services_close(Gizlang_WorldServices *,Gizlang_Resource);
int32_t gizlang_services_fs_remove(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length);
int32_t gizlang_services_fs_touch(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length);
int32_t gizlang_services_fs_make(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length);
int32_t gizlang_services_fs_read_link(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,char target[GIZLANG_FS_PATH_CAPACITY],uint32_t *size);
int32_t gizlang_services_fs_make_link(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,const char *,uint32_t);
int32_t gizlang_services_fs_attribute(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,const char *,uint32_t,char value[GIZLANG_FS_ATTRIBUTE_CAPACITY],uint32_t *read);
int32_t gizlang_services_fs_set_attribute(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,const char *,uint32_t,const char *,uint32_t);
int32_t gizlang_services_fs_watch(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,int *fd);
int32_t gizlang_services_fs_watch_add(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,int into,int *wd);
int32_t gizlang_services_fs_clone_file(Gizlang_WorldServices *,Gizlang_FSCap,Gizlang_FSCap,const char *,uint32_t,const char *,uint32_t,uint32_t,Gizlang_FSOffload,void *);
int32_t gizlang_services_fs_info(Gizlang_WorldServices *,Gizlang_File,uint64_t *size,int64_t *modified);
int32_t gizlang_services_fs_lock(Gizlang_WorldServices *,Gizlang_File,int32_t *taken);
int32_t gizlang_services_fs_entries(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length,Gizlang_Resource *);
int32_t gizlang_services_fs_entries_read(Gizlang_WorldServices *,Gizlang_Resource,uint32_t limit,char **names,size_t *size);
int32_t gizlang_services_fs_path_info(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length,int64_t out[4]);
int32_t gizlang_services_fs_file_info(Gizlang_WorldServices *,Gizlang_File,int64_t out[4]);
int32_t gizlang_services_fs_set_mode(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length,uint32_t mode);
int32_t gizlang_services_fs_rename(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t,const char *,uint32_t);
int32_t gizlang_services_fs_rename_to(Gizlang_WorldServices *,Gizlang_FSCap,Gizlang_FSCap,const char *,uint32_t,const char *,uint32_t,uint32_t no_replace);
int32_t gizlang_services_fs_file_mode(Gizlang_WorldServices *,Gizlang_File,uint32_t mode);
int32_t gizlang_services_fs_file_touch(Gizlang_WorldServices *,Gizlang_File);
int32_t gizlang_services_fs_sub(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length,Gizlang_FSCap *);
int32_t gizlang_services_fs_temporary(Gizlang_WorldServices *,Gizlang_FSCap *,char path[GIZLANG_TEMPORARY_PATH]);
int32_t gizlang_services_fs_stage(Gizlang_WorldServices *,Gizlang_FSCap,const char *,uint32_t length,Gizlang_File *);
/* fs.c's control operations (sync a file or directory, set a file's length) on the World's loop. */
int32_t gizlang_services_fs_control(Gizlang_WorldServices *,Gizlang_Resource,uint32_t directory,uint32_t kind,int64_t length,
                                  Gizlang_IOCallback,void *,Gizlang_IOOp **);
/* TCP, UDP and DNS on the services loop, bound to the World like files: io.h
 * semantics, with each completion counted as the World's pending I/O. */
int32_t gizlang_services_standard(Gizlang_WorldServices *,int fd,Gizlang_TCP **);
int32_t gizlang_services_work(Gizlang_WorldServices *,Gizlang_NativeWork,void *,Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_services_spawn(Gizlang_WorldServices *,const char *,char **,const char *,char **,
                              const int modes[3],Gizlang_TCP *pipes[3],const Gizlang_ProcessGrant *handed,int handed_count,int detached,
                              Gizlang_IOCallback,void *,Gizlang_ChildProcess **,int64_t *);
int32_t gizlang_services_file_grant(Gizlang_WorldServices *,int fd,uint32_t permissions,Gizlang_File *);
int32_t gizlang_services_file_descriptor(Gizlang_WorldServices *,Gizlang_File,uint32_t permission,int *);
Gizlang_TCP *gizlang_services_tcp_create(Gizlang_WorldServices *);
int32_t gizlang_services_tcp_connect(Gizlang_WorldServices *,Gizlang_TCP *,const char *address,uint16_t port,
                                   Gizlang_IOCallback,void *,Gizlang_IOOp **);
/* shared: other listeners (threads, worker processes) bind the same port and
 * the kernel spreads connections among them (SO_REUSEPORT). */
int32_t gizlang_services_tcp_listen(Gizlang_WorldServices *,Gizlang_TCP *,const char *address,uint16_t port,int32_t shared,int32_t *bound);
int32_t gizlang_services_tcp_backlog(Gizlang_WorldServices *,Gizlang_TCP *,int32_t backlog);
int32_t gizlang_services_tcp_peer(Gizlang_WorldServices *,Gizlang_TCP *,char *text,int32_t length);
/* Unix-domain sockets (System.listenUnix, connectUnix). */
Gizlang_TCP *gizlang_services_unix_create(Gizlang_WorldServices *);
int32_t gizlang_services_unix_listen(Gizlang_WorldServices *,Gizlang_TCP *,const char *path);
int32_t gizlang_services_unix_connect(Gizlang_WorldServices *,Gizlang_TCP *,const char *path,Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_services_unix_open(Gizlang_WorldServices *,Gizlang_TCP *,int fd);
int32_t gizlang_services_unix_descriptor(Gizlang_WorldServices *,Gizlang_TCP *,int *fd);
int32_t gizlang_services_tcp_open(Gizlang_WorldServices *,Gizlang_TCP *,int fd);
int32_t gizlang_services_tcp_descriptor(Gizlang_WorldServices *,Gizlang_TCP *,int *fd);
/* A listening socket handed to this process at fd (SpawnOptions.handed). */
int32_t gizlang_services_tcp_adopt(Gizlang_WorldServices *,Gizlang_TCP *,int fd,int32_t *bound);
int32_t gizlang_services_tcp_accept(Gizlang_WorldServices *,Gizlang_TCP *,Gizlang_TCP **accepted,
                                  Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_services_tcp_read(Gizlang_WorldServices *,Gizlang_TCP *,Gizlang_Buffer *,uint64_t start,uint64_t size,
                                Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_services_tcp_write(Gizlang_WorldServices *,Gizlang_TCP *,Gizlang_Buffer *,uint64_t start,uint64_t size,
                                 Gizlang_IOCallback,void *,Gizlang_IOOp **);
int64_t gizlang_services_tcp_try_write(Gizlang_WorldServices *,Gizlang_TCP *,const void *data,uint64_t size);
int32_t gizlang_services_tcp_stream(Gizlang_WorldServices *,Gizlang_TCP *,Gizlang_TCPAllocate,Gizlang_TCPDeliver,void *user);
int32_t gizlang_services_tcp_close(Gizlang_WorldServices *,Gizlang_TCP *,Gizlang_IOCallback,void *);
int32_t gizlang_services_tcp_shutdown(Gizlang_WorldServices *,Gizlang_TCP *);
Gizlang_UDP *gizlang_services_udp_create(Gizlang_WorldServices *);
int32_t gizlang_services_udp_bind(Gizlang_WorldServices *,Gizlang_UDP *,const char *address,uint16_t port,int32_t *bound);
int32_t gizlang_services_udp_send(Gizlang_WorldServices *,Gizlang_UDP *,const char *address,uint16_t port,Gizlang_Buffer *,
                                uint64_t start,uint64_t size,Gizlang_IOCallback,void *,Gizlang_IOOp **);
int64_t gizlang_services_udp_try_send(Gizlang_WorldServices *,Gizlang_UDP *,const char *address,uint16_t port,const void *data,
                                     uint64_t size);
int64_t gizlang_services_udp_try_receive(Gizlang_WorldServices *,Gizlang_UDP *,void *data,uint64_t size,char *sender,
                                        int32_t *sender_port);
int64_t gizlang_services_udp_option(Gizlang_WorldServices *,Gizlang_UDP *,int32_t which,int64_t value);
int32_t gizlang_services_udp_receive(Gizlang_WorldServices *,Gizlang_UDP *,Gizlang_Buffer *,uint64_t start,uint64_t size,
                                   char *sender,int32_t *sender_port,Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_services_udp_close(Gizlang_WorldServices *,Gizlang_UDP *,Gizlang_IOCallback,void *);
int32_t gizlang_services_resolve(Gizlang_WorldServices *,const char *host,char *addresses,
                               Gizlang_IOCallback,void *,Gizlang_IOOp **);
#ifdef __cplusplus
}
#endif
#endif
