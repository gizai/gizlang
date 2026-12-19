// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_SERVICES_V1_H
#define VOK_SERVICES_V1_H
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
typedef struct Vok_Services Vok_Services;
typedef struct Vok_WorldServices Vok_WorldServices;
typedef struct {
    uint32_t resources,borrows,worlds,reserved;
    uint64_t pending;
} Vok_ServiceLimits;
/* A process's (process.c, wasm.c): one World. Pending I/O (timers, reads,
 * writes) and TCP handles share the last limit: a server holds one read per
 * connection and a sleeping task one timer, so it is sized for 64K-connection
 * servers, not 1024. `resources` counts handles (files, sockets, processes).
 * Heap objects have no count of their own: they and their buffers count
 * against the World's memory budget (VOK_MEMORY_LIMIT), as every value does. */
#define VOK_PROCESS_LIMITS {65536,65536,1,0,1u<<20}
typedef struct Vok_ServiceCall {
    Vok_Context context;
    Vok_WorldServices *world;
    struct Vok_ServiceCall *previous;
    Vok_HeapRoots roots;
} Vok_ServiceCall;
VOK_ABI_ASSERT(offsetof(Vok_ServiceCall,context)==0,"service call context ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_ServiceCall,world)==sizeof(Vok_Context),"service call World ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_ServiceCall,previous)==sizeof(Vok_Context)+8,"service call chain ABI mismatch");
VOK_ABI_ASSERT(offsetof(Vok_ServiceCall,roots)==sizeof(Vok_Context)+16,"service call roots ABI mismatch");
VOK_ABI_ASSERT(sizeof(Vok_ServiceCall)==sizeof(Vok_Context)+56,"service call storage ABI mismatch");
enum {VOK_SERVICES_ARGUMENT=-40501,VOK_SERVICES_THREAD=-40502,
      VOK_SERVICES_BUSY=-40503,VOK_SERVICES_LIMIT=-40504,
      VOK_SERVICES_WORLD=-40505,VOK_SERVICES_MEMORY=-40506,
      VOK_SERVICES_UNBOUND=-40507};
enum {VOK_BARRIER_CALL=1,VOK_BARRIER_IO=2,
      VOK_BARRIER_HEAP_LEASE=4,VOK_BARRIER_RESOURCE=8};
typedef struct {
    uint64_t world,active_calls,pending,live_objects,live_bytes;
    uint32_t blockers;
    uint32_t external_effects_reversible; /* always zero; not an effect transaction */
} Vok_ServiceBarrier;
Vok_Services *vok_services_create(Vok_ServiceLimits);
/* Pointer ABI for generated language code: C aggregate argument classification
 * differs across targets. This reuses the same service owner and quota policy. */
Vok_Services *vok_services_create_with_limits(const Vok_ServiceLimits *);
/* BUSY leaves *services unchanged. On successful destruction, including a
 * reported ordinary-resource destructor error, *services becomes NULL. No wait,
 * implicit cancellation, hidden resource migration or external effect rollback. */
int32_t vok_services_destroy(Vok_Services **);
int32_t vok_services_run(Vok_Services *,int32_t wait);
/* Submitted I/O operations whose completion has not been delivered yet. */
uint64_t vok_services_io_pending(Vok_Services *, int standing);
int32_t vok_world_services_create(Vok_Services *,uint64_t epoch,Vok_WorldServices **);
int32_t vok_world_services_retain(Vok_WorldServices *);
/* Consumes one caller reference on success and clears *world. The last release
 * is BUSY with calls, IO, live ordinary resources, precise roots or borrows.
 * It does not cancel or invalidate older Worlds to admit a new one. */
int32_t vok_world_services_release(Vok_WorldServices **);
int32_t vok_world_services_barrier(Vok_WorldServices *,Vok_ServiceBarrier *);
/* Borrowed trusted ABI pointer; the service owner alone destroys this heap. */
Vok_Heap *vok_world_services_heap(Vok_WorldServices *);
/* Resolve only a currently bound native call context; NULL is an unbound or
 * wrong-thread context. Does not retain storage beyond the caller's activation. */
Vok_WorldServices *vok_services_context(Vok_Context *);
/* The heap of the World CONTEXT is the active call of, or NULL: what heap.vok
 * reaches. services.c defines it natively and wasm.c on Wasm. */
Vok_Heap *vok_services_heap(Vok_Context *);
/* The census (Memory.census) of the context's World, TOP rows a part, through SINK, from static storage: what a
 * memory-limit fault report prints after its stack, when the heap ran out (census.c). One caller at a time. */
