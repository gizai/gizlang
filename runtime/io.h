// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_IO_V1_H
#define VOK_IO_V1_H
#include <stdint.h>
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
/* One platform ABI, shared by all native language adapters. Opaque handles are
 * owner-thread objects. They must not be retained after their completion call.
 * Future managed handles use generation IDs rather than exposing these pointers.
 */
typedef struct Vok_IO Vok_IO;
typedef struct Vok_ChildProcess Vok_ChildProcess;
typedef struct Vok_IOOp Vok_IOOp;
typedef struct Vok_Buffer Vok_Buffer;
typedef struct Vok_TCP Vok_TCP;
typedef struct Vok_UDP Vok_UDP;
/* runtime/uring.vok: the file reads, writes and data syncs of an event loop on its own io_uring (io.c). As every entry
 * of the runtime package, each takes a status and a context first; these read neither. A ring is its address, 0 none. */
enum { VOK_RING_READ = 0, VOK_RING_WRITE = 1, VOK_RING_DATASYNC = 2 };
int64_t vok_file_ring(int32_t *status, void *context, int64_t event_fd);
int64_t vok_file_ring_close(int32_t *status, void *context, int64_t ring);
int64_t vok_file_ring_submit(int32_t *status, void *context, int64_t ring, int64_t op, int64_t fd, int64_t data,
                                 int64_t size, int64_t offset, int64_t user);
int64_t vok_file_ring_next(int32_t *status, void *context, int64_t ring, int64_t into);
typedef struct {
    int32_t status;             /* 0 or the exact platform backend error */
    uint32_t cancel_requested;  /* does not imply no side effects */
    int64_t transferred;
    uint64_t world;
} Vok_IOResult;
typedef void (*Vok_IOCallback)(void *, Vok_IOResult);
/* Trusted native work owns immutable/retained state until owner-loop completion.
 * It may not enter a World, touch language refs or invoke a language callback.
 * Cancellation can prevent queued work; running work must settle before release. */
typedef int32_t (*Vok_NativeWork)(void *);
enum { VOK_IO_THREAD=-40001, VOK_IO_BUSY=-40002, VOK_IO_LIMIT=-40003,
       VOK_IO_ARGUMENT=-40004, VOK_IO_MEMORY=-40005,
       VOK_IO_FINISHED=-40006 };
/* Stream transports and child processes on the same owner loop. */
int32_t vok_io_standard(Vok_IO *,uint64_t world,int fd,Vok_TCP **);
/* Outputs on failure still belong to the caller: close any pipes. A non-NULL
 * child completes asynchronously even on exec failure; settle its callback. */
typedef struct { Vok_TCP *listener; int descriptor; } Vok_ProcessGrant;
/* At most this many owned resources handed to one child (SpawnOptions.handed). */
#define VOK_HANDED_MAX 16
int32_t vok_io_spawn(Vok_IO *,uint64_t world,const char *program,char **args,
                       const char *cwd,char **env,const int modes[3],Vok_TCP *pipes[3],
                       const Vok_ProcessGrant *handed,int handed_count,int detached,
                       Vok_IOCallback,void *,Vok_ChildProcess **,int64_t *pid);
int32_t vok_io_process_kill(Vok_ChildProcess *,int signal);
/* The child's id in the profile (0 when nothing records): what a wait for the child names (system.c child_wait). */
uint64_t vok_io_process_profile(Vok_ChildProcess *);
Vok_IO *vok_io_create(uint64_t max_pending);
int32_t vok_io_destroy(Vok_IO *); /* busy until callbacks drained; no hidden wait */
int32_t vok_io_can_destroy(Vok_IO *); /* nonmutating, owner thread */
/* wait != 0 blocks until at least one completion; 0 only polls. */
int32_t vok_io_run(Vok_IO *, int32_t wait);
/* Operations not completed yet; STANDING 0 leaves out standing signals,
 * which wake nothing by themselves (a deadlock check), 1 counts them (a
 * yield that should still deliver a cancel). */
uint64_t vok_io_pending(const Vok_IO *, int standing);
Vok_Buffer *vok_buffer_create(uint64_t size);
/* A buffer over SIZE bytes at DATA that it does not own: the caller keeps them alive and unchanged until every
 * operation on it has completed, as a write it waits for (vok_system_write_at). */
