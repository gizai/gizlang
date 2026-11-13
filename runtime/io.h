// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_IO_V1_H
#define GIZLANG_IO_V1_H
#include <stdint.h>
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
/* One platform ABI, shared by all native language adapters. Opaque handles are
 * owner-thread objects. They must not be retained after their completion call.
 * Future managed handles use generation IDs rather than exposing these pointers.
 */
typedef struct Gizlang_IO Gizlang_IO;
typedef struct Gizlang_ChildProcess Gizlang_ChildProcess;
typedef struct Gizlang_IOOp Gizlang_IOOp;
typedef struct Gizlang_Buffer Gizlang_Buffer;
typedef struct Gizlang_TCP Gizlang_TCP;
typedef struct Gizlang_UDP Gizlang_UDP;
typedef struct Gizlang_Cancel Gizlang_Cancel;
/* runtime/uring.giz: the file reads, writes and data syncs of an event loop on its own io_uring (io.c). As every entry
 * of the runtime package, each takes a status and a context first; these read neither. A ring is its address, 0 none. */
enum { GIZLANG_RING_READ = 0, GIZLANG_RING_WRITE = 1, GIZLANG_RING_DATASYNC = 2 };
int64_t gizlang_file_ring(int32_t *status, void *context, int64_t event_fd);
int64_t gizlang_file_ring_close(int32_t *status, void *context, int64_t ring);
int64_t gizlang_file_ring_submit(int32_t *status, void *context, int64_t ring, int64_t op, int64_t fd, int64_t data,
                                 int64_t size, int64_t offset, int64_t user);
int64_t gizlang_file_ring_next(int32_t *status, void *context, int64_t ring, int64_t into);
typedef struct {
    int32_t status;             /* 0 or the exact platform backend error */
    uint32_t cancel_requested;  /* does not imply no side effects */
    int64_t transferred;
    uint64_t world;
} Gizlang_IOResult;
typedef void (*Gizlang_IOCallback)(void *, Gizlang_IOResult);
/* Trusted native work owns immutable/retained state until owner-loop completion.
 * It may not enter a World, touch language refs or invoke a language callback.
 * Cancellation can prevent queued work; running work must settle before release. */
typedef int32_t (*Gizlang_NativeWork)(void *);
enum { GIZLANG_IO_THREAD=-40001, GIZLANG_IO_BUSY=-40002, GIZLANG_IO_LIMIT=-40003,
       GIZLANG_IO_ARGUMENT=-40004, GIZLANG_IO_MEMORY=-40005,
       GIZLANG_IO_FINISHED=-40006 };
/* Stream transports and child processes on the same owner loop. */
int32_t gizlang_io_standard(Gizlang_IO *,uint64_t world,int fd,Gizlang_TCP **);
/* Outputs on failure still belong to the caller: close any pipes. A non-NULL
 * child completes asynchronously even on exec failure; settle its callback. */
typedef struct { Gizlang_TCP *listener; int descriptor; } Gizlang_ProcessGrant;
/* At most this many owned resources handed to one child (SpawnOptions.handed). */
#define GIZLANG_HANDED_MAX 16
int32_t gizlang_io_spawn(Gizlang_IO *,uint64_t world,const char *program,char **args,
                       const char *cwd,char **env,const int modes[3],Gizlang_TCP *pipes[3],
                       const Gizlang_ProcessGrant *handed,int handed_count,int detached,
                       Gizlang_IOCallback,void *,Gizlang_ChildProcess **,int64_t *pid);
int32_t gizlang_io_process_kill(Gizlang_ChildProcess *,int signal);
/* The child's id in the profile (0 when nothing records): what a wait for the child names (system.c child_wait). */
uint64_t gizlang_io_process_profile(Gizlang_ChildProcess *);
Gizlang_IO *gizlang_io_create(uint64_t max_pending);
int32_t gizlang_io_destroy(Gizlang_IO *); /* busy until callbacks drained; no hidden wait */
int32_t gizlang_io_can_destroy(Gizlang_IO *); /* nonmutating, owner thread */
/* wait != 0 blocks until at least one completion; 0 only polls. */
int32_t gizlang_io_run(Gizlang_IO *, int32_t wait);
/* Operations not completed yet; STANDING 0 leaves out standing signals,
 * which wake nothing by themselves (a deadlock check), 1 counts them (a
 * yield that should still deliver a cancel). */
uint64_t gizlang_io_pending(const Gizlang_IO *, int standing);
Gizlang_Buffer *gizlang_buffer_create(uint64_t size);
/* A buffer over SIZE bytes at DATA that it does not own: the caller keeps them alive and unchanged until every
 * operation on it has completed, as a write it waits for (gizlang_system_write_at). */