void vok_memory_census_fault(Vok_Context *,int64_t top,int (*sink)(void *user,const char *bytes,size_t n),void *user);
/* Memory operations bind through that exact context, not a per-language heap.
 * Every operation checks the object's exact schema (Vok_HeapType).
 * Ref load returns an independent immutable value snapshot: nested backing is
 * copied into the caller's buffers before the borrow ends. A later store or
 * collection cannot invalidate its strings/vectors. Refs within the result
 * keep identity and must be rooted by the caller at every safepoint. */
int32_t vok_services_ref_take(Vok_Context *,Vok_Ref,const Vok_HeapType *,void *out,uint64_t size);
int32_t vok_services_ref_lend(Vok_Context *,Vok_Ref,const Vok_HeapType *,void **payload);
int32_t vok_services_ref_return(Vok_Context *,Vok_Ref);
int32_t vok_services_ref_upgrade(Vok_Context *,Vok_Ref,const Vok_HeapType *,Vok_Ref *out);
int64_t vok_memory_collections(int32_t *status,Vok_Context *);
int64_t vok_memory_expand(int32_t *status,Vok_Context *,int64_t payload);
int64_t vok_memory_pin(int32_t *status,Vok_Context *,int64_t reference,int64_t pinning);
/* ref_load and ref_store without the layout walks, for a compiler that dups
 * and drops by type: copy gives the bits (the caller dups them); swap stores
 * an owned value as is and gives the old bits to OLD (the caller drops them;
 * zero after Memory.update's take). */
int64_t vok_memory_region_end(int32_t *status,Vok_Context *);
int64_t vok_memory_minor_collections(int32_t *status,Vok_Context *);
int64_t vok_memory_flat(int32_t *status,Vok_Context *);
void vok_memory_object(int32_t *status,Vok_Context *,int64_t address,int64_t length,Vok_OwnedSlice *out);
void vok_memory_json(int32_t *status,Vok_Context *,int64_t address,int64_t length,Vok_OwnedSlice *out);
int32_t vok_services_ref_put(Vok_Context *,const Vok_HeapType *,const void *value,Vok_Ref *out);
int32_t vok_services_ref_copy(Vok_Context *,Vok_Ref,const Vok_HeapType *,void *out,uint64_t size);
int32_t vok_services_ref_payload(Vok_Context *,Vok_Ref,const Vok_HeapType *,void **out);
int32_t vok_services_ref_swap(Vok_Context *,Vok_Ref,const Vok_HeapType *,const void *value,void *old);
/* Physical identity within one World, not value equality. Both handles are
 * validated even when numerically equal. No allocation or collection. */
int32_t vok_services_ref_same(Vok_Context *,Vok_Ref,Vok_Ref,const Vok_HeapType *,uint32_t *same);
int32_t vok_services_collect(Vok_Context *,uint64_t *reclaimed);
int32_t vok_services_live_objects(Vok_Context *,uint64_t *count);
/* Compiled function frames share the bound call's depth and memory budget. Only
 * their precise roots are pushed; no nested service call, quota reset or new
 * heap is created. Pop on every normal/status-failure return before releasing
 * the enclosing ServiceCall. All intermediate Ref-bearing values need slots,
 * including f() while evaluating g() in h(f(),g()). Push/pop perform no
 * allocation, collection or user callback. This permits a returned value to be
 * copied into an already-registered caller result slot without a safepoint gap.
 * A pop failure is a trusted activation/root-chain invariant violation; compiled
 * code must not return with dangling stack roots. */
int32_t vok_services_roots_push(Vok_Context *,Vok_HeapRoots *,
                                  const Vok_HeapValueRoot *,uint32_t count);
int32_t vok_services_roots_pop(Vok_Context *,Vok_HeapRoots *);
int32_t vok_services_enter(Vok_WorldServices *,Vok_ServiceCall *,
                             const Vok_HeapValueRoot *,uint32_t count);
/* Calls form one LIFO stack even across Worlds. A zero-initialized frame roots
 * all live inline values. Leave pops roots and frees only that call's arena;
 * transferred result roots must already belong to caller/retained host storage. */