Vok_Buffer *vok_buffer_borrow(void *data, uint64_t size);
void vok_buffer_retain(Vok_Buffer *);
void vok_buffer_release(Vok_Buffer *);
uint64_t vok_buffer_size(const Vok_Buffer *);
/* Trusted C initialization/inspection only. NULL while an I/O lease is active.
 * No Vok source receives an untracked pointer from this interface. */
void *vok_buffer_data(Vok_Buffer *);
/* An operation completed from another thread by vok_io_signal (once). */
int32_t vok_io_signal_open(Vok_IO *, uint64_t world, int standing, Vok_IOCallback, void *, Vok_IOOp **);
void vok_io_signal(Vok_IOOp *);
int32_t vok_io_timer(Vok_IO *, uint64_t delay_ms, uint64_t world,
                      Vok_IOCallback, void *, Vok_IOOp **);
int32_t vok_io_work(Vok_IO *,Vok_NativeWork,void *state,uint64_t world,
                       Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_io_read(Vok_IO *, int32_t fd, Vok_Buffer *, uint64_t start,
                     uint64_t size, int64_t file_offset, uint64_t world,
                     Vok_IOCallback, void *, Vok_IOOp **);
int32_t vok_io_write(Vok_IO *, int32_t fd, Vok_Buffer *, uint64_t start,
                      uint64_t size, int64_t file_offset, uint64_t world,
                      Vok_IOCallback, void *, Vok_IOOp **);
/* Kind 11: fdatasync; kind 12: ftruncate to length. No buffer; cancellable before it starts. */
int32_t vok_io_file_control(Vok_IO *, int32_t fd, uint32_t kind, int64_t length, uint64_t world,
                      Vok_IOCallback, void *, Vok_IOOp **);
/* Numeric-address TCP (vok_io_resolve turns names into addresses). Handles and
 * operations belong to one World and owner thread. Successful submission owns
 * its buffer lease until completion. A read returns some bytes, or zero at EOF.
 * Cancel may run a read callback inline; close always completes asynchronously.
 * TCP write completion reports uv_write_nwritten(), including partial errors.
 * Connecting cancellation uses close; cancel(connect) returns UV_EINVAL.
 * Handle pointers are trusted C ABI values, not source-language references. */
Vok_TCP *vok_tcp_create(Vok_IO *, uint64_t world);
int32_t vok_tcp_connect(Vok_TCP *, const char *address, uint16_t port,
                         uint64_t world, Vok_IOCallback, void *, Vok_IOOp **);
int32_t vok_tcp_read(Vok_TCP *, Vok_Buffer *, uint64_t start, uint64_t size,
                      uint64_t world, Vok_IOCallback, void *, Vok_IOOp **);
int32_t vok_tcp_write(Vok_TCP *, Vok_Buffer *, uint64_t start, uint64_t size,
                       uint64_t world, Vok_IOCallback, void *, Vok_IOOp **);
/* Write what the socket takes now, without queueing: bytes written, or a
 * negative code (UV_EAGAIN when nothing could be written or writes are queued). */
int64_t vok_tcp_try_write(Vok_TCP *, const void *data, uint64_t size, uint64_t world);
int32_t vok_tcp_shutdown(Vok_TCP *, uint64_t world);
/* Continuous reading for servers that parse in C (http.c): whenever data
 * arrives, `allocate` names where it goes and `deliver` gets the count (0 at
 * the end of the stream, negative on error). An empty allocation stops
 * reading until the next call, which also resumes it. A streaming
 * connection counts as pending I/O until it is closed. */
typedef void (*Vok_TCPAllocate)(void *user, char **base, size_t *size);
typedef void (*Vok_TCPDeliver)(void *user, int64_t count);
int32_t vok_tcp_stream(Vok_TCP *, uint64_t world, Vok_TCPAllocate, Vok_TCPDeliver, void *user);
int32_t vok_tcp_close(Vok_TCP *, uint64_t world, Vok_IOCallback, void *);
/* Bind a numeric address (port 0 picks one, reported in *bound) and listen. */
/* Unix-domain sockets (System.listenUnix, connectUnix): TCP handles in every
 * other call (read, write, accept, close). */
Vok_TCP *vok_unix_create(Vok_IO *, uint64_t world);
int32_t vok_unix_listen(Vok_TCP *, const char *path, uint64_t world);
int32_t vok_unix_connect(Vok_TCP *, const char *path, uint64_t world, Vok_IOCallback, void *, Vok_IOOp **);
/* A listening socket handed to this process at fd (SpawnOptions.handed), port in *bound. */
int32_t vok_tcp_adopt(Vok_TCP *, int fd, uint64_t world, int32_t *bound);
int32_t vok_unix_open(Vok_TCP *, int fd, uint64_t world);
int32_t vok_unix_descriptor(Vok_TCP *, uint64_t world, int *fd);
/* A connected TCP socket this process holds at fd (one another thread released), as a stream; and the OS descriptor
 * of a connected TCP or unix-domain socket, which stays the socket's. */
int32_t vok_tcp_open(Vok_TCP *, int fd, uint64_t world);
int32_t vok_tcp_descriptor(Vok_TCP *, uint64_t world, int *fd);
int32_t vok_tcp_listen(Vok_TCP *, const char *address, uint16_t port, int32_t backlog,
                        int32_t shared, uint64_t world, int32_t *bound);
/* Change the kernel's pending-connection bound on an existing listener. */
int32_t vok_tcp_backlog(Vok_TCP *, int32_t backlog, uint64_t world);
int32_t vok_tcp_peer(Vok_TCP *, uint64_t world, char *text, int32_t length);
/* The next connection becomes a new connected handle in *accepted. When one is
 * already waiting the callback runs before this returns and *output is NULL.
 * Cancelling or closing the listener completes it with UV_ECANCELED. */
int32_t vok_tcp_accept(Vok_TCP *, uint64_t world, Vok_TCP **accepted,
                        Vok_IOCallback, void *, Vok_IOOp **);
/* Numeric-address UDP, with TCP's ownership rules. Bind picks a port for port
 * 0 (reported in *bound). A send is one datagram and completes promptly, so
 * it is not cancellable (UV_EINVAL). A receive takes one datagram, truncated
 * to `size`, and writes its sender's numeric address into `sender` (64 bytes,
 * alive until the callback) and port into *sender_port; cancelling or closing
 * completes it with UV_ECANCELED. */
Vok_UDP *vok_udp_create(Vok_IO *, uint64_t world);
int32_t vok_udp_bind(Vok_UDP *, const char *address, uint16_t port, uint64_t world, int32_t *bound);
int32_t vok_udp_send(Vok_UDP *, const char *address, uint16_t port, Vok_Buffer *, uint64_t start,
                      uint64_t size, uint64_t world, Vok_IOCallback, void *, Vok_IOOp **);
/* Send or take a datagram only if the socket can at once: the bytes, or a
 * negative code (UV_EAGAIN when it would wait, or sends are queued). */
int64_t vok_udp_try_send(Vok_UDP *, const char *address, uint16_t port, const void *data, uint64_t size,
                             uint64_t world);
int64_t vok_udp_option(Vok_UDP *, int32_t which, int64_t value, uint64_t world);
int64_t vok_udp_try_receive(Vok_UDP *, void *data, uint64_t size, char *sender, int32_t *sender_port,
                                uint64_t world);
int32_t vok_udp_receive(Vok_UDP *, Vok_Buffer *, uint64_t start, uint64_t size, char *sender,
                         int32_t *sender_port, uint64_t world, Vok_IOCallback, void *, Vok_IOOp **);
int32_t vok_udp_close(Vok_UDP *, uint64_t world, Vok_IOCallback, void *);
/* DNS: up to VOK_RESOLVE_MAX addresses of `host` (NUL-terminated), in
 * the resolver's order, as numeric text in 64-byte slots of `address`
 * (VOK_RESOLVE_MAX * 64 bytes, alive until the callback); the result's
 * `transferred` is how many. */
enum { VOK_RESOLVE_MAX = 8 };
int32_t vok_io_resolve(Vok_IO *, const char *host, uint64_t world, char *address,
                        Vok_IOCallback, void *, Vok_IOOp **);
int32_t vok_io_cancel(Vok_IOOp *);
#ifdef __cplusplus
}
#endif
#endif