Gizlang_Buffer *gizlang_buffer_borrow(void *data, uint64_t size);
void gizlang_buffer_retain(Gizlang_Buffer *);
void gizlang_buffer_release(Gizlang_Buffer *);
uint64_t gizlang_buffer_size(const Gizlang_Buffer *);
/* Trusted C initialization/inspection only. NULL while an I/O lease is active.
 * No Gizlang source receives an untracked pointer from this interface. */
void *gizlang_buffer_data(Gizlang_Buffer *);
/* An operation completed from another thread by gizlang_io_signal (once). */
int32_t gizlang_io_signal_open(Gizlang_IO *, uint64_t world, int standing, Gizlang_IOCallback, void *, Gizlang_IOOp **);
void gizlang_io_signal(Gizlang_IOOp *);
int32_t gizlang_io_timer(Gizlang_IO *, uint64_t delay_ms, uint64_t world,
                      Gizlang_IOCallback, void *, Gizlang_IOOp **);
int32_t gizlang_io_work(Gizlang_IO *,Gizlang_NativeWork,void *state,uint64_t world,
                       Gizlang_IOCallback,void *,Gizlang_IOOp **);
int32_t gizlang_io_read(Gizlang_IO *, int32_t fd, Gizlang_Buffer *, uint64_t start,
                     uint64_t size, int64_t file_offset, uint64_t world,
                     Gizlang_IOCallback, void *, Gizlang_IOOp **);
int32_t gizlang_io_write(Gizlang_IO *, int32_t fd, Gizlang_Buffer *, uint64_t start,
                      uint64_t size, int64_t file_offset, uint64_t world,
                      Gizlang_IOCallback, void *, Gizlang_IOOp **);
/* Kind 11: fdatasync; kind 12: ftruncate to length. No buffer; cancellable before it starts. */
int32_t gizlang_io_file_control(Gizlang_IO *, int32_t fd, uint32_t kind, int64_t length, uint64_t world,
                      Gizlang_IOCallback, void *, Gizlang_IOOp **);
/* Numeric-address TCP (gizlang_io_resolve turns names into addresses). Handles and
 * operations belong to one World and owner thread. Successful submission owns
 * its buffer lease until completion. A read returns some bytes, or zero at EOF.
 * Cancel may run a read callback inline; close always completes asynchronously.
 * TCP write completion reports uv_write_nwritten(), including partial errors.
 * Connecting cancellation uses close; cancel(connect) returns UV_EINVAL.
 * Handle pointers are trusted C ABI values, not source-language references. */
Gizlang_TCP *gizlang_tcp_create(Gizlang_IO *, uint64_t world);
int32_t gizlang_tcp_connect(Gizlang_TCP *, const char *address, uint16_t port,
                         uint64_t world, Gizlang_IOCallback, void *, Gizlang_IOOp **);
int32_t gizlang_tcp_read(Gizlang_TCP *, Gizlang_Buffer *, uint64_t start, uint64_t size,
                      uint64_t world, Gizlang_IOCallback, void *, Gizlang_IOOp **);
int32_t gizlang_tcp_write(Gizlang_TCP *, Gizlang_Buffer *, uint64_t start, uint64_t size,
                       uint64_t world, Gizlang_IOCallback, void *, Gizlang_IOOp **);
/* Write what the socket takes now, without queueing: bytes written, or a
 * negative code (UV_EAGAIN when nothing could be written or writes are queued). */
int64_t gizlang_tcp_try_write(Gizlang_TCP *, const void *data, uint64_t size, uint64_t world);
int32_t gizlang_tcp_shutdown(Gizlang_TCP *, uint64_t world);
/* Continuous reading for servers that parse in C (http.c): whenever data
 * arrives, `allocate` names where it goes and `deliver` gets the count (0 at
 * the end of the stream, negative on error). An empty allocation stops
 * reading until the next call, which also resumes it. A streaming
 * connection counts as pending I/O until it is closed. */
typedef void (*Gizlang_TCPAllocate)(void *user, char **base, size_t *size);
typedef void (*Gizlang_TCPDeliver)(void *user, int64_t count);
int32_t gizlang_tcp_stream(Gizlang_TCP *, uint64_t world, Gizlang_TCPAllocate, Gizlang_TCPDeliver, void *user);
int32_t gizlang_tcp_close(Gizlang_TCP *, uint64_t world, Gizlang_IOCallback, void *);
/* Bind a numeric address (port 0 picks one, reported in *bound) and listen. */
/* Unix-domain sockets (System.listenUnix, connectUnix): TCP handles in every
 * other call (read, write, accept, close). */
Gizlang_TCP *gizlang_unix_create(Gizlang_IO *, uint64_t world);
int32_t gizlang_unix_listen(Gizlang_TCP *, const char *path, uint64_t world);
int32_t gizlang_unix_connect(Gizlang_TCP *, const char *path, uint64_t world, Gizlang_IOCallback, void *, Gizlang_IOOp **);
/* A listening socket handed to this process at fd (SpawnOptions.handed), port in *bound. */
int32_t gizlang_tcp_adopt(Gizlang_TCP *, int fd, uint64_t world, int32_t *bound);
int32_t gizlang_unix_open(Gizlang_TCP *, int fd, uint64_t world);
int32_t gizlang_unix_descriptor(Gizlang_TCP *, uint64_t world, int *fd);
/* A connected TCP socket this process holds at fd (one another thread released), as a stream; and the OS descriptor
 * of a connected TCP or unix-domain socket, which stays the socket's. */