int32_t vok_services_leave(Vok_ServiceCall *);
/* An operation another thread completes once with vok_io_signal (io.h). */
int32_t vok_services_signal_open(Vok_WorldServices *,int standing,Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_services_timer(Vok_WorldServices *,uint64_t delay_ms,
                             Vok_IOCallback,void *,Vok_IOOp **);
/* No ambient authority: only the trusted host can grant a directory. All file
 * operations reuse fs.c/resource generations and the same services IO loop. */
int32_t vok_services_fs_grant(Vok_WorldServices *,int32_t root_fd,uint32_t permissions,Vok_FSCap *);
int32_t vok_services_fs_attenuate(Vok_WorldServices *,Vok_FSCap,uint32_t permissions,Vok_FSCap *);
int32_t vok_services_fs_open(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length,uint32_t permissions,Vok_File *);
int32_t vok_services_fs_open_path(Vok_WorldServices *,const char *,uint32_t length,uint32_t permissions,Vok_File *);
int32_t vok_services_fs_read(Vok_WorldServices *,Vok_File,Vok_Buffer *,
                               uint64_t start,uint64_t size,int64_t offset,Vok_IOCallback,void *,Vok_IOOp **);
/* vok_fs_read_now for this World: 0 and the count, or VOK_FS_LATER. */
int32_t vok_services_fs_read_now(Vok_WorldServices *,Vok_File,Vok_Buffer *,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred);
/* vok_fs_read_many_now for this World. */
int32_t vok_services_fs_read_many_now(Vok_WorldServices *,Vok_File,Vok_Buffer *,const int64_t *parts,int64_t count,uint64_t total);
int32_t vok_services_fs_write(Vok_WorldServices *,Vok_File,Vok_Buffer *,
                                uint64_t start,uint64_t size,int64_t offset,Vok_IOCallback,void *,Vok_IOOp **);
/* vok_fs_write_now for this World: 0 and the count, or VOK_FS_LATER. */
int32_t vok_services_fs_write_now(Vok_WorldServices *,Vok_File,Vok_Buffer *,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred);
int32_t vok_services_close(Vok_WorldServices *,Vok_Resource);
int32_t vok_services_fs_remove(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length);
int32_t vok_services_fs_touch(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length);
int32_t vok_services_fs_make(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length);
int32_t vok_services_fs_read_link(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,char target[VOK_FS_PATH_CAPACITY],uint32_t *size);
int32_t vok_services_fs_make_link(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,const char *,uint32_t);
int32_t vok_services_fs_attribute(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,const char *,uint32_t,char value[VOK_FS_ATTRIBUTE_CAPACITY],uint32_t *read);
int32_t vok_services_fs_set_attribute(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,const char *,uint32_t,const char *,uint32_t);
int32_t vok_services_fs_watch(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,int *fd);
int32_t vok_services_fs_watch_add(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,int into,int *wd);
int32_t vok_services_fs_clone_file(Vok_WorldServices *,Vok_FSCap,Vok_FSCap,const char *,uint32_t,const char *,uint32_t,uint32_t,Vok_FSOffload,void *);
int32_t vok_services_fs_info(Vok_WorldServices *,Vok_File,uint64_t *size,int64_t *modified);
int32_t vok_services_fs_lock(Vok_WorldServices *,Vok_File,int32_t *taken);
int32_t vok_services_fs_entries(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length,Vok_Resource *);
int32_t vok_services_fs_entries_read(Vok_WorldServices *,Vok_Resource,uint32_t limit,char **names,size_t *size);
int32_t vok_services_fs_path_info(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length,int64_t out[4]);
int32_t vok_services_fs_file_info(Vok_WorldServices *,Vok_File,int64_t out[4]);
int32_t vok_services_fs_set_mode(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length,uint32_t mode);
int32_t vok_services_fs_rename(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t,const char *,uint32_t);
int32_t vok_services_fs_rename_to(Vok_WorldServices *,Vok_FSCap,Vok_FSCap,const char *,uint32_t,const char *,uint32_t,uint32_t no_replace);
int32_t vok_services_fs_file_mode(Vok_WorldServices *,Vok_File,uint32_t mode);
int32_t vok_services_fs_file_touch(Vok_WorldServices *,Vok_File);
int32_t vok_services_fs_sub(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length,Vok_FSCap *);
int32_t vok_services_fs_temporary(Vok_WorldServices *,Vok_FSCap *,char path[VOK_TEMPORARY_PATH]);
int32_t vok_services_fs_stage(Vok_WorldServices *,Vok_FSCap,const char *,uint32_t length,Vok_File *);
/* fs.c's control operations (sync a file or directory, set a file's length) on the World's loop. */
int32_t vok_services_fs_control(Vok_WorldServices *,Vok_Resource,uint32_t directory,uint32_t kind,int64_t length,
                                  Vok_IOCallback,void *,Vok_IOOp **);
/* TCP, UDP and DNS on the services loop, bound to the World like files: io.h
 * semantics, with each completion counted as the World's pending I/O. */
int32_t vok_services_standard(Vok_WorldServices *,int fd,Vok_TCP **);
int32_t vok_services_work(Vok_WorldServices *,Vok_NativeWork,void *,Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_services_spawn(Vok_WorldServices *,const char *,char **,const char *,char **,
                              const int modes[3],Vok_TCP *pipes[3],const Vok_ProcessGrant *handed,int handed_count,int detached,
                              Vok_IOCallback,void *,Vok_ChildProcess **,int64_t *);
int32_t vok_services_file_grant(Vok_WorldServices *,int fd,uint32_t permissions,Vok_File *);
int32_t vok_services_file_descriptor(Vok_WorldServices *,Vok_File,uint32_t permission,int *);
Vok_TCP *vok_services_tcp_create(Vok_WorldServices *);
int32_t vok_services_tcp_connect(Vok_WorldServices *,Vok_TCP *,const char *address,uint16_t port,
                                   Vok_IOCallback,void *,Vok_IOOp **);
/* shared: other listeners (threads, worker processes) bind the same port and
 * the kernel spreads connections among them (SO_REUSEPORT). */
int32_t vok_services_tcp_listen(Vok_WorldServices *,Vok_TCP *,const char *address,uint16_t port,int32_t shared,int32_t *bound);
int32_t vok_services_tcp_backlog(Vok_WorldServices *,Vok_TCP *,int32_t backlog);
int32_t vok_services_tcp_peer(Vok_WorldServices *,Vok_TCP *,char *text,int32_t length);
/* Unix-domain sockets (System.listenUnix, connectUnix). */
Vok_TCP *vok_services_unix_create(Vok_WorldServices *);
int32_t vok_services_unix_listen(Vok_WorldServices *,Vok_TCP *,const char *path);
int32_t vok_services_unix_connect(Vok_WorldServices *,Vok_TCP *,const char *path,Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_services_unix_open(Vok_WorldServices *,Vok_TCP *,int fd);
int32_t vok_services_unix_descriptor(Vok_WorldServices *,Vok_TCP *,int *fd);
int32_t vok_services_tcp_open(Vok_WorldServices *,Vok_TCP *,int fd);
int32_t vok_services_tcp_descriptor(Vok_WorldServices *,Vok_TCP *,int *fd);
/* A listening socket handed to this process at fd (SpawnOptions.handed). */
int32_t vok_services_tcp_adopt(Vok_WorldServices *,Vok_TCP *,int fd,int32_t *bound);
int32_t vok_services_tcp_accept(Vok_WorldServices *,Vok_TCP *,Vok_TCP **accepted,
                                  Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_services_tcp_read(Vok_WorldServices *,Vok_TCP *,Vok_Buffer *,uint64_t start,uint64_t size,
                                Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_services_tcp_write(Vok_WorldServices *,Vok_TCP *,Vok_Buffer *,uint64_t start,uint64_t size,
                                 Vok_IOCallback,void *,Vok_IOOp **);
int64_t vok_services_tcp_try_write(Vok_WorldServices *,Vok_TCP *,const void *data,uint64_t size);
int32_t vok_services_tcp_stream(Vok_WorldServices *,Vok_TCP *,Vok_TCPAllocate,Vok_TCPDeliver,void *user);
int32_t vok_services_tcp_close(Vok_WorldServices *,Vok_TCP *,Vok_IOCallback,void *);
int32_t vok_services_tcp_shutdown(Vok_WorldServices *,Vok_TCP *);
Vok_UDP *vok_services_udp_create(Vok_WorldServices *);
int32_t vok_services_udp_bind(Vok_WorldServices *,Vok_UDP *,const char *address,uint16_t port,int32_t *bound);
int32_t vok_services_udp_send(Vok_WorldServices *,Vok_UDP *,const char *address,uint16_t port,Vok_Buffer *,
                                uint64_t start,uint64_t size,Vok_IOCallback,void *,Vok_IOOp **);
int64_t vok_services_udp_try_send(Vok_WorldServices *,Vok_UDP *,const char *address,uint16_t port,const void *data,
                                     uint64_t size);
int64_t vok_services_udp_try_receive(Vok_WorldServices *,Vok_UDP *,void *data,uint64_t size,char *sender,
                                        int32_t *sender_port);
int64_t vok_services_udp_option(Vok_WorldServices *,Vok_UDP *,int32_t which,int64_t value);
int32_t vok_services_udp_receive(Vok_WorldServices *,Vok_UDP *,Vok_Buffer *,uint64_t start,uint64_t size,
                                   char *sender,int32_t *sender_port,Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_services_udp_close(Vok_WorldServices *,Vok_UDP *,Vok_IOCallback,void *);
int32_t vok_services_resolve(Vok_WorldServices *,const char *host,char *addresses,
                               Vok_IOCallback,void *,Vok_IOOp **);
#ifdef __cplusplus
}
#endif
#endif