int32_t gizlang_tcp_open(Gizlang_TCP *, int fd, uint64_t world);
int32_t gizlang_tcp_descriptor(Gizlang_TCP *, uint64_t world, int *fd);
int32_t gizlang_tcp_listen(Gizlang_TCP *, const char *address, uint16_t port, int32_t backlog,
                        int32_t shared, uint64_t world, int32_t *bound);
/* Change the kernel's pending-connection bound on an existing listener. */
int32_t gizlang_tcp_backlog(Gizlang_TCP *, int32_t backlog, uint64_t world);
int32_t gizlang_tcp_peer(Gizlang_TCP *, uint64_t world, char *text, int32_t length);
/* The next connection becomes a new connected handle in *accepted. When one is
 * already waiting the callback runs before this returns and *output is NULL.
 * Cancelling or closing the listener completes it with UV_ECANCELED. */
int32_t gizlang_tcp_accept(Gizlang_TCP *, uint64_t world, Gizlang_TCP **accepted,
                        Gizlang_IOCallback, void *, Gizlang_IOOp **);
/* Numeric-address UDP, with TCP's ownership rules. Bind picks a port for port
 * 0 (reported in *bound). A send is one datagram and completes promptly, so
 * it is not cancellable (UV_EINVAL). A receive takes one datagram, truncated
 * to `size`, and writes its sender's numeric address into `sender` (64 bytes,
 * alive until the callback) and port into *sender_port; cancelling or closing
 * completes it with UV_ECANCELED. */
Gizlang_UDP *gizlang_udp_create(Gizlang_IO *, uint64_t world);
int32_t gizlang_udp_bind(Gizlang_UDP *, const char *address, uint16_t port, uint64_t world, int32_t *bound);
int32_t gizlang_udp_send(Gizlang_UDP *, const char *address, uint16_t port, Gizlang_Buffer *, uint64_t start,
                      uint64_t size, uint64_t world, Gizlang_IOCallback, void *, Gizlang_IOOp **);
/* Send or take a datagram only if the socket can at once: the bytes, or a
 * negative code (UV_EAGAIN when it would wait, or sends are queued). */
int64_t gizlang_udp_try_send(Gizlang_UDP *, const char *address, uint16_t port, const void *data, uint64_t size,
                             uint64_t world);
int64_t gizlang_udp_option(Gizlang_UDP *, int32_t which, int64_t value, uint64_t world);
int64_t gizlang_udp_try_receive(Gizlang_UDP *, void *data, uint64_t size, char *sender, int32_t *sender_port,
                                uint64_t world);
int32_t gizlang_udp_receive(Gizlang_UDP *, Gizlang_Buffer *, uint64_t start, uint64_t size, char *sender,
                         int32_t *sender_port, uint64_t world, Gizlang_IOCallback, void *, Gizlang_IOOp **);
int32_t gizlang_udp_close(Gizlang_UDP *, uint64_t world, Gizlang_IOCallback, void *);
/* DNS: up to GIZLANG_RESOLVE_MAX addresses of `host` (NUL-terminated), in
 * the resolver's order, as numeric text in 64-byte slots of `address`
 * (GIZLANG_RESOLVE_MAX * 64 bytes, alive until the callback); the result's
 * `transferred` is how many. */
enum { GIZLANG_RESOLVE_MAX = 8 };
int32_t gizlang_io_resolve(Gizlang_IO *, const char *host, uint64_t world, char *address,
                        Gizlang_IOCallback, void *, Gizlang_IOOp **);
int32_t gizlang_io_cancel(Gizlang_IOOp *);
/* Acquire on the loop thread before completion; unlike an operation pointer,
 * a retained token may cross threads and outlive completion. Retain/release and
 * request are thread-safe. Request is monotonic and queues work on this same
 * loop, never invokes callbacks on the requesting thread. FINISHED means the
 * observed operation already completed. Accepted cancellation may lose a race
 * with successful IO and does not undo effects. Repeated requests coalesce.
 * Connecting operations require explicit TCP close and reject token acquisition.
 * Tokens keep the runtime alive: destroy is BUSY until all tokens are released
 * and the control queue drained. Each caller must own its token reference. */
int32_t gizlang_io_cancel_token(Gizlang_IOOp *,Gizlang_Cancel **);
void gizlang_cancel_retain(Gizlang_Cancel *);
void gizlang_cancel_release(Gizlang_Cancel *);
int32_t gizlang_cancel_request(Gizlang_Cancel *);
#ifdef __cplusplus
}
#endif
#endif
