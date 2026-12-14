// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#define _POSIX_C_SOURCE 200809L
#if defined(__APPLE__)
#define _DARWIN_C_SOURCE // MSG_DONTWAIT; _POSIX_C_SOURCE alone hides it on macOS
#endif
#include "io.h"
#include "memory.h"
#include "replay.h"
#include "process.h"
#include "profile.h"
#include <uv.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <stdio.h>
#include <limits.h>
#include <string.h>
#include <errno.h>
#include <fcntl.h>
#ifdef _WIN32
#include "win32.h"
#else
#include <unistd.h>
#include <pthread.h>
#endif
#ifndef _WIN32
#include <sys/socket.h>
#endif
#if defined(__linux__)
#include <sys/eventfd.h>
#endif
#if UV_VERSION_HEX < 0x013500
#error "Gizlang common I/O requires libuv 1.53+ write cancellation accounting"
#endif

/* Blocking calls (a DNS name, truncate, syncfs, native work, and file calls where the kernel gives no io_uring) run on
 * the process's own pool. libuv's pool started all of its threads at its first call: a server that resolved one name or
 * truncated one file held 64 threads for the rest of its life. This pool starts a thread only when a call finds none
 * idle, and a thread ends after POOL_IDLE_MS without work. It holds up to 64 threads: 4 fsyncs that wait stopped every
 * other file call of libuv's default 4 (16 writers that each fsync: 3,600 IOPS on a mount, then 8,100 with 64). A
 * process whose cgroup allows fewer than 1024 tasks (pids.max; a spawned child reads the cgroup it enters,
 * GIZLANG_CGROUP) keeps 4: a playground run may have 32. */
#define POOL_THREADS 64
#define POOL_IDLE_MS 10000
static int pool_limit(void) {
#if defined(__linux__)
    char path[4400]; const char *child = getenv("GIZLANG_CGROUP");
    if (child) snprintf(path, sizeof(path), "%s/pids.max", child);
    else {
        FILE *own = fopen("/proc/self/cgroup", "r"); char line[4096]; int found = 0;
        if (!own) return POOL_THREADS;
        while (fgets(line, sizeof(line), own)) { if (!strncmp(line, "0::", 3)) { line[strcspn(line, "\n")] = 0; snprintf(path, sizeof(path), "/sys/fs/cgroup%s/pids.max", line + 3); found = 1; break; } }
        fclose(own); if (!found) return POOL_THREADS;
    }
    FILE *limit = fopen(path, "r"); long tasks = -1;
    if (!limit) return POOL_THREADS;
    if (fscanf(limit, "%ld", &tasks) != 1) tasks = -1;
    fclose(limit); return tasks > 0 && tasks < 1024 ? 4 : POOL_THREADS;
#else
    return POOL_THREADS;
#endif
}

struct Gizlang_Buffer {
    _Atomic uint64_t references;
    _Atomic uint64_t readers;
    _Atomic uint32_t writer;
    unsigned char *borrowed;  /* gizlang_buffer_borrow's bytes, which the buffer does not own; else NULL */
    uint64_t size;
    unsigned char bytes[];
};
#define BUFFER_BYTES(b) ((b)->borrowed ? (b)->borrowed : (b)->bytes)
struct Gizlang_IO {
    uv_loop_t loop;
    const void *owner;
    uint64_t pending, max_pending, handles;
    uint64_t standing;       /* pending signals that wake nothing by themselves (gizlang_io_pending leaves them out) */
    uint32_t running;
    uv_async_t cancel_async;
    _Atomic(Gizlang_Cancel *) cancel_head;
    _Atomic uint64_t cancel_tokens;
    uint32_t cancel_initialized;
    /* reclaim_waiting_loops: the handle another thread wakes, set while the loop waits, and the next loop of the list. */
    uv_async_t reclaim_async;
    uint32_t reclaim_initialized;
    _Atomic uint32_t waiting;
    Gizlang_IO *reclaim_next;
    /* File calls on the loop's own io_uring (uring.giz), made at the first one: file_ring_state is 0 untried, 1 ready, -1
     * none (they go to the pool). Its completions signal file_event, which file_poll watches, referenced while calls
     * are in flight. */
    int64_t file_ring;
    int32_t file_ring_state;
    int file_event;
    uint64_t file_inflight;
    uv_poll_t file_poll;
    /* Calls on the pool: pool_async, made at the first one and referenced while calls are in flight, wakes the loop for
     * pool_done, the calls that ended (under pool_lock). */
    uv_async_t pool_async;
    uint32_t pool_initialized;
    uint64_t pool_inflight;
    Gizlang_IOOp *pool_done;
};
struct Gizlang_Cancel {
    _Atomic uint64_t references;
    _Atomic uint32_t requested,completed;
    Gizlang_IO *runtime;
    Gizlang_IOOp *operation; /* exclusively accessed by the loop owner */
    Gizlang_Cancel *next;   /* immutable after the single queue publication */
};
struct Gizlang_TCP {
    Gizlang_IO *runtime;
    union { uv_tcp_t handle; uv_pipe_t pipe; uv_tty_t tty; };
    Gizlang_IOOp *reading, *accepting;
    uint64_t world;
    uint32_t connected, connecting, closing, terminal_read, listening, incoming;
    int32_t backlog;  /* a listener's, for the watch its first accept starts */
    uint32_t polling;  /* uv_listen is in effect: libuv accepts connections eagerly */
    uint32_t unix_socket;  /* a unix-domain socket: the union holds a uv_pipe_t */
    uint32_t watching;  /* uv_read_start is in effect (read_done) */
    uint32_t streaming;  /* gizlang_tcp_stream is in effect */
    Gizlang_TCPAllocate stream_allocate;
    Gizlang_TCPDeliver stream_deliver;
    void *stream_user;
    Gizlang_IOCallback close_callback;
    void *close_user;
    /* The profile's sums of a stream's reads and of its direct writes (gizlang_tcp_try_write) since their first: one
     * event a millisecond, never one a packet. */
    uint64_t profile_read_since,profile_read_bytes,profile_read_count,profile_write_since,profile_write_bytes,profile_write_count;
};
struct Gizlang_UDP {
    Gizlang_IO *runtime;
    uv_udp_t handle;
    Gizlang_IOOp *receiving;
    uint64_t world;
    uint32_t closing, bound;
    Gizlang_IOCallback close_callback;
    void *close_user;
};
struct Gizlang_IOOp {
    Gizlang_IO *runtime;
    Gizlang_Buffer *buffer;
    Gizlang_IOCallback callback;
    void *user;
    uint64_t world;
    uint32_t kind, cancel_requested, finishing, buffer_write, standing;
    uint32_t ringed;         /* a file call on the loop's ring (file_ring_submit): it cannot be cancelled */
    Gizlang_TCP *tcp;
    Gizlang_UDP *udp;
    uint64_t start, size;
    int32_t status;
    int64_t transferred;
    Gizlang_Cancel *cancel;
    Gizlang_NativeWork work; void *work_state;
    Gizlang_TCP **accepted;  /* accept: where the new connection goes */
    char *address;           /* resolve, receive: where the numeric address goes */
    int32_t *port;           /* receive: where the sender's port goes */
    /* The profile (profile.h): its id, the task and span that submitted it, its descriptor, and when it was submitted and
     * when a pool thread started it. */
    uint64_t profile_id,profile_task,profile_parent,profile_start,profile_ran;int32_t profile_fd;
    union {
        struct Gizlang_PoolCall {
            Gizlang_IOOp *next;           /* in the pool's queue, then in its loop's pool_done */
            void (*run)(Gizlang_IOOp *);  /* on a pool thread */
            uint32_t state;               /* POOL_QUEUED, POOL_RUNNING or POOL_DONE, under pool_lock */
            int32_t fd;
            int64_t offset;               /* a read or write's (-1: the file position), a truncate's length */
            char *host;                   /* resolve: a copy of the name */
            struct addrinfo *found;
        } pool;
        uv_timer_t timer; uv_connect_t connect; uv_write_t write; uv_udp_send_t send; uv_async_t signal;
    } request;
};
/* The pool: one queue for the process, served first in, first out. */
enum { POOL_QUEUED=1, POOL_RUNNING, POOL_DONE };
static uv_once_t pool_once=UV_ONCE_INIT;
static uv_mutex_t pool_lock;
static uv_cond_t pool_ready;
static Gizlang_IOOp *pool_head,*pool_tail;
static int pool_threads,pool_idle,pool_queued,pool_most;
static int32_t owner(Gizlang_IO *runtime) {
    if (!runtime) return GIZLANG_IO_ARGUMENT;
    return runtime->owner==gizlang_thread()?0:GIZLANG_IO_THREAD;
}
/* Loops that wait give back what their thread keeps when another thread's request would pass the memory limit (memory.giz
 * reclaim): the pages a thread freed stay its own until it sweeps them, a second after they emptied and only when it next
 * runs. GizDB's forwarding loops that each ended a large query held about a gigabyte that way while the next query, on
 * another loop, faulted (ClickBench at 100M rows, a 2.6 GB limit). */
static uv_once_t reclaim_once = UV_ONCE_INIT;
static uv_mutex_t reclaim_lock;
static Gizlang_IO *reclaim_loops;
static _Atomic uint64_t reclaim_done;
enum { RECLAIM_WAIT_MS = 50 };
static void reclaim_setup(void) { uv_mutex_init(&reclaim_lock); }
static void reclaim_ready(uv_async_t *handle) {
    (void)handle; gizlang_memory_idle(1); atomic_fetch_add_explicit(&reclaim_done, 1, memory_order_release);
}
/* Wakes each loop that waits to give back what its thread keeps (gizlang_memory_idle(1)), and waits until they did, at most
 * RECLAIM_WAIT_MS. memory.giz's reclaim calls it, one thread at a time. */
static void reclaim_waiting_loops(void) {
    uint64_t start = atomic_load_explicit(&reclaim_done, memory_order_acquire), asked = 0;
    uv_mutex_lock(&reclaim_lock);
    for (Gizlang_IO *runtime = reclaim_loops; runtime; runtime = runtime->reclaim_next)
        /* Not the caller's own loop: an allocation in one of its callbacks finds it still waiting, and it cannot answer. */
        if (runtime->owner != gizlang_thread() && atomic_load_explicit(&runtime->waiting, memory_order_acquire)
            && !uv_async_send(&runtime->reclaim_async)) asked++;
    uv_mutex_unlock(&reclaim_lock);
    for (int i = 0; i < RECLAIM_WAIT_MS && atomic_load_explicit(&reclaim_done, memory_order_acquire) - start < asked; i++) uv_sleep(1);
}
/* Before the loop's first wait: its handle, in the list reclaim_waiting_loops wakes. */
static void reclaim_join(Gizlang_IO *runtime) {
    if (runtime->reclaim_initialized) return;
    if (uv_async_init(&runtime->loop, &runtime->reclaim_async, reclaim_ready)) return;
    uv_unref((uv_handle_t *)&runtime->reclaim_async);
    runtime->reclaim_initialized = 1;
    uv_once(&reclaim_once, reclaim_setup);
    uv_mutex_lock(&reclaim_lock);
    runtime->reclaim_next = reclaim_loops; reclaim_loops = runtime;
    gizlang_memory_reclaim_loops = reclaim_waiting_loops;
    uv_mutex_unlock(&reclaim_lock);
}
static void reclaim_leave(Gizlang_IO *runtime) {
    if (!runtime->reclaim_initialized) return;
    uv_mutex_lock(&reclaim_lock);
    for (Gizlang_IO **at = &reclaim_loops; *at; at = &(*at)->reclaim_next) if (*at == runtime) { *at = runtime->reclaim_next; break; }
    uv_mutex_unlock(&reclaim_lock);
    uv_close((uv_handle_t *)&runtime->reclaim_async, NULL); runtime->reclaim_initialized = 0;
}
Gizlang_IO *gizlang_io_create(uint64_t max_pending) {
    if (!max_pending) return NULL;
    Gizlang_IO *runtime=calloc(1,sizeof(*runtime));
    if (!runtime) return NULL;
    if (uv_loop_init(&runtime->loop)) {free(runtime);return NULL;}
    runtime->owner=gizlang_thread();runtime->max_pending=max_pending;
    atomic_init(&runtime->cancel_head,NULL);atomic_init(&runtime->cancel_tokens,0);return runtime;
}
int32_t gizlang_io_can_destroy(Gizlang_IO *runtime) {
    int32_t error=owner(runtime);if(error)return error;
    if(runtime->pending||runtime->running||runtime->handles||
       atomic_load_explicit(&runtime->cancel_tokens,memory_order_acquire))return GIZLANG_IO_BUSY;
    return 0;
}
int32_t gizlang_io_destroy(Gizlang_IO *runtime) {
    int32_t error=gizlang_io_can_destroy(runtime);if(error)return error;
    if(runtime->reclaim_initialized){reclaim_leave(runtime);uv_run(&runtime->loop,UV_RUN_NOWAIT);}
    if(runtime->cancel_initialized){
        uv_close((uv_handle_t *)&runtime->cancel_async,NULL);runtime->cancel_initialized=0;
        /* Only the private control handle remains. Pump its nonblocking close,
         * never wait for IO or run a foreign/user completion during teardown. */
        uv_run(&runtime->loop,UV_RUN_NOWAIT);
    }
    if(runtime->pool_initialized){
        /* No call is pending; the lock waits out a pool thread still inside pool_finish's send. */
        uv_mutex_lock(&pool_lock);uv_mutex_unlock(&pool_lock);
        uv_close((uv_handle_t *)&runtime->pool_async,NULL);runtime->pool_initialized=0;uv_run(&runtime->loop,UV_RUN_NOWAIT);
    }
#if defined(__linux__)
    if(runtime->file_ring){
        uv_close((uv_handle_t *)&runtime->file_poll,NULL);uv_run(&runtime->loop,UV_RUN_NOWAIT);
        int32_t s=0;gizlang_file_ring_close(&s,NULL,runtime->file_ring);close(runtime->file_event);runtime->file_ring=0;
    }
#endif
    error=uv_loop_close(&runtime->loop);if(error)return error;
    free(runtime);return 0;
}
int32_t gizlang_io_run(Gizlang_IO *runtime,int32_t wait) {
    int32_t error=owner(runtime);if(error)return error;
    if(runtime->running)return GIZLANG_IO_BUSY;
    runtime->running=1;
    /* A queued token may outlive the last referenced platform request. Poll
     * the control handle with a temporary reference, without making DEFAULT
     * wait indefinitely for a retained token belonging to a completed call. */
    if(runtime->cancel_initialized){uv_ref((uv_handle_t *)&runtime->cancel_async);uv_run(&runtime->loop,UV_RUN_NOWAIT);uv_unref((uv_handle_t *)&runtime->cancel_async);}
    /* Output printed so far is written before the process waits: a server or a
     * long study logging to a file shows its lines as it goes, while a busy
     * loop of prints stays one buffered write per block. */
    if(wait){fflush(stdout);gizlang_memory_idle(0);reclaim_join(runtime);atomic_store_explicit(&runtime->waiting,1,memory_order_release);}
    /* wait: block until at least one completion, so a scheduler can resume
     * that task while longer operations stay pending. */
    uv_run(&runtime->loop,wait?UV_RUN_ONCE:UV_RUN_NOWAIT);
    atomic_store_explicit(&runtime->waiting,0,memory_order_release);
    if(runtime->cancel_initialized){uv_ref((uv_handle_t *)&runtime->cancel_async);uv_run(&runtime->loop,UV_RUN_NOWAIT);uv_unref((uv_handle_t *)&runtime->cancel_async);}
    int result=uv_loop_alive(&runtime->loop);
    runtime->running=0;return result;
}
uint64_t gizlang_io_pending(const Gizlang_IO *runtime,int standing) {return runtime?runtime->pending-(standing?0:runtime->standing):0;}
Gizlang_Buffer *gizlang_buffer_create(uint64_t size) {
    if(size>SIZE_MAX-sizeof(Gizlang_Buffer))return NULL;
    Gizlang_Buffer *buffer=gizlang_block_alloc(sizeof(*buffer)+size);if(!buffer)return NULL;
    atomic_init(&buffer->references,1);atomic_init(&buffer->readers,0);atomic_init(&buffer->writer,0);buffer->borrowed=NULL;buffer->size=size;return buffer;
}
Gizlang_Buffer *gizlang_buffer_borrow(void *data,uint64_t size) {
    Gizlang_Buffer *buffer=gizlang_block_alloc(sizeof(*buffer));if(!buffer)return NULL;
    atomic_init(&buffer->references,1);atomic_init(&buffer->readers,0);atomic_init(&buffer->writer,0);buffer->borrowed=data;buffer->size=size;return buffer;
}
void gizlang_buffer_retain(Gizlang_Buffer *buffer) {if(buffer)atomic_fetch_add_explicit(&buffer->references,1,memory_order_relaxed);}
void gizlang_buffer_release(Gizlang_Buffer *buffer) {
    if(buffer&&atomic_fetch_sub_explicit(&buffer->references,1,memory_order_seq_cst)==1)gizlang_block_free(buffer,sizeof(*buffer)+(buffer->borrowed?0:buffer->size));
}
uint64_t gizlang_buffer_size(const Gizlang_Buffer *buffer) {return buffer?buffer->size:0;}
void *gizlang_buffer_data(Gizlang_Buffer *buffer) {
    if(!buffer||atomic_load_explicit(&buffer->writer,memory_order_seq_cst)||atomic_load_explicit(&buffer->readers,memory_order_seq_cst))return NULL;
    return BUFFER_BYTES(buffer);
}
static int32_t lease(Gizlang_Buffer *buffer,uint32_t write) {
    if(write){
        uint32_t zero=0;
        if(!atomic_compare_exchange_strong_explicit(&buffer->writer,&zero,1,memory_order_seq_cst,memory_order_seq_cst))return GIZLANG_IO_BUSY;
        if(atomic_load_explicit(&buffer->readers,memory_order_seq_cst)){atomic_store_explicit(&buffer->writer,0,memory_order_seq_cst);return GIZLANG_IO_BUSY;}
    }else{
        if(atomic_load_explicit(&buffer->writer,memory_order_seq_cst))return GIZLANG_IO_BUSY;
        atomic_fetch_add_explicit(&buffer->readers,1,memory_order_seq_cst);
        if(atomic_load_explicit(&buffer->writer,memory_order_seq_cst)){atomic_fetch_sub_explicit(&buffer->readers,1,memory_order_seq_cst);return GIZLANG_IO_BUSY;}
    }
    gizlang_buffer_retain(buffer);return 0;
}
static void unlease(Gizlang_IOOp *operation) {
    if(!operation->buffer)return;
    if(operation->buffer_write)atomic_store_explicit(&operation->buffer->writer,0,memory_order_seq_cst);
    else atomic_fetch_sub_explicit(&operation->buffer->readers,1,memory_order_seq_cst);
    gizlang_buffer_release(operation->buffer);operation->buffer=NULL;
}
/* Operations come from runtime/memory.giz: one per read or write. */
static void release(Gizlang_IOOp *operation) {gizlang_block_free(operation,sizeof(*operation));}
/* The profile's record of each operation (profile.h PROFILE_IO): every call of the loop passes allocate and complete,
 * so these two are the one place I/O is recorded. An operation is submitted by the running task in its span; its
 * completion wakes a task with gizlang_profile_completing set to it, which ties the wake to the I/O. */
static void profile_submit(Gizlang_IOOp *operation){
    operation->profile_fd=-1;
    if(!(operation->profile_id=gizlang_profile_id()))return;
    operation->profile_task=gizlang_profile_task;operation->profile_parent=gizlang_profile_span;
    operation->profile_start=gizlang_profile_ns();gizlang_profile_submitted=operation->profile_id;
}
/* 2048 in an event's kind: the stream is a pipe (a child's output, a Unix socket), not TCP. */
static int64_t profile_piped(Gizlang_TCP *tcp){return tcp&&((uv_handle_t *)&tcp->pipe)->type==UV_NAMED_PIPE?2048:0;}
static int profile_descriptor(Gizlang_TCP *tcp,Gizlang_UDP *udp,int fd){
    uv_os_fd_t descriptor;
    if(tcp&&!uv_fileno((uv_handle_t *)&tcp->handle,&descriptor))return (int)(intptr_t)descriptor;
    if(udp&&!uv_fileno((uv_handle_t *)&udp->handle,&descriptor))return (int)(intptr_t)descriptor;
    return fd;
}
/* A resolve's name: kept by resolved until its completion's record, on the loop's thread. */
static GIZLANG_TLS char profile_host[256];
static void profile_complete(Gizlang_IOOp *operation){
    const uint64_t now=gizlang_profile_ns();
    int fd=profile_descriptor(operation->tcp,operation->udp,operation->profile_fd);
    /* An accept's connection is the new socket's. */
    if(operation->kind==7&&!operation->status&&operation->accepted&&*operation->accepted)fd=profile_descriptor(*operation->accepted,NULL,fd);
    const uint64_t task=gizlang_profile_task;gizlang_profile_task=operation->profile_task;
    /* a: the kind, 256 when the kernel's ring ran it, 512 when a pool thread did (b is then its wait in the queue),
     * 2048 for a pipe. */
    const int64_t how=(int64_t)operation->kind|(operation->ringed?256:0)|(operation->profile_ran?512:0)|profile_piped(operation->tcp);
    const int64_t queued=operation->profile_ran?(int64_t)(operation->profile_ran-operation->profile_start):0;
    const size_t named=operation->kind==8?strlen(profile_host):0;
    gizlang_profile_event(PROFILE_IO,operation->profile_start,now,operation->profile_id,operation->profile_parent,fd,
        operation->transferred,operation->status,how,queued,profile_host,named);
    gizlang_profile_task=task;
    if(operation->kind==6&&!operation->status&&operation->transferred>0)gizlang_profile_sent(fd,(uint64_t)operation->transferred);
    if((operation->kind==4||operation->kind==7)&&!operation->status)gizlang_profile_socket(fd);
}
/* The sums of a stream's reads or direct writes as one event, once a millisecond passed since their first (or at
 * NOW = 0, the close). KIND 5 or 6; 1024 marks a sum. */
static void profile_flow(Gizlang_TCP *tcp,int kind,uint64_t *since,uint64_t *bytes,uint64_t *count,uint64_t added,uint64_t now){
    if(added){if(!*count)*since=now;*bytes+=added;(*count)++;}
    if(!*count||(now&&now-*since<1000000))return;
    const uint64_t end=now?now:gizlang_profile_ns();
    gizlang_profile_event(PROFILE_IO,*since,end,0,gizlang_profile_span,profile_descriptor(tcp,NULL,-1),(int64_t)*bytes,0,
        kind|1024|profile_piped(tcp),(int64_t)*count,NULL,0);
    *bytes=*count=0;
}
static void complete(Gizlang_IOOp *operation) {
    if(operation->profile_id&&gizlang_profile_on)profile_complete(operation);
    const uint64_t completing=gizlang_profile_completing;gizlang_profile_completing=operation->profile_id;
    uint32_t requested=operation->cancel_requested;
    if(operation->cancel){
        Gizlang_Cancel *cancel=operation->cancel;cancel->operation=NULL;
        atomic_store_explicit(&cancel->completed,1,memory_order_release);
        requested|=atomic_load_explicit(&cancel->requested,memory_order_acquire);
        gizlang_cancel_release(cancel);
    }
    Gizlang_IOResult result={operation->status,requested,operation->transferred,operation->world};
    Gizlang_IOCallback callback=operation->callback;void *user=operation->user;
    if(operation->standing)operation->runtime->standing--;
    unlease(operation);operation->runtime->pending--;release(operation);callback(user,result);
    gizlang_profile_completing=completing;
}
static void timer_closed(uv_handle_t *handle) {complete(handle->data);}
static void timer_done(uv_timer_t *timer) {
    Gizlang_IOOp *operation=timer->data;if(operation->finishing)return;
    operation->finishing=1;uv_timer_stop(timer);uv_close((uv_handle_t *)timer,timer_closed);
}
#if defined(__linux__)
/* The ring's completions: the eventfd is read first, so a completion after the last one taken signals it again. */
static void file_ring_ready(uv_poll_t *poll,int status,int events){
    Gizlang_IO *runtime=poll->data;(void)status;(void)events;
    uint64_t count;while(read(runtime->file_event,&count,sizeof(count))<0&&errno==EINTR){}
    int64_t got[2];int32_t s=0;
    while(gizlang_file_ring_next(&s,NULL,runtime->file_ring,(int64_t)(uintptr_t)got)){
        uint64_t user=(uint64_t)got[0];int32_t result=(int32_t)got[1];
        Gizlang_IOOp *operation=(Gizlang_IOOp *)(uintptr_t)user;
        if(result<0)operation->status=result;else operation->transferred=result;
        if(--runtime->file_inflight==0)uv_unref((uv_handle_t *)&runtime->file_poll);
        complete(operation);
    }
}
/* The loop's file ring, made at its first file call; 0 when the kernel gives none. */
static int64_t file_ring(Gizlang_IO *runtime){
    if(runtime->file_ring_state)return runtime->file_ring_state>0?runtime->file_ring:0;
    runtime->file_ring_state=-1;
    int event=eventfd(0,EFD_CLOEXEC|EFD_NONBLOCK);if(event<0)return 0;
    int32_t s=0;int64_t ring=gizlang_file_ring(&s,NULL,event);
    if(!ring||uv_poll_init(&runtime->loop,&runtime->file_poll,event)){gizlang_file_ring_close(&s,NULL,ring);close(event);return 0;}
    runtime->file_poll.data=runtime;runtime->file_ring=ring;runtime->file_event=event;runtime->file_ring_state=1;
    if(uv_poll_start(&runtime->file_poll,UV_READABLE,file_ring_ready)){runtime->file_ring_state=-2;return 0;}
    uv_unref((uv_handle_t *)&runtime->file_poll);return ring;
}
/* OPERATION's call on the loop's ring: 0, or nonzero when it goes to the pool instead. */
static int file_ring_submit(Gizlang_IO *runtime,Gizlang_IOOp *operation,int op,int32_t fd,void *data,unsigned size,int64_t offset){
    int64_t ring=file_ring(runtime);if(!ring)return -1;int32_t s=0;
    if(gizlang_file_ring_submit(&s,NULL,ring,op,fd,(int64_t)(uintptr_t)data,size,offset,(int64_t)(uintptr_t)operation))return -1;
    operation->ringed=1;
    if(runtime->file_inflight++==0)uv_ref((uv_handle_t *)&runtime->file_poll);
    return 0;
}
#else
static int file_ring_submit(Gizlang_IO *runtime,Gizlang_IOOp *operation,int op,int32_t fd,void *data,unsigned size,int64_t offset){
    (void)runtime;(void)operation;(void)op;(void)fd;(void)data;(void)size;(void)offset;return -1;
}
#endif
static Gizlang_IOOp *allocate(Gizlang_IO *runtime,uint64_t world,Gizlang_IOCallback callback,void *user) {
    Gizlang_IOOp *operation=gizlang_block_alloc(sizeof(*operation));if(!operation)return NULL;
    memset(operation,0,sizeof(*operation));
    operation->runtime=runtime;operation->callback=callback;operation->user=user;operation->world=world;
    if(gizlang_profile_on)profile_submit(operation);
    return operation;
}
static int32_t validate(Gizlang_IO *runtime,Gizlang_IOCallback callback,Gizlang_IOOp **output) {
    if(output)*output=NULL;
    int32_t error=owner(runtime);if(error)return error;
    if(!callback||!output)return GIZLANG_IO_ARGUMENT;
    if(runtime->pending>=runtime->max_pending)return GIZLANG_IO_LIMIT;
    return 0;
}
int32_t gizlang_io_timer(Gizlang_IO *runtime,uint64_t delay,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    int32_t error=validate(runtime,callback,output);if(error)return error;
    Gizlang_IOOp *operation=allocate(runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=1;error=uv_timer_init(&runtime->loop,&operation->request.timer);
    if(error){release(operation);return error;}
    operation->request.timer.data=operation;runtime->pending++;
    /* libuv counts from its cached, possibly coarse loop time, which can lag the
     * precise clock of Task.now: add the lag, so no timer ends early on that clock. */
    uv_update_time(&runtime->loop); /* a wait computed from an old loop time would add the task's whole time away from the loop */
    uint64_t precise=uv_hrtime()/1000000,cached=uv_now(&runtime->loop);if(precise>cached)delay+=precise-cached;
    error=uv_timer_start(&operation->request.timer,timer_done,delay,0);
    if(error){/* Initialized handles always need a close completion. */
        operation->status=error;operation->finishing=1;uv_close((uv_handle_t *)&operation->request.timer,timer_closed);
    }
    *output=operation;return 0;
}
#ifndef _WIN32
/* A forked child (live.giz, compiler.giz) has none of the parent's pool threads, and the lock may be held by one of
 * them: the child starts an empty pool, or its first blocking call waits forever. */
static void pool_forked(void){uv_mutex_init(&pool_lock);uv_cond_init(&pool_ready);pool_head=pool_tail=NULL;pool_threads=pool_idle=pool_queued=0;}
#endif
static void pool_setup(void){
    uv_mutex_init(&pool_lock);uv_cond_init(&pool_ready);pool_most=pool_limit();
#ifndef _WIN32
    pthread_atfork(NULL,NULL,pool_forked);
#endif
}
/* Under pool_lock. The send stays under the lock: the loop's owner may destroy the loop once the call completes, and
 * gizlang_io_destroy takes the lock before it closes pool_async. */
static void pool_finish(Gizlang_IOOp *operation){
    Gizlang_IO *runtime=operation->runtime;
    operation->request.pool.state=POOL_DONE;operation->request.pool.next=runtime->pool_done;runtime->pool_done=operation;
    uv_async_send(&runtime->pool_async);
}
static void pool_worker(void *unused){
    (void)unused;gizlang_signal_stack();gizlang_profile_thread();uv_mutex_lock(&pool_lock);
    for(;;){
        if(!pool_head){
            pool_idle++;int waited=uv_cond_timedwait(&pool_ready,&pool_lock,(uint64_t)POOL_IDLE_MS*1000000);pool_idle--;
            if(!pool_head){if(waited==UV_ETIMEDOUT)break;continue;}
        }
        Gizlang_IOOp *operation=pool_head;pool_head=operation->request.pool.next;if(!pool_head)pool_tail=NULL;pool_queued--;
        operation->request.pool.state=POOL_RUNNING;
        if(operation->profile_id)operation->profile_ran=gizlang_profile_ns();
        uv_mutex_unlock(&pool_lock);operation->request.pool.run(operation);uv_mutex_lock(&pool_lock);
        pool_finish(operation);
    }
    pool_threads--;uv_mutex_unlock(&pool_lock);
}
static void resolved(Gizlang_IOOp *operation);
static void pool_drain(uv_async_t *handle){
    Gizlang_IO *runtime=handle->data;
    uv_mutex_lock(&pool_lock);Gizlang_IOOp *done=runtime->pool_done;runtime->pool_done=NULL;uv_mutex_unlock(&pool_lock);
    Gizlang_IOOp *ordered=NULL;
    while(done){Gizlang_IOOp *next=done->request.pool.next;done->request.pool.next=ordered;ordered=done;done=next;}
    while(ordered){
        Gizlang_IOOp *operation=ordered;ordered=operation->request.pool.next;
        if(--runtime->pool_inflight==0)uv_unref((uv_handle_t *)&runtime->pool_async);
        if(operation->kind==8)resolved(operation);
        complete(operation);
    }
}
/* OPERATION runs RUN on a pool thread, then completes on its loop. A thread starts only when no idle one will take the
 * call; when none can start, the call waits for a running one, and fails only when there is none. */
static int32_t pool_submit(Gizlang_IO *runtime,Gizlang_IOOp *operation,void (*run)(Gizlang_IOOp *)){
    uv_once(&pool_once,pool_setup);
    if(!runtime->pool_initialized){
        int32_t error=uv_async_init(&runtime->loop,&runtime->pool_async,pool_drain);if(error)return error;
        runtime->pool_async.data=runtime;uv_unref((uv_handle_t *)&runtime->pool_async);runtime->pool_initialized=1;
    }
    operation->request.pool.run=run;operation->request.pool.state=POOL_QUEUED;operation->request.pool.next=NULL;
    uv_mutex_lock(&pool_lock);
    if(pool_queued>=pool_idle&&pool_threads<pool_most){
        uv_thread_t thread;
        if(!uv_thread_create(&thread,pool_worker,NULL)){uv_thread_detach(&thread);pool_threads++;}
        else if(!pool_threads){uv_mutex_unlock(&pool_lock);return UV_EAGAIN;}
    }
    if(pool_tail)pool_tail->request.pool.next=operation;else pool_head=operation;
    pool_tail=operation;pool_queued++;uv_cond_signal(&pool_ready);
    uv_mutex_unlock(&pool_lock);
    if(runtime->pool_inflight++==0)uv_ref((uv_handle_t *)&runtime->pool_async);
    return 0;
}
/* A queued call completes as cancelled; one that runs cannot be stopped. */
static int32_t pool_cancel(Gizlang_IOOp *operation){
    uv_mutex_lock(&pool_lock);
    if(operation->request.pool.state!=POOL_QUEUED){uv_mutex_unlock(&pool_lock);return UV_EBUSY;}
    Gizlang_IOOp **link=&pool_head,*previous=NULL;
    while(*link!=operation){previous=*link;link=&(*link)->request.pool.next;}
    *link=operation->request.pool.next;if(pool_tail==operation)pool_tail=previous;pool_queued--;
    operation->status=UV_ECANCELED;pool_finish(operation);
    uv_mutex_unlock(&pool_lock);return 0;
}
static void pool_work(Gizlang_IOOp *operation){operation->status=operation->work(operation->work_state);}
/* Kinds 2 and 3 (read, write) where there is no ring, 11 (fdatasync) and 12 (truncate to offset). */
static void pool_file(Gizlang_IOOp *operation){
    const struct Gizlang_PoolCall *call=&operation->request.pool;
    unsigned char *data=operation->buffer?BUFFER_BYTES(operation->buffer)+operation->start:NULL;
    int64_t result;
    do{
        if(operation->kind==2)result=call->offset<0?read(call->fd,data,operation->size):pread(call->fd,data,operation->size,call->offset);
        else if(operation->kind==3)result=call->offset<0?write(call->fd,data,operation->size):pwrite(call->fd,data,operation->size,call->offset);
        else if(operation->kind==11)result=fdatasync(call->fd);
#ifdef _WIN32
        else result=ftruncate64(call->fd,call->offset);
#else
        else result=ftruncate(call->fd,call->offset);
#endif
    }while(result<0&&errno==EINTR);
    if(result<0)operation->status=-errno;else operation->transferred=result;
}
int32_t gizlang_io_work(Gizlang_IO *runtime,Gizlang_NativeWork work,void *state,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    int32_t error=validate(runtime,callback,output);if(error)return error;
    if(!work)return GIZLANG_IO_ARGUMENT;
    Gizlang_IOOp *operation=allocate(runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=13;operation->work=work;operation->work_state=state;
    error=pool_submit(runtime,operation,pool_work);
    if(error){release(operation);return error;}
    runtime->pending++;*output=operation;return 0;
}
/* An operation another thread completes (the end of a Task.thread): pending
 * on this loop until gizlang_io_signal, from any thread, makes its callback
 * run here, once. A STANDING signal (a thread's cancel) is left out of
 * gizlang_io_pending: a task waiting on nothing else is still deadlocked. */
static void signal_closed(uv_handle_t *handle) {complete(handle->data);}
static void signal_done(uv_async_t *async) {
    Gizlang_IOOp *operation=async->data;if(operation->finishing)return;
    operation->finishing=1;uv_close((uv_handle_t *)async,signal_closed);
}
int32_t gizlang_io_signal_open(Gizlang_IO *runtime,uint64_t world,int standing,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    int32_t error=validate(runtime,callback,output);if(error)return error;
    Gizlang_IOOp *operation=allocate(runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=14;error=uv_async_init(&runtime->loop,&operation->request.signal,signal_done);
    if(error){release(operation);return error;}
    operation->request.signal.data=operation;runtime->pending++;
    if(standing){operation->standing=1;runtime->standing++;}
    *output=operation;return 0;
}
/* A signal sent, maybe from another thread: the profile ties the sender's task to the wake its completion brings. */
void gizlang_io_signal(Gizlang_IOOp *operation) {
    if(gizlang_profile_on&&operation->profile_id){
        const uint64_t now=gizlang_profile_ns();
        gizlang_profile_event(PROFILE_TASK_WAKE,now,now,0,gizlang_profile_span,0,0,0,(int64_t)operation->profile_id,1,NULL,0);
    }
    uv_async_send(&operation->request.signal);
}
static int32_t file_submit(Gizlang_IO *runtime,int32_t fd,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output,uint32_t kind) {
    int32_t error=validate(runtime,callback,output);if(error)return error;
    if(fd<0||!buffer||start>buffer->size||size>buffer->size-start||size>UINT_MAX||offset< -1)return GIZLANG_IO_ARGUMENT;
    Gizlang_IOOp *operation=allocate(runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->profile_fd=fd;
    error=lease(buffer,kind==2);if(error){release(operation);return error;}
    operation->buffer=buffer;operation->buffer_write=kind==2;operation->kind=kind;
    if(!file_ring_submit(runtime,operation,kind==2?GIZLANG_RING_READ:GIZLANG_RING_WRITE,fd,BUFFER_BYTES(buffer)+start,(unsigned)size,offset)){
        runtime->pending++;*output=operation;return 0;
    }
    operation->start=start;operation->size=size;operation->request.pool.fd=fd;operation->request.pool.offset=offset;
    error=pool_submit(runtime,operation,pool_file);
    if(error){unlease(operation);release(operation);return error;}
    runtime->pending++;*output=operation;return 0;
}
int32_t gizlang_io_read(Gizlang_IO *runtime,int32_t fd,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    return file_submit(runtime,fd,buffer,start,size,offset,world,callback,user,output,2);
}
int32_t gizlang_io_write(Gizlang_IO *runtime,int32_t fd,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    return file_submit(runtime,fd,buffer,start,size,offset,world,callback,user,output,3);
}
/* Work for kind 15: everything written to the file system that holds fd becomes durable, in one
 * call (syncfs), not one fsync for each file. Without syncfs, sync() flushes every file system. */
#if defined(__linux__)
int syncfs(int); /* glibc declares it only under _GNU_SOURCE */
#endif
static int32_t sync_filesystem(void *state) {
#if defined(__linux__)
    return syncfs((int)(intptr_t)state)<0?-errno:0;
#elif defined(_WIN32)
    /* No call flushes a whole volume without administrator rights; the CRT _commit failed on a directory (EBADF), and
     * win32.c fsync counts a directory's journaled entries as durable. */
    return fsync((int)(intptr_t)state)<0?-errno:0;
#else
    sync();return 0;
#endif
}
/* A file operation without a buffer on the pool, so the calling task suspends instead of the whole thread: 11 makes
 * written data durable (fdatasync, which also covers a changed size; on Windows win32.c fsync, which a directory handle
 * without write access passes), 12 sets the file's length, 15 makes all data written to its file system durable
 * (sync_filesystem). */
int32_t gizlang_io_file_control(Gizlang_IO *runtime,int32_t fd,uint32_t kind,int64_t length,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    int32_t error=validate(runtime,callback,output);if(error)return error;
    if(fd<0||(kind!=11&&kind!=12&&kind!=15)||length<0)return GIZLANG_IO_ARGUMENT;
    Gizlang_IOOp *operation=allocate(runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->profile_fd=fd;
    if(kind==15){operation->kind=13;operation->work=sync_filesystem;operation->work_state=(void *)(intptr_t)fd;error=pool_submit(runtime,operation,pool_work);}
    else if(kind==11&&!file_ring_submit(runtime,operation,GIZLANG_RING_DATASYNC,fd,NULL,0,0)){operation->kind=kind;error=0;}
    else{operation->kind=kind;operation->request.pool.fd=fd;operation->request.pool.offset=length;error=pool_submit(runtime,operation,pool_file);}
    if(error){release(operation);return error;}
    runtime->pending++;*output=operation;return 0;
}
/* A numeric IPv4 or IPv6 address and port as a socket address. */
static int32_t endpoint(const char *address,uint16_t port,struct sockaddr_storage *storage) {
    int32_t error=uv_ip4_addr(address,port,(struct sockaddr_in *)storage);
    return error?uv_ip6_addr(address,port,(struct sockaddr_in6 *)storage):0;
}
/* A socket address as numeric text (64 bytes) and port. */
static int32_t address_name(const struct sockaddr *address,char *name,int32_t *port) {
    if(address->sa_family==AF_INET6){*port=ntohs(((const struct sockaddr_in6 *)address)->sin6_port);return uv_ip6_name((const struct sockaddr_in6 *)address,name,64);}
    *port=ntohs(((const struct sockaddr_in *)address)->sin_port);return uv_ip4_name((const struct sockaddr_in *)address,name,64);
}
static int32_t tcp_owner(Gizlang_TCP *tcp, uint64_t world) {
    if(!tcp)return GIZLANG_IO_ARGUMENT;
    int32_t error=owner(tcp->runtime);if(error)return error;
    if(world!=tcp->world)return GIZLANG_IO_ARGUMENT;
    return tcp->closing?GIZLANG_IO_BUSY:0;
}
Gizlang_TCP *gizlang_tcp_create(Gizlang_IO *runtime,uint64_t world) {
    if(owner(runtime)||runtime->handles>=runtime->max_pending)return NULL;
    Gizlang_TCP *tcp=calloc(1,sizeof(*tcp));if(!tcp)return NULL;
    if(uv_tcp_init(&runtime->loop,&tcp->handle)){free(tcp);return NULL;}
    tcp->runtime=runtime;tcp->world=world;tcp->handle.data=tcp;
    runtime->handles++;return tcp;
}
/* A unix-domain socket (System.listenUnix, connectUnix): a Gizlang_TCP whose
 * handle is a uv_pipe_t, so reads, writes, accept and close are the TCP ones. */
Gizlang_TCP *gizlang_unix_create(Gizlang_IO *runtime,uint64_t world) {
    if(owner(runtime)||runtime->handles>=runtime->max_pending)return NULL;
    Gizlang_TCP *tcp=calloc(1,sizeof(*tcp));if(!tcp)return NULL;
    if(uv_pipe_init(&runtime->loop,&tcp->pipe,0)){free(tcp);return NULL;}
    tcp->runtime=runtime;tcp->world=world;tcp->pipe.data=tcp;tcp->unix_socket=1;
    runtime->handles++;return tcp;
}
/* The OS name of the unix-domain socket PATH. Windows has no socket files: libuv's pipes there are named pipes, so PATH
 * names one (\\.\pipe\gizlang and PATH with separators as '-'), which both ends compute alike. */
static const char *pipe_path(const char *path,char *out,size_t size) {
#ifdef _WIN32
    int n=snprintf(out,size,"\\\\.\\pipe\\gizlang");
    for(const char *c=path;*c&&(size_t)n+1<size;c++)out[n++]=(*c=='/'||*c=='\\'||*c==':')?'-':*c;
    out[n]=0;return out;
#else
    (void)out;(void)size;return path;
#endif
}
/* Whether ADDRESS is a loopback one: 127.0.0.0/8, ::1, or ::ffff:127.0.0.0/104. */
static int loopback_address(const struct sockaddr *address) {
    if(address->sa_family==AF_INET)return ((const unsigned char *)&((const struct sockaddr_in *)address)->sin_addr)[0]==127;
    if(address->sa_family!=AF_INET6)return 0;
    const unsigned char *b=(const unsigned char *)&((const struct sockaddr_in6 *)address)->sin6_addr;
    static const unsigned char mapped[12]={0,0,0,0,0,0,0,0,0,0,0xff,0xff};
    if(!memcmp(b,mapped,12))return b[12]==127;
    for(int i=0;i<15;i++)if(b[i])return 0;
    return b[15]==1;
}
/* A loopback socket's receive buffer is fixed at 4 MiB (the kernel caps it at net.core.rmem_max): a first burst overran
 * the kernel's first buffer (87380 bytes, which 64 KiB loopback segments fill at once), the kernel dropped a packet,
 * and the connection waited 200 ms for its retransmit (RUNTIME-LOOPBACK-FIRST-BURST-STALL). A fixed buffer stops the
 * kernel's tuning, which only a long-distance connection needs, so other addresses keep it. A listener's buffer is
 * its connections' from their start; a connected stream gets it by its peer. */
static void loopback_buffer(Gizlang_TCP *tcp,const struct sockaddr *address) {
    int size=4<<20;
    if(!tcp->unix_socket&&loopback_address(address))(void)uv_recv_buffer_size((uv_handle_t *)&tcp->handle,&size);
}
/* The options of every connected TCP stream: the one owner for both ends (connected, accept_complete), and listenShared
 * and adopted listeners accept through accept_complete. Each write is sent at once (as nginx does on keep-alive
 * connections): a program writes whole messages, and without it a two-write request waits 40 ms for a delayed ACK. */
static void stream_options(Gizlang_TCP *tcp) {
    if(tcp->unix_socket)return;
    uv_tcp_nodelay(&tcp->handle,1);
    struct sockaddr_storage peer;int length=sizeof(peer);
    if(uv_tcp_getpeername(&tcp->handle,(struct sockaddr *)&peer,&length))return;
    if(loopback_address((const struct sockaddr *)&peer)){loopback_buffer(tcp,(struct sockaddr *)&peer);return;}
#ifdef __linux__
    /* A long path (a handshake round trip of 2 ms or more): BBR sets the rate from the path's measured bandwidth and round
     * trip, not from loss, so a long or lossy path keeps its speed (where the host has it; else its default stays). The
     * unsent bytes stay under 128 KiB, so the large buffer that autotuning grows there adds no delay to what the program
     * writes next. A near peer keeps the system's defaults: there loss-based control and fewer wakeups do as well. */
    uv_os_fd_t descriptor;
    uint32_t info[26]={0};socklen_t size=sizeof(info);
    if(!uv_fileno((uv_handle_t *)&tcp->handle,&descriptor)
       &&!getsockopt(descriptor,IPPROTO_TCP,11 /* TCP_INFO */,info,&size)&&size>=72&&info[17] /* tcpi_rtt, microseconds */>=2000){
        int unsent=131072;(void)setsockopt(descriptor,IPPROTO_TCP,25 /* TCP_NOTSENT_LOWAT */,&unsent,sizeof(unsent));
        (void)setsockopt(descriptor,IPPROTO_TCP,13 /* TCP_CONGESTION */,"bbr",3);
    }
#endif
}
static void connected(uv_connect_t *request,int status) {
    Gizlang_IOOp *operation=request->data;Gizlang_TCP *tcp=operation->tcp;
    tcp->connecting=0;tcp->connected=status==0;
    if(tcp->connected)stream_options(tcp);
    operation->status=status;complete(operation);
}
int32_t gizlang_tcp_connect(Gizlang_TCP *tcp,const char *address,uint16_t port,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    if(address){char t[160];int n=snprintf(t,sizeof(t),"%s:%u",address,(unsigned)port);gizlang_inputs_note('c',-1,t,n<0?0:(size_t)n<sizeof(t)?(size_t)n:sizeof(t)-1);}
    if(output)*output=NULL;
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    error=validate(tcp->runtime,callback,output);if(error)return error;
    if(!address||!port||tcp->connected||tcp->connecting)return GIZLANG_IO_ARGUMENT;
    struct sockaddr_storage storage;
    error=endpoint(address,port,&storage);if(error)return error;
    Gizlang_IOOp *operation=allocate(tcp->runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=4;operation->tcp=tcp;operation->request.connect.data=operation;
    error=uv_tcp_connect(&operation->request.connect,&tcp->handle,(const struct sockaddr *)&storage,connected);
    if(error){release(operation);return error;}
    tcp->connecting=1;tcp->runtime->pending++;*output=operation;return 0;
}
int32_t gizlang_unix_connect(Gizlang_TCP *tcp,const char *path,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    if(path)gizlang_inputs_note('u',-1,path,strlen(path));
    if(output)*output=NULL;
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    error=validate(tcp->runtime,callback,output);if(error)return error;
    if(!path||!*path||!tcp->unix_socket||tcp->connected||tcp->connecting)return GIZLANG_IO_ARGUMENT;
    Gizlang_IOOp *operation=allocate(tcp->runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=4;operation->tcp=tcp;operation->request.connect.data=operation;
    char named[256];uv_pipe_connect(&operation->request.connect,&tcp->pipe,pipe_path(path,named,sizeof(named)),connected);
    tcp->connecting=1;tcp->runtime->pending++;*output=operation;return 0;
}
static void read_allocate(uv_handle_t *handle,size_t suggested,uv_buf_t *bytes) {
    (void)suggested;Gizlang_TCP *tcp=handle->data;Gizlang_IOOp *operation=tcp->reading;
    if(tcp->stream_deliver){char *base=NULL;size_t size=0;tcp->stream_allocate(tcp->stream_user,&base,&size);*bytes=uv_buf_init(base,(unsigned int)(size>UINT_MAX?UINT_MAX:size));return;}
    *bytes=operation?uv_buf_init((char *)BUFFER_BYTES(operation->buffer)+operation->start,(unsigned int)operation->size):uv_buf_init(NULL,0);
}
static void read_complete(Gizlang_TCP *tcp,int32_t status,int64_t transferred) {
    Gizlang_IOOp *operation=tcp->reading;
    if(!operation)return;
    tcp->reading=NULL;
    operation->status=status;operation->transferred=transferred;complete(operation);
}
static void read_done(uv_stream_t *stream,ssize_t count,const uv_buf_t *bytes) {
    (void)bytes;Gizlang_TCP *tcp=stream->data;
    if(tcp->stream_deliver){
        if(count==UV_ENOBUFS){uv_read_stop(stream);tcp->watching=0;return;}
        if(!count)return;
        if(count<0){uv_read_stop(stream);tcp->watching=0;tcp->terminal_read=1;tcp->stream_deliver(tcp->stream_user,count==UV_EOF?0:count);return;}
        if(gizlang_profile_on)profile_flow(tcp,5,&tcp->profile_read_since,&tcp->profile_read_bytes,&tcp->profile_read_count,(uint64_t)count,gizlang_profile_ns());
        tcp->stream_deliver(tcp->stream_user,count);return;
    }
    /* Reading stays on between reads, so a connection that answers each
     * request before the next arrives never changes its epoll registration.
     * Data that arrives with no read waiting gets no buffer (UV_ENOBUFS) and
     * stays in the kernel; only then does reading stop. */
    if(count==UV_ENOBUFS&&!tcp->reading){uv_read_stop(stream);tcp->watching=0;return;}
    if(!count)return;
    if(count<0){uv_read_stop(stream);tcp->watching=0;}
    if(count==UV_EOF){tcp->terminal_read=1;read_complete(tcp,0,0);}
    else if(count<0){tcp->terminal_read=1;read_complete(tcp,(int32_t)count,0);}
    else read_complete(tcp,0,count);
}
static void write_done(uv_write_t *request,int status) {
    Gizlang_IOOp *operation=request->data;
    operation->transferred=(int64_t)uv_write_nwritten(request);
    operation->status=status;complete(operation);
}
static int32_t tcp_submit(Gizlang_TCP *tcp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output,uint32_t kind) {
    if(output)*output=NULL;
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    error=validate(tcp->runtime,callback,output);if(error)return error;
    if(!tcp->connected||!buffer||!size||start>buffer->size||size>buffer->size-start||size>UINT_MAX)return GIZLANG_IO_ARGUMENT;
    if(kind==5&&(tcp->reading||tcp->terminal_read))return tcp->terminal_read?UV_EOF:GIZLANG_IO_BUSY;
    Gizlang_IOOp *operation=allocate(tcp->runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=kind;operation->tcp=tcp;operation->start=start;operation->size=size;
    operation->buffer_write=kind==5;
    error=lease(buffer,operation->buffer_write);if(error){release(operation);return error;}
    operation->buffer=buffer;
    if(kind==5){
        tcp->reading=operation;
        if(!tcp->watching){
            error=uv_read_start((uv_stream_t *)&tcp->handle,read_allocate,read_done);
            if(error)tcp->reading=NULL;else tcp->watching=1;
        }
    }else{
        uv_buf_t bytes=uv_buf_init((char *)BUFFER_BYTES(buffer)+start,(unsigned int)size);
        operation->request.write.data=operation;
        error=uv_write(&operation->request.write,(uv_stream_t *)&tcp->handle,&bytes,1,write_done);
    }
    if(error){unlease(operation);release(operation);return error;}
    tcp->runtime->pending++;*output=operation;return 0;
}
int32_t gizlang_tcp_read(Gizlang_TCP *tcp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    return tcp_submit(tcp,buffer,start,size,world,callback,user,output,5);
}
int32_t gizlang_tcp_write(Gizlang_TCP *tcp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    return tcp_submit(tcp,buffer,start,size,world,callback,user,output,6);
}
int32_t gizlang_tcp_stream(Gizlang_TCP *tcp,uint64_t world,Gizlang_TCPAllocate allocate,Gizlang_TCPDeliver deliver,void *user) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!tcp->connected||!allocate||!deliver)return GIZLANG_IO_ARGUMENT;
    if(tcp->reading)return GIZLANG_IO_BUSY;
    if(tcp->terminal_read)return UV_EOF;
    tcp->stream_allocate=allocate;tcp->stream_deliver=deliver;tcp->stream_user=user;
    int was_streaming=tcp->streaming;
    if(!tcp->streaming){tcp->streaming=1;tcp->runtime->pending++;}
    if(!tcp->watching){error=uv_read_start((uv_stream_t *)&tcp->handle,read_allocate,read_done);if(error){if(!was_streaming){tcp->streaming=0;tcp->runtime->pending--;}return error;}tcp->watching=1;}
    return 0;
}
int64_t gizlang_tcp_try_write(Gizlang_TCP *tcp,const void *data,uint64_t size,uint64_t world) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!tcp->connected||size>UINT_MAX||!gizlang_span_ok((uintptr_t)data,(int64_t)size))return GIZLANG_IO_ARGUMENT;
#ifndef _WIN32
    /* Straight to the socket, as uv_try_write does after its checks, unless
     * queued writes must leave first: the one system call and no layers. */
    if (((uv_handle_t *)&tcp->handle)->type != UV_TCP) {
        uv_buf_t bytes=uv_buf_init((char *)data,(unsigned int)size);
        return uv_try_write((uv_stream_t *)&tcp->handle,&bytes,1);
    }
    if(tcp->handle.write_queue_size)return UV_EAGAIN;
    int flags=MSG_DONTWAIT;
#ifdef MSG_NOSIGNAL
    flags|=MSG_NOSIGNAL;
#endif
    ssize_t sent;
    /* process_open ignores SIGPIPE on every Unix host; platforms with a
     * per-send suppression flag use it too. A broken pipe remains an IoError. */
    do sent=send(tcp->handle.io_watcher.fd,data,(size_t)size,flags);while(sent<0&&errno==EINTR);
    if(sent>0&&gizlang_profile_on){
        profile_flow(tcp,6,&tcp->profile_write_since,&tcp->profile_write_bytes,&tcp->profile_write_count,(uint64_t)sent,gizlang_profile_ns());
        gizlang_profile_sent(tcp->handle.io_watcher.fd,(uint64_t)sent);
    }
    return sent>=0?(int64_t)sent:errno==EAGAIN||errno==EWOULDBLOCK?UV_EAGAIN:-errno;
#else
    uv_buf_t bytes=uv_buf_init((char *)data,(unsigned int)size);
    return uv_try_write((uv_stream_t *)&tcp->handle,&bytes,1);
#endif
}
/* Ends the write side (a FIN), as uv_shutdown does once the write queue is empty: the peer reads its end, the
 * reads here go on. UV_EBUSY while queued writes remain; they would be cut short. */
int32_t gizlang_tcp_shutdown(Gizlang_TCP *tcp,uint64_t world) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!tcp->connected)return UV_ENOTCONN;
    if(((uv_stream_t *)&tcp->handle)->write_queue_size)return UV_EBUSY;
#ifndef _WIN32
    uv_os_fd_t fd;error=uv_fileno((uv_handle_t *)&tcp->handle,&fd);if(error)return error;
    /* A pipe is no socket: its write side ends at the close that follows, as libuv's drain lets it. */
    if(shutdown(fd,SHUT_WR)==0||errno==ENOTSOCK)return 0;
    return -errno;
#else
    return UV_ENOSYS;
#endif
}
/* A listener holds at most one connection libuv has announced but not yet
 * accepted (libuv stops watching the socket until it is accepted). With fd >= 0
 * the connection is one this file took from the listener itself (connection_ready). */
static void tcp_closed(uv_handle_t *handle);
static void accept_complete(Gizlang_TCP *tcp,int32_t status,int fd) {
    Gizlang_IOOp *operation=tcp->accepting;if(!operation)return;
    tcp->accepting=NULL;
    if(!status){
        Gizlang_TCP *client=tcp->unix_socket?gizlang_unix_create(tcp->runtime,tcp->world):gizlang_tcp_create(tcp->runtime,tcp->world);
        if(!client)status=GIZLANG_IO_MEMORY;
        else{
            if(fd<0)status=uv_accept((uv_stream_t *)&tcp->handle,(uv_stream_t *)&client->handle);
            else{status=tcp->unix_socket?uv_pipe_open(&client->pipe,fd):uv_tcp_open(&client->handle,fd);if(status)close(fd);}
            if(status){client->closing=1;client->close_callback=NULL;client->runtime->pending++;uv_close((uv_handle_t *)&client->handle,tcp_closed);}
            else{stream_options(client);client->connected=1;*operation->accepted=client;}
        }
        if(fd<0)tcp->incoming=0;
    }
    operation->status=status;complete(operation);
}
/* libuv takes one connection from a listener each loop turn, and a turn under
 * load serves up to a thousand ready connections: new ones waited behind them
 * (50 a second, the backlog full, at 10K busy connections). So, while an
 * accept is waiting again, take up to ACCEPT_BURST more that wait now. */
enum { ACCEPT_BURST = 64 };
static void connection_ready(uv_stream_t *server,int status) {
    Gizlang_TCP *tcp=server->data;
    if(status<0){if(tcp->accepting)accept_complete(tcp,status,-1);return;}
    tcp->incoming=1;if(tcp->accepting)accept_complete(tcp,0,-1);
#ifdef __linux__
    uv_os_fd_t listening;if(uv_fileno((uv_handle_t *)&tcp->handle,&listening))return;
    for(int taken=0;taken<ACCEPT_BURST&&tcp->accepting&&!tcp->incoming;taken++){
        int fd=accept4(listening,NULL,NULL,SOCK_NONBLOCK|SOCK_CLOEXEC);if(fd<0)return;
        accept_complete(tcp,0,fd);
    }
#endif
}
/* Listening on a bound socket, the port in *bound. libuv's watch, which accepts
 * eagerly, starts at the first accept: a listener only handed to children
 * (SpawnOptions.handed) leaves every connection to them. */
static int32_t set_backlog(Gizlang_TCP *tcp,int32_t backlog) {
#ifdef _WIN32
    /* A named pipe has no Winsock backlog. uv_listen starts its pending accepts on the first accept. */
    if(tcp->unix_socket){tcp->backlog=backlog;return 0;}
#endif
    uv_os_fd_t fd;int32_t error=uv_fileno((uv_handle_t *)&tcp->handle,&fd);if(error)return error;
#ifdef _WIN32
    if(listen((SOCKET)fd,backlog))return uv_translate_sys_error(WSAGetLastError());
#else
    if(listen(fd,backlog))return uv_translate_sys_error(errno);
#endif
    tcp->backlog=backlog;return 0;
}
static int32_t start_listening(Gizlang_TCP *tcp,int32_t backlog,int32_t *bound) {
    /* Only uv_tcp_t has delayed_error. On Windows that field overlaps a pipe handle. */
    int32_t error=tcp->unix_socket?0:tcp->handle.delayed_error;if(error)return error;
    error=set_backlog(tcp,backlog);if(error)return error;
    if(!tcp->unix_socket){  /* a unix socket has its path, no port */
        struct sockaddr_storage name;int length=sizeof(name);
        error=uv_tcp_getsockname(&tcp->handle,(struct sockaddr *)&name,&length);if(error)return error;
        /* A handed listener (gizlang_tcp_adopt) may be a unix socket: no port. */
        if(name.ss_family==AF_UNIX)*bound=0;
        else{char text[64];error=address_name((struct sockaddr *)&name,text,bound);if(error)return error;}
        if(name.ss_family!=AF_UNIX)loopback_buffer(tcp,(struct sockaddr *)&name);
    }
    tcp->listening=1;return 0;
}
/* The address of a connected peer as text; a unix socket has none (empty). */
int32_t gizlang_tcp_peer(Gizlang_TCP *tcp,uint64_t world,char *text,int32_t length) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(length<1||!gizlang_span_ok((uintptr_t)text,length))return GIZLANG_IO_ARGUMENT;
    text[0]=0;if(tcp->unix_socket)return 0;
    struct sockaddr_storage name;int size=sizeof(name);
    error=uv_tcp_getpeername(&tcp->handle,(struct sockaddr *)&name,&size);if(error)return error;
    int32_t port;char found[64];error=address_name((struct sockaddr *)&name,found,&port);if(error)return error;
    if((int32_t)strlen(found)>=length)return GIZLANG_IO_ARGUMENT;
    strcpy(text,found);return 0;
}
int32_t gizlang_tcp_backlog(Gizlang_TCP *tcp,int32_t backlog,uint64_t world) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(backlog<1||!tcp->listening)return GIZLANG_IO_ARGUMENT;
    return set_backlog(tcp,backlog);
}
int32_t gizlang_tcp_listen(Gizlang_TCP *tcp,const char *address,uint16_t port,int32_t backlog,int32_t shared,uint64_t world,int32_t *bound) {
    if(bound)*bound=0;
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!address||!bound||backlog<1||tcp->connected||tcp->connecting||tcp->listening)return GIZLANG_IO_ARGUMENT;
    struct sockaddr_storage storage;
    error=endpoint(address,port,&storage);if(error)return error;
    /* Shared listeners (System.listenShared, one per Task.thread) and worker
     * processes (GIZLANG_WORKERS, process.c) each listen on the same
     * port and the kernel spreads connections among them. */
    unsigned flags=shared||getenv("GIZLANG_WORKER")?UV_TCP_REUSEPORT:0;
#if defined(__APPLE__)
    /* libuv has no UV_TCP_REUSEPORT on macOS: the socket gets SO_REUSEPORT before its bind here. Darwin gives a
     * port's new connections to one of its listeners, not spread among them. */
    if(flags){
        int fd=socket(storage.ss_family,SOCK_STREAM,0);if(fd<0)return -errno;
        int on=1;socklen_t size=storage.ss_family==AF_INET6?sizeof(struct sockaddr_in6):sizeof(struct sockaddr_in);
        if(fcntl(fd,F_SETFD,FD_CLOEXEC)||setsockopt(fd,SOL_SOCKET,SO_REUSEADDR,&on,sizeof on)
            ||setsockopt(fd,SOL_SOCKET,SO_REUSEPORT,&on,sizeof on)||bind(fd,(struct sockaddr *)&storage,size)){
            error=-errno;close(fd);return error;
        }
        error=uv_tcp_open(&tcp->handle,fd);if(error){close(fd);return error;}
        flags=0;
    } else
#elif defined(_WIN32)
    /* libuv refuses UV_TCP_REUSEPORT on Windows (UV_ENOTSUP): SO_REUSEADDR lets this user's listeners share the port.
     * Windows gives a port's new connections to one of them, as Darwin does. */
    if(flags){
        SOCKET s=socket(storage.ss_family,SOCK_STREAM,IPPROTO_TCP);
        if(s==INVALID_SOCKET)return uv_translate_sys_error(WSAGetLastError());
        BOOL on=TRUE;int size=storage.ss_family==AF_INET6?sizeof(struct sockaddr_in6):sizeof(struct sockaddr_in);
        if(!SetHandleInformation((HANDLE)s,HANDLE_FLAG_INHERIT,0)
            ||setsockopt(s,SOL_SOCKET,SO_REUSEADDR,(const char *)&on,sizeof on)||bind(s,(struct sockaddr *)&storage,size)){
            error=uv_translate_sys_error(WSAGetLastError());closesocket(s);return error;
        }
        error=uv_tcp_open(&tcp->handle,(uv_os_sock_t)s);if(error){closesocket(s);return error;}
        flags=0;
    } else
#endif
    error=uv_tcp_bind(&tcp->handle,(const struct sockaddr *)&storage,flags);if(error)return error;
    error=start_listening(tcp,backlog,bound);
    if(!error){char t[16];int n=snprintf(t,sizeof(t),"%d",(int)*bound);gizlang_inputs_note('b',-1,t,(size_t)n);}
    return error;
}
/* Listening at PATH, a unix-domain socket the caller removes when done. */
int32_t gizlang_unix_listen(Gizlang_TCP *tcp,const char *path,uint64_t world) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!path||!*path||!tcp->unix_socket||tcp->connected||tcp->connecting||tcp->listening)return GIZLANG_IO_ARGUMENT;
    char named[256];error=uv_pipe_bind(&tcp->pipe,pipe_path(path,named,sizeof(named)));if(error)return error;
    gizlang_inputs_note('w',-1,path,strlen(path));
    int32_t none=0;return start_listening(tcp,SOMAXCONN,&none);
}
/* A listening socket this process was handed at FD (a parent's Listener,
 * SpawnOptions.handed): it keeps the parent's address and network. */
int32_t gizlang_tcp_adopt(Gizlang_TCP *tcp,int fd,uint64_t world,int32_t *bound) {
    if(bound)*bound=0;
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!bound||tcp->connected||tcp->connecting||tcp->listening)return GIZLANG_IO_ARGUMENT;
    error=uv_tcp_open(&tcp->handle,fd);if(error)return error;
    return start_listening(tcp,SOMAXCONN,bound);
}
/* A connected unix-domain socket this process already holds (one end of a
 * socketpair), as a stream. */
int32_t gizlang_unix_open(Gizlang_TCP *tcp,int fd,uint64_t world) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!tcp->unix_socket||tcp->connected||tcp->connecting||tcp->listening)return GIZLANG_IO_ARGUMENT;
    error=uv_pipe_open(&tcp->pipe,fd);if(error)return error;
    tcp->connected=1;return 0;
}
/* The OS descriptor of a connected unix-domain socket, which stays this socket's: a child inherits it (SpawnOptions). */
int32_t gizlang_unix_descriptor(Gizlang_TCP *tcp,uint64_t world,int *fd) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    /* A unix socket, or an imported socket or pipe (gizlang_io_standard: a uv pipe without the flag), has a descriptor. */
    if((!tcp->unix_socket&&((uv_handle_t *)&tcp->pipe)->type!=UV_NAMED_PIPE)||!tcp->connected)return GIZLANG_IO_ARGUMENT;
#ifdef _WIN32
    /* The CRT descriptor the pipe was opened from (a stream pair's end, gizlang_system_stream_pair), which libuv keeps. */
    *fd=((uv_handle_t *)&tcp->pipe)->u.fd;return *fd>=0?0:UV_EBADF;
#else
    uv_os_fd_t descriptor;error=uv_fileno((uv_handle_t *)&tcp->pipe,&descriptor);if(error)return error;
    *fd=descriptor;return 0;
#endif
}
/* A connected TCP socket this process already holds (one another thread released, gizlang_system_release), as a
 * stream. */
int32_t gizlang_tcp_open(Gizlang_TCP *tcp,int fd,uint64_t world) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(tcp->unix_socket||tcp->connected||tcp->connecting||tcp->listening)return GIZLANG_IO_ARGUMENT;
#ifdef _WIN32
    (void)fd;return UV_ENOSYS;
#else
    error=uv_tcp_open(&tcp->handle,fd);if(error)return error;
    stream_options(tcp);tcp->connected=1;return 0;
#endif
}
/* The OS descriptor of a connected TCP or unix-domain socket, which stays this socket's. */
int32_t gizlang_tcp_descriptor(Gizlang_TCP *tcp,uint64_t world,int *fd) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!tcp->connected)return GIZLANG_IO_ARGUMENT;
    uv_os_fd_t descriptor;error=uv_fileno((uv_handle_t *)&tcp->handle,&descriptor);if(error)return error;
#ifdef _WIN32
    /* A TCP handle's SOCKET: gizlang_system_peer_closed reads it with winsock. */
    if(tcp->unix_socket)return UV_ENOSYS;
    *fd=(int)(intptr_t)descriptor;return 0;
#else
    *fd=descriptor;return 0;
#endif
}
static int32_t udp_owner(Gizlang_UDP *udp,uint64_t world) {
    if(!udp)return GIZLANG_IO_ARGUMENT;
    int32_t error=owner(udp->runtime);if(error)return error;
    if(world!=udp->world)return GIZLANG_IO_ARGUMENT;
    return udp->closing?GIZLANG_IO_BUSY:0;
}
Gizlang_UDP *gizlang_udp_create(Gizlang_IO *runtime,uint64_t world) {
    if(owner(runtime)||runtime->handles>=runtime->max_pending)return NULL;
    Gizlang_UDP *udp=calloc(1,sizeof(*udp));if(!udp)return NULL;
    if(uv_udp_init(&runtime->loop,&udp->handle)){free(udp);return NULL;}
    udp->runtime=runtime;udp->world=world;udp->handle.data=udp;
    runtime->handles++;return udp;
}
int32_t gizlang_udp_bind(Gizlang_UDP *udp,const char *address,uint16_t port,uint64_t world,int32_t *bound) {
    if(bound)*bound=0;
    int32_t error=udp_owner(udp,world);if(error)return error;
    if(!address||!bound||udp->bound)return GIZLANG_IO_ARGUMENT;
    struct sockaddr_storage storage;
    error=endpoint(address,port,&storage);if(error)return error;
    error=uv_udp_bind(&udp->handle,(const struct sockaddr *)&storage,0);if(error)return error;
    struct sockaddr_storage name;int length=sizeof(name);
    error=uv_udp_getsockname(&udp->handle,(struct sockaddr *)&name,&length);if(error)return error;
    char text[64];error=address_name((struct sockaddr *)&name,text,bound);if(error)return error;
    {char t[16];int n=snprintf(t,sizeof(t),"%d",(int)*bound);gizlang_inputs_note('b',-1,t,(size_t)n);}
    udp->bound=1;return 0;
}
static void sent(uv_udp_send_t *request,int status) {
    Gizlang_IOOp *operation=request->data;
    operation->status=status;operation->transferred=status?0:(int64_t)operation->size;complete(operation);
}
int32_t gizlang_udp_send(Gizlang_UDP *udp,const char *address,uint16_t port,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    if(address){char t[160];int n=snprintf(t,sizeof(t),"%s:%u",address,(unsigned)port);gizlang_inputs_note('c',-1,t,n<0?0:(size_t)n<sizeof(t)?(size_t)n:sizeof(t)-1);}
    if(output)*output=NULL;
    int32_t error=udp_owner(udp,world);if(error)return error;
    error=validate(udp->runtime,callback,output);if(error)return error;
    if(!address||!port||!buffer||start>buffer->size||size>buffer->size-start||size>UINT_MAX)return GIZLANG_IO_ARGUMENT;
    struct sockaddr_storage storage;
    error=endpoint(address,port,&storage);if(error)return error;
    Gizlang_IOOp *operation=allocate(udp->runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=9;operation->udp=udp;operation->size=size;
    error=lease(buffer,0);if(error){release(operation);return error;}
    operation->buffer=buffer;operation->request.send.data=operation;
    uv_buf_t bytes=uv_buf_init((char *)BUFFER_BYTES(buffer)+start,(unsigned int)size);
    error=uv_udp_send(&operation->request.send,&udp->handle,&bytes,1,(const struct sockaddr *)&storage,sent);
    if(error){unlease(operation);release(operation);return error;}
    udp->runtime->pending++;*output=operation;return 0;
}
int64_t gizlang_udp_try_send(Gizlang_UDP *udp,const char *address,uint16_t port,const void *data,uint64_t size,uint64_t world) {
    if(address){char t[160];int n=snprintf(t,sizeof(t),"%s:%u",address,(unsigned)port);gizlang_inputs_note('c',-1,t,n<0?0:(size_t)n<sizeof(t)?(size_t)n:sizeof(t)-1);}
    int32_t error=udp_owner(udp,world);if(error)return error;
    if(!address||!port||size>UINT_MAX||!gizlang_span_ok((uintptr_t)data,(int64_t)size))return GIZLANG_IO_ARGUMENT;
    struct sockaddr_storage storage;
    error=endpoint(address,port,&storage);if(error)return error;
    /* UV_EAGAIN while queued sends must leave first, so datagrams keep their order. */
    uv_buf_t bytes=uv_buf_init((char *)data,(unsigned int)size);
    return uv_udp_try_send(&udp->handle,&bytes,1,(const struct sockaddr *)&storage);
}
int64_t gizlang_udp_try_receive(Gizlang_UDP *udp,void *data,uint64_t size,char *sender,int32_t *sender_port,uint64_t world) {
    int32_t error=udp_owner(udp,world);if(error)return error;
    if(!udp->bound||!size||!gizlang_span_ok((uintptr_t)data,(int64_t)size)||!sender||!sender_port
        ||size>UINT_MAX)return GIZLANG_IO_ARGUMENT;
    if(udp->receiving)return GIZLANG_IO_BUSY;
#ifdef _WIN32
    return UV_EAGAIN;
#else
    uv_os_fd_t descriptor;error=uv_fileno((uv_handle_t *)&udp->handle,&descriptor);if(error)return error;
    struct sockaddr_storage from;socklen_t length=sizeof(from);
    ssize_t count;
    do count=recvfrom(descriptor,data,(size_t)size,MSG_DONTWAIT,(struct sockaddr *)&from,&length); while(count<0&&errno==EINTR);
    if(count<0)return errno==EAGAIN||errno==EWOULDBLOCK?UV_EAGAIN:-errno;
    error=address_name((const struct sockaddr *)&from,sender,sender_port);
    return error?error:(int64_t)count;
#endif
}
/* A datagram socket's kernel option: 1 cuts each send into datagrams of VALUE bytes (Linux UDP_SEGMENT, GSO), 2 paces
 * what it sends at VALUE bytes a second (SO_MAX_PACING_RATE, which the fq qdisc keeps), 3 gives each direction VALUE
 * bytes of buffer (SO_RCVBUF, SO_SNDBUF). 0, or a negative code; UV_ENOTSUP where the system has no such option. */
int64_t gizlang_udp_option(Gizlang_UDP *udp,int32_t which,int64_t value,uint64_t world) {
    int32_t error=udp_owner(udp,world);if(error)return error;
    if(!udp->bound||value<0)return GIZLANG_IO_ARGUMENT;
#ifndef __linux__
    (void)which;return UV_ENOTSUP;
#else
    uv_os_fd_t descriptor;error=uv_fileno((uv_handle_t *)&udp->handle,&descriptor);if(error)return error;
    int result=-1;
    if(which==1){int size=value>65535?65535:(int)value;result=setsockopt(descriptor,17 /* SOL_UDP */,103 /* UDP_SEGMENT */,&size,sizeof(size));}
    else if(which==2){uint64_t rate=(uint64_t)value;result=setsockopt(descriptor,SOL_SOCKET,47 /* SO_MAX_PACING_RATE */,&rate,sizeof(rate));}
    else if(which==3){
        int bytes=value>INT_MAX?INT_MAX:(int)value;
        result=setsockopt(descriptor,SOL_SOCKET,SO_RCVBUF,&bytes,sizeof(bytes));
        if(!result)result=setsockopt(descriptor,SOL_SOCKET,SO_SNDBUF,&bytes,sizeof(bytes));
    } else return GIZLANG_IO_ARGUMENT;
    return result<0?-errno:0;
#endif
}
static void receive_allocate(uv_handle_t *handle,size_t suggested,uv_buf_t *bytes) {
    (void)suggested;Gizlang_UDP *udp=handle->data;Gizlang_IOOp *operation=udp->receiving;
    *bytes=operation?uv_buf_init((char *)BUFFER_BYTES(operation->buffer)+operation->start,(unsigned int)operation->size):uv_buf_init(NULL,0);
}
static void receive_complete(Gizlang_UDP *udp,int32_t status,int64_t transferred) {
    Gizlang_IOOp *operation=udp->receiving;
    if(!operation)return;
    uv_udp_recv_stop(&udp->handle);udp->receiving=NULL;
    operation->status=status;operation->transferred=transferred;complete(operation);
}
static void received(uv_udp_t *handle,ssize_t count,const uv_buf_t *bytes,const struct sockaddr *from,unsigned flags) {
    (void)bytes;(void)flags;Gizlang_UDP *udp=handle->data;Gizlang_IOOp *operation=udp->receiving;
    if(!operation||(count==0&&!from))return;  /* nothing left to read this time */
    if(count<0){receive_complete(udp,(int32_t)count,0);return;}
    int32_t error=address_name(from,operation->address,operation->port);
    receive_complete(udp,error,error?0:count);
}
int32_t gizlang_udp_receive(Gizlang_UDP *udp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,char *sender,int32_t *sender_port,uint64_t world,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    if(output)*output=NULL;
    int32_t error=udp_owner(udp,world);if(error)return error;
    error=validate(udp->runtime,callback,output);if(error)return error;
    if(!udp->bound||!buffer||!size||!sender||!sender_port||start>buffer->size||size>buffer->size-start||size>UINT_MAX)return GIZLANG_IO_ARGUMENT;
    if(udp->receiving)return GIZLANG_IO_BUSY;
    Gizlang_IOOp *operation=allocate(udp->runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=10;operation->udp=udp;operation->start=start;operation->size=size;
    operation->address=sender;operation->port=sender_port;operation->buffer_write=1;
    error=lease(buffer,1);if(error){release(operation);return error;}
    operation->buffer=buffer;udp->receiving=operation;
    error=uv_udp_recv_start(&udp->handle,receive_allocate,received);
    if(error){udp->receiving=NULL;unlease(operation);release(operation);return error;}
    udp->runtime->pending++;*output=operation;return 0;
}
static void udp_closed(uv_handle_t *handle) {
    Gizlang_UDP *udp=handle->data;
    Gizlang_IOCallback callback=udp->close_callback;void *user=udp->close_user;
    Gizlang_IOResult result={0,0,0,udp->world};
    udp->runtime->pending--;udp->runtime->handles--;free(udp);if(callback)callback(user,result);
}
int32_t gizlang_udp_close(Gizlang_UDP *udp,uint64_t world,Gizlang_IOCallback callback,void *user) {
    int32_t error=udp_owner(udp,world);if(error)return error;
    if(!callback)return GIZLANG_IO_ARGUMENT;
    udp->closing=1;udp->close_callback=callback;udp->close_user=user;udp->runtime->pending++;
    /* Close first: a pending send completes with UV_ECANCELED before udp_closed. */
    uv_close((uv_handle_t *)&udp->handle,udp_closed);
    if(udp->receiving){udp->receiving->cancel_requested=1;receive_complete(udp,UV_ECANCELED,0);}
    return 0;
}
int32_t gizlang_tcp_accept(Gizlang_TCP *tcp,uint64_t world,Gizlang_TCP **accepted,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    if(output)*output=NULL;
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    error=validate(tcp->runtime,callback,output);if(error)return error;
    if(!accepted||!tcp->listening)return GIZLANG_IO_ARGUMENT;
    if(tcp->accepting)return GIZLANG_IO_BUSY;
    if(!tcp->polling){error=uv_listen((uv_stream_t *)&tcp->handle,tcp->backlog,connection_ready);if(error)return error;tcp->polling=1;}
    *accepted=NULL;
    Gizlang_IOOp *operation=allocate(tcp->runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=7;operation->tcp=tcp;operation->accepted=accepted;
    tcp->accepting=operation;tcp->runtime->pending++;*output=operation;
    if(tcp->incoming){*output=NULL;accept_complete(tcp,0,-1);}
    return 0;
}
/* getaddrinfo's error as libuv's code (the SDK names it). */
static int32_t resolve_error(int error) {
    switch(error){
    case 0:return 0;
    case EAI_AGAIN:return UV_EAI_AGAIN;
    case EAI_BADFLAGS:return UV_EAI_BADFLAGS;
    case EAI_FAIL:return UV_EAI_FAIL;
    case EAI_FAMILY:return UV_EAI_FAMILY;
    case EAI_MEMORY:return UV_EAI_MEMORY;
    case EAI_NONAME:return UV_EAI_NONAME;
    case EAI_SERVICE:return UV_EAI_SERVICE;
    case EAI_SOCKTYPE:return UV_EAI_SOCKTYPE;
#if defined(EAI_NODATA) && EAI_NODATA != EAI_NONAME
    case EAI_NODATA:return UV_EAI_NODATA;
#endif
#if defined(EAI_ADDRFAMILY)
    case EAI_ADDRFAMILY:return UV_EAI_ADDRFAMILY;
#endif
#if defined(EAI_SYSTEM)
    case EAI_SYSTEM:return errno?-errno:UV_EAI_FAIL;
#endif
    default:return UV_EAI_FAIL;
    }
}
static void pool_resolve(Gizlang_IOOp *operation){
    struct addrinfo hints;memset(&hints,0,sizeof(hints));hints.ai_family=AF_UNSPEC;hints.ai_socktype=SOCK_STREAM;
    operation->status=resolve_error(getaddrinfo(operation->request.pool.host,NULL,&hints,&operation->request.pool.found));
}
/* On the loop, after pool_resolve or a cancel. */
static void resolved(Gizlang_IOOp *operation) {
    struct addrinfo *result=operation->status?NULL:operation->request.pool.found;
    int64_t count=0;
    /* Each family keeps half the slots first, then the rest fill in order: a name with more than
     * GIZLANG_RESOLVE_MAX IPv6 addresses listed first (a CDN) still gives an IPv4-only host its IPv4 ones. */
    int64_t kept[2]={0,0};
    for(int pass=0;pass<2;pass++){
        for(struct addrinfo *entry=result;entry&&count<GIZLANG_RESOLVE_MAX;entry=entry->ai_next){
            if(entry->ai_family!=AF_INET6&&entry->ai_family!=AF_INET)continue;
            const int family=entry->ai_family==AF_INET6;
            if(pass==0&&kept[family]>=GIZLANG_RESOLVE_MAX/2)continue;
            if(pass==1&&entry->ai_flags==-1)continue;
            char *slot=operation->address+count*64;
            const int error=family?uv_ip6_name((struct sockaddr_in6 *)entry->ai_addr,slot,64)
                :uv_ip4_name((struct sockaddr_in *)entry->ai_addr,slot,64);
            /* A taken entry is marked so the second pass skips it. */
            if(!error){count++;kept[family]++;}
            entry->ai_flags=-1;
        }
    }
    operation->transferred=count;
    if(operation->request.pool.found)freeaddrinfo(operation->request.pool.found);
    if(operation->profile_id)snprintf(profile_host,sizeof profile_host,"%s",operation->request.pool.host);
    free(operation->request.pool.host);
}
int32_t gizlang_io_resolve(Gizlang_IO *runtime,const char *host,uint64_t world,char *address,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    int32_t error=validate(runtime,callback,output);if(error)return error;
    if(!host||!address)return GIZLANG_IO_ARGUMENT;
    /* A name resolves by the network, but localhost by this machine. */
    if(strcmp(host,"localhost"))gizlang_inputs_note('x',-1,host,strlen(host));
    memset(address,0,GIZLANG_RESOLVE_MAX*64);
    Gizlang_IOOp *operation=allocate(runtime,world,callback,user);if(!operation)return GIZLANG_IO_MEMORY;
    operation->kind=8;operation->address=address;
    if(!(operation->request.pool.host=strdup(host))){release(operation);return GIZLANG_IO_MEMORY;}
    error=pool_submit(runtime,operation,pool_resolve);
    if(error){free(operation->request.pool.host);release(operation);return error;}
    runtime->pending++;*output=operation;return 0;
}
static void ignore_close(void *user, Gizlang_IOResult result){(void)user;(void)result;}
static void tcp_closed(uv_handle_t *handle) {
    Gizlang_TCP *tcp=handle->data;
    Gizlang_IOCallback callback=tcp->close_callback;void *user=tcp->close_user;
    Gizlang_IOResult result={0,0,0,tcp->world};
    /* A closing handle counts as pending I/O, so the loop is run until it closes. */
    tcp->runtime->pending--;tcp->runtime->handles--;free(tcp);if(callback)callback(user,result);
}
int32_t gizlang_tcp_close(Gizlang_TCP *tcp,uint64_t world,Gizlang_IOCallback callback,void *user) {
    int32_t error=tcp_owner(tcp,world);if(error)return error;
    if(!callback)return GIZLANG_IO_ARGUMENT;
    if(gizlang_profile_on){
        profile_flow(tcp,5,&tcp->profile_read_since,&tcp->profile_read_bytes,&tcp->profile_read_count,0,0);
        profile_flow(tcp,6,&tcp->profile_write_since,&tcp->profile_write_bytes,&tcp->profile_write_count,0,0);
        if(tcp->connected&&!tcp->unix_socket)gizlang_profile_socket(profile_descriptor(tcp,NULL,-1));
    }
    tcp->closing=1;tcp->close_callback=callback;tcp->close_user=user;tcp->runtime->pending++;
    if(tcp->streaming){tcp->streaming=0;tcp->stream_deliver=NULL;tcp->runtime->pending--;}
    /* Queue close before invoking user cancellation callback. It may re-enter. */
    uv_read_stop((uv_stream_t *)&tcp->handle);
    uv_close((uv_handle_t *)&tcp->handle,tcp_closed);
    if(tcp->reading){tcp->reading->cancel_requested=1;read_complete(tcp,UV_ECANCELED,0);}
    if(tcp->accepting){tcp->accepting->cancel_requested=1;tcp->incoming=0;accept_complete(tcp,UV_ECANCELED,-1);}
    return 0;
}
int32_t gizlang_io_cancel(Gizlang_IOOp *operation) {
    if(!operation)return GIZLANG_IO_ARGUMENT;
    int32_t error=owner(operation->runtime);if(error)return error;
    operation->cancel_requested=1;
    if(operation->kind==1){
        if(!operation->finishing){operation->status=UV_ECANCELED;timer_done(&operation->request.timer);}return 0;
    }
    if(operation->kind==5){read_complete(operation->tcp,UV_ECANCELED,0);return 0;}
    if(operation->kind==7){accept_complete(operation->tcp,UV_ECANCELED,-1);return 0;}
    if(operation->kind==10){receive_complete(operation->udp,UV_ECANCELED,0);return 0;}
    if(operation->kind==9||operation->kind==14)return UV_EINVAL;   /* a send, a signal: not cancellable */
    if(operation->kind==6)return uv_cancel((uv_req_t *)&operation->request.write);
    if(operation->kind==4)return UV_EINVAL;
    if(operation->ringed)return UV_EBUSY;
    return pool_cancel(operation);
}

void gizlang_cancel_retain(Gizlang_Cancel *cancel){
    if(cancel)atomic_fetch_add_explicit(&cancel->references,1,memory_order_relaxed);
}
void gizlang_cancel_release(Gizlang_Cancel *cancel){
    if(cancel&&atomic_fetch_sub_explicit(&cancel->references,1,memory_order_acq_rel)==1){
        Gizlang_IO *runtime=cancel->runtime;free(cancel);
        /* Last runtime access: the owner may destroy immediately after this. */
        atomic_fetch_sub_explicit(&runtime->cancel_tokens,1,memory_order_release);
    }
}
static void cancel_ready(uv_async_t *handle){
    Gizlang_IO *runtime=handle->data;
    Gizlang_Cancel *cancel=atomic_exchange_explicit(&runtime->cancel_head,NULL,memory_order_acquire);
    while(cancel){
        Gizlang_Cancel *next=cancel->next;
        /* A TCP read cancellation can complete inline and reenter user code.
         * The queue reference retains the token independently of its operation. */
        if(cancel->operation)gizlang_io_cancel(cancel->operation);
        gizlang_cancel_release(cancel);cancel=next;
    }
}
int32_t gizlang_io_cancel_token(Gizlang_IOOp *operation,Gizlang_Cancel **output){
    if(output)*output=NULL;if(!operation||!output)return GIZLANG_IO_ARGUMENT;
    Gizlang_IO *runtime=operation->runtime;int32_t error=owner(runtime);if(error)return error;
    if(operation->kind==4)return UV_EINVAL;
    if(operation->cancel){gizlang_cancel_retain(operation->cancel);*output=operation->cancel;return 0;}
    if(atomic_load_explicit(&runtime->cancel_tokens,memory_order_acquire)>=runtime->max_pending)return GIZLANG_IO_LIMIT;
    Gizlang_Cancel *cancel=calloc(1,sizeof(*cancel));if(!cancel)return GIZLANG_IO_MEMORY;
    if(!runtime->cancel_initialized){
        error=uv_async_init(&runtime->loop,&runtime->cancel_async,cancel_ready);
        if(error){free(cancel);return error;}
        runtime->cancel_async.data=runtime;uv_unref((uv_handle_t *)&runtime->cancel_async);
        runtime->cancel_initialized=1;
    }
    atomic_init(&cancel->references,2);atomic_init(&cancel->requested,0);atomic_init(&cancel->completed,0);
    cancel->runtime=runtime;cancel->operation=operation;
    atomic_fetch_add_explicit(&runtime->cancel_tokens,1,memory_order_relaxed);
    operation->cancel=cancel;*output=cancel;return 0;
}
int32_t gizlang_cancel_request(Gizlang_Cancel *cancel){
    if(!cancel)return GIZLANG_IO_ARGUMENT;
    if(atomic_load_explicit(&cancel->completed,memory_order_acquire))return GIZLANG_IO_FINISHED;
    uint32_t expected=0;
    if(!atomic_compare_exchange_strong_explicit(&cancel->requested,&expected,1,memory_order_acq_rel,memory_order_acquire))return 0;
    if(atomic_load_explicit(&cancel->completed,memory_order_acquire))return GIZLANG_IO_FINISHED;
    /* One enqueue per token, not one per uv_async callback (sends coalesce).
     * Queue references retain both token and runtime through completion races. */
    gizlang_cancel_retain(cancel);Gizlang_IO *runtime=cancel->runtime;
    Gizlang_Cancel *head=atomic_load_explicit(&runtime->cancel_head,memory_order_relaxed);
    do{cancel->next=head;}while(!atomic_compare_exchange_weak_explicit(&runtime->cancel_head,&head,cancel,memory_order_release,memory_order_relaxed));
    return uv_async_send(&runtime->cancel_async);
}

/* Pipes and terminals share TCP's stream operations, leases and cancellation. */
static Gizlang_TCP *pipe_create(Gizlang_IO *runtime, uint64_t world) {
    if(owner(runtime)||runtime->handles>=runtime->max_pending)return NULL;
    Gizlang_TCP *stream=calloc(1,sizeof(*stream));if(!stream)return NULL;
    if(uv_pipe_init(&runtime->loop,&stream->pipe,0)){free(stream);return NULL;}
    stream->runtime=runtime;stream->world=world;stream->pipe.data=stream;
    stream->connected=1;runtime->handles++;return stream;
}
int32_t gizlang_io_standard(Gizlang_IO *runtime,uint64_t world,int fd,Gizlang_TCP **out) {
    *out=NULL;int check=owner(runtime);if(check)return check;
    if(runtime->handles>=runtime->max_pending)return GIZLANG_IO_LIMIT;
    Gizlang_TCP *stream;
    int error=0;
    if(uv_guess_handle(fd)==UV_TTY){
        stream=calloc(1,sizeof(*stream));
        if(!stream)return UV_ENOMEM;
#ifdef _WIN32
        /* On Windows, uv_tty_init duplicates the console HANDLE internally for fd 0..2 and leaves the CRT fd
         * untouched; for fd > 2, uv_fileno returns a HANDLE (not a CRT fd), so compare against _get_osfhandle. */
        int target_fd=fd;
        if(fd>2){
            target_fd=fcntl(fd,F_DUPFD_CLOEXEC,0);
            if(target_fd<0){free(stream);return -errno;}
        }
        error=uv_tty_init(&runtime->loop,&stream->tty,target_fd,fd==0);
        if(error){if(fd>2)close(target_fd);free(stream);return error;}
        if(fd>2){
            uv_os_fd_t retained;
            if(!uv_fileno((uv_handle_t *)&stream->tty,&retained)&&retained!=(uv_os_fd_t)_get_osfhandle(target_fd))close(target_fd);
        }
#else
        int duplicate=fcntl(fd,F_DUPFD_CLOEXEC,0);
        if(duplicate<0){free(stream);return -errno;}
        error=uv_tty_init(&runtime->loop,&stream->tty,duplicate,fd==0);
        if(error){close(duplicate);free(stream);return error;}
        /* tty_init may reopen the terminal; its retained fd then differs
         * from our duplicate, which remains ours to close. */
        uv_os_fd_t retained;
        if(!uv_fileno((uv_handle_t *)&stream->tty,&retained)&&retained!=duplicate)close(duplicate);
#endif
        stream->runtime=runtime;stream->world=world;stream->tty.data=stream;
        stream->connected=1;runtime->handles++;
    }else{
        int duplicate=fcntl(fd,F_DUPFD_CLOEXEC,0);if(duplicate<0)return -errno;
        stream=pipe_create(runtime,world);
        if(!stream){close(duplicate);return UV_ENOMEM;}
        error=uv_pipe_open(&stream->pipe,duplicate);
        if(error){close(duplicate);*out=stream;return error;}
    }
    *out=stream;return 0;
}
struct Gizlang_ChildProcess {
    Gizlang_IO *runtime;
    uv_process_t handle;
    uint64_t world;
    Gizlang_IOCallback callback;
    void *user;
    Gizlang_IOResult result;
    uint64_t started;           /* uv_hrtime (CLOCK_MONOTONIC) at spawn, for the profile's child record */
    uint64_t profile_id,profile_parent,profile_task;  /* its id in the profile, and the span and task that started it */
    char argv[PROFILE_CHILD_ARGV_BYTES];  /* its argv words as the profile records them (child_argv), profiled runs only */
    int64_t argv_words;         /* the words in argv */
    char *places;              /* Windows: a confined child's GIZLANG_CONFINE_READ, whose labels a kill leaves behind */
    int killed;                 /* gizlang_io_process_kill was called */
};
#ifdef _WIN32
int gizlang_confine_release(const char *places);  /* isolate.c */
#endif
/* A child's argv as its profile record names it: the base name of PROGRAM, then each argument after the first, every
 * word after a tab, cut at SIZE bytes. Returns the words written. Read at spawn: the record keeps the words as started. */
static int64_t child_argv(char *out,size_t size,const char *program,char **args){
    const char *base=strrchr(program,'/');
    size_t used=(size_t)snprintf(out,size,"%s",base?base+1:program);
    int64_t words=1;
    for(int i=1;args&&args[i]&&used<size;i++,words++)used+=(size_t)snprintf(out+used,size-used,"\t%s",args[i]);
    return words;
}
static void process_closed(uv_handle_t *handle) {
    Gizlang_ChildProcess *process=handle->data;
    process->runtime->pending--;process->runtime->handles--;
    if(process->callback)process->callback(process->user,process->result);
    free(process->places);free(process);
}
static void process_exited(uv_process_t *handle,int64_t code,int signal) {
    Gizlang_ChildProcess *process=handle->data;
    gizlang_profile_child(handle->pid,process->argv,process->argv_words,process->started,process->profile_id,
        process->profile_parent,process->profile_task,signal?-(int64_t)signal:code);
    process->result=(Gizlang_IOResult){signal,0,code,process->world};
#ifdef _WIN32
    /* A killed confined child could not take its Low labels away (isolate.c confined_low): this process does. */
    if(process->killed&&process->places)(void)gizlang_confine_release(process->places);
#endif
    uv_close((uv_handle_t *)handle,process_closed);
}
/* Set by a Gizlang main (process.c exec_child): its children start through it and die with it. A library in another
 * program (a C host) starts them as they are. */
int gizlang_spawn_dies_with_parent=0;
#if defined(__linux__) || defined(__APPLE__)
/* Whether execvp would find PROGRAM (gizlang_program_path). A missing program stays a spawn error, though the exec
 * happens in the child (exec_child). */
static int executable(const char *program,const char *cwd,char **env) {
    char path[PATH_MAX];
    return gizlang_program_path(program,cwd,env,path,sizeof path)!=0;
}
#if defined(__APPLE__)
#include <mach-o/dyld.h>
#endif
/* This executable's path in SELF, which a child runs first (process.c exec_child); 0 when there is none to run. */
static int self_executable(char self[PATH_MAX]) {
#if defined(__APPLE__)
    uint32_t size=PATH_MAX;
    if(_NSGetExecutablePath(self,&size)!=0)return 0;
#else
    strcpy(self,"/proc/self/exe");
#endif
    return access(self,X_OK)==0;
}
#endif
/* Whether ENV (none: this process's) asks for a confined child (GIZLANG_CONFINE_READ or GIZLANG_CONFINE_WRITE,
 * isolate.c), with its GIZLANG_CONFINE_READ in *READS (none: NULL). */
static int confined_env(char **env,const char **reads){
    extern char **environ;int confined=0;*reads=NULL;
    for(char **entry=env?env:environ;entry&&*entry;entry++){
        if(!strncmp(*entry,"GIZLANG_CONFINE_READ=",21)){confined=1;*reads=*entry+21;}
        else if(!strncmp(*entry,"GIZLANG_CONFINE_WRITE=",22))confined=1;
    }
    return confined;
}
#ifdef _WIN32
/* Node runs a shell command as `cmd.exe /d /s /c "COMMAND"` with windowsVerbatimArguments: those quotes are cmd's,
 * and libuv's quoting of each argument would quote them again, so cmd ran nothing. */
static int shell_command(const char *program,char **args){
    const char *name=program;for(const char *at=program;*at;at++)if(*at=='/'||*at=='\\')name=at+1;
    if(_stricmp(name,"cmd.exe")&&_stricmp(name,"cmd"))return 0;
    return args&&args[0]&&args[1]&&!strcmp(args[1],"/d")&&args[2]&&!strcmp(args[2],"/s")&&args[3]&&!strcmp(args[3],"/c")&&args[4]&&args[4][0]=='"';
}
#endif
int32_t gizlang_io_spawn(Gizlang_IO *runtime,uint64_t world,const char *program,char **args,
                         const char *cwd,char **env,const int modes[3],Gizlang_TCP *pipes[3],
                         const Gizlang_ProcessGrant *handed,int handed_count,int detached,
                         Gizlang_IOCallback callback,void *user,Gizlang_ChildProcess **out,int64_t *pid) {
    gizlang_inputs_spawn(program,cwd,env);
    *out=NULL;*pid=0;
    int error=owner(runtime);if(error)return error;
#if defined(__linux__) || defined(__APPLE__)
    if(gizlang_spawn_dies_with_parent&&!executable(program,cwd,env))return UV_ENOENT;
#endif
    uint64_t needed=1;for(int i=0;i<3;i++)if(modes[i]==1)needed++;
    if(needed>runtime->max_pending-runtime->handles)return GIZLANG_IO_LIMIT;
    /* All handed resources share descriptor slots 3, 4, ... (SpawnOptions.handed). */
    if(handed_count<0||handed_count>GIZLANG_HANDED_MAX)return GIZLANG_IO_ARGUMENT;
    uv_stdio_container_t stdio[3+GIZLANG_HANDED_MAX]={{0}};
    for(int k=0;k<handed_count;k++){
        if(handed[k].listener){
            Gizlang_TCP *listener=handed[k].listener;
            if(!listener->listening||listener->world!=world)return GIZLANG_IO_ARGUMENT;
            stdio[3+k].flags=UV_INHERIT_STREAM;stdio[3+k].data.stream=(uv_stream_t *)&listener->handle;
        }else{
            if(handed[k].descriptor<0)return GIZLANG_IO_ARGUMENT;
            stdio[3+k].flags=UV_INHERIT_FD;stdio[3+k].data.fd=handed[k].descriptor;
        }
    }
    for(int i=0;i<3;i++)pipes[i]=NULL;
    int fail_code=0;
    for(int i=0;i<3;i++){
        if(modes[i]==0){stdio[i].flags=UV_INHERIT_FD;stdio[i].data.fd=i;}
        else if(modes[i]==1){
            pipes[i]=pipe_create(runtime,world);if(!pipes[i]){fail_code=UV_ENOMEM;goto fail_pipes;}
            stdio[i].flags=UV_CREATE_PIPE|(i==0?UV_READABLE_PIPE:UV_WRITABLE_PIPE);
            stdio[i].data.stream=(uv_stream_t *)&pipes[i]->pipe;
        }else if(modes[i]<0){stdio[i].flags=UV_INHERIT_FD;stdio[i].data.fd=-modes[i]-1;}
        else if(modes[i]!=2){fail_code=UV_EINVAL;goto fail_pipes;}
    }
    Gizlang_ChildProcess *process=calloc(1,sizeof(*process));if(!process){fail_code=UV_ENOMEM;goto fail_pipes;}
    process->runtime=runtime;process->world=world;process->callback=callback;process->user=user;
    process->started=uv_hrtime();
    uv_process_options_t options={0};
    options.file=program;options.args=args;options.cwd=cwd;options.env=env;
    /* A recorded child names the span that started it (GIZLANG_PROFILE_PARENT): its profile joins this one's. */
    char **traced=NULL;char parent[96];
    if(gizlang_profile_on&&(process->profile_id=gizlang_profile_id())){
        process->profile_parent=gizlang_profile_span;process->profile_task=gizlang_profile_task;
        process->argv_words=child_argv(process->argv,sizeof process->argv,program,args);
        gizlang_profile_parent_entry(process->profile_id,parent,sizeof parent);
        extern char **environ;char **from=env?env:environ;size_t count=0;while(from&&from[count])count++;
        if((traced=calloc(count+2,sizeof(char *)))){
            size_t kept=0;for(size_t i=0;i<count;i++)if(strncmp(from[i],"GIZLANG_PROFILE_PARENT=",23))traced[kept++]=from[i];
            traced[kept]=parent;options.env=traced;
        }
    }
#ifdef _WIN32
    if(shell_command(program,args))options.flags|=UV_PROCESS_WINDOWS_VERBATIM_ARGUMENTS;
#endif
    options.stdio_count=3+handed_count;options.stdio=stdio;options.exit_cb=process_exited;
    if(detached)options.flags|=UV_PROCESS_DETACHED;
    process->handle.data=process;
    char **wrapped=NULL;
    /* A confined child starts as this executable, which confines itself and then becomes or starts PROGRAM (isolate.c):
     * it never starts unconfined. */
    const char *reads=NULL;const int confine=confined_env(options.env,&reads);(void)reads;
#if defined(__linux__) || defined(__APPLE__)
    char mark[48];char self[PATH_MAX];
    if(confine&&(!args||!args[0]||!self_executable(self))){free(traced);free(process);fail_code=UV_EPERM;goto fail_pipes;}
    if(((gizlang_spawn_dies_with_parent&&!detached)||confine)&&args&&args[0]&&self_executable(self)){
        size_t count=0;while(args[count])count++;
        wrapped=calloc(count+3,sizeof(char *));if(!wrapped){free(traced);free(process);fail_code=UV_ENOMEM;goto fail_pipes;}
        /* Parent 0: a detached child, confined, that nothing ends with this process (exec_child). */
        snprintf(mark,sizeof mark,"gizlang:exec-child:%ld",detached?0L:(long)getpid());
        wrapped[0]=mark;wrapped[1]=(char *)program;memcpy(wrapped+2,args,count*sizeof(char *));
        options.file=self;options.args=wrapped;
    }
#elif defined(_WIN32)
    wchar_t wide[MAX_PATH];char self[MAX_PATH*3];
    if(confine){
        DWORD length=GetModuleFileNameW(NULL,wide,MAX_PATH);
        size_t count=0;while(args&&args[count])count++;
        if(detached||count==0||length==0||length>=MAX_PATH
            ||!WideCharToMultiByte(CP_UTF8,0,wide,-1,self,sizeof self,NULL,NULL)){free(traced);free(process);fail_code=UV_EPERM;goto fail_pipes;}
        wrapped=calloc(count+3,sizeof(char *));if(!wrapped){free(traced);free(process);fail_code=UV_ENOMEM;goto fail_pipes;}
        wrapped[0]=self;wrapped[1]="gizlang:confined-child";wrapped[2]=(char *)program;
        memcpy(wrapped+3,args+1,(count-1)*sizeof(char *));
        options.file=self;options.args=wrapped;
        if(reads&&*reads&&!(process->places=_strdup(reads))){free(wrapped);free(traced);free(process);fail_code=UV_ENOMEM;goto fail_pipes;}
    }
#endif
    error=uv_spawn(&runtime->loop,&process->handle,&options);free(wrapped);free(traced);
    /* uv_spawn initializes its handle even when exec fails. */
    runtime->handles++;runtime->pending++;
    if(error){
        *out=process;process->result=(Gizlang_IOResult){error,0,0,world};uv_close((uv_handle_t *)&process->handle,process_closed);
        fail_code=error;goto fail_pipes;
    }
    *pid=process->handle.pid;*out=process;gizlang_profile_child_started(process->handle.pid);
    /* A detached child is not waited for: its handle closes now, so its Child ends with status 0 and nothing kills it. */
    if(detached){process->result=(Gizlang_IOResult){0,0,0,world};uv_close((uv_handle_t *)&process->handle,process_closed);}
    return 0;
fail_pipes:
    for(int i=0;i<3;i++)if(pipes[i]){gizlang_tcp_close(pipes[i],world,ignore_close,NULL);pipes[i]=NULL;}
    return fail_code;
}
uint64_t gizlang_io_process_profile(Gizlang_ChildProcess *process){return process?process->profile_id:0;}
int32_t gizlang_io_process_kill(Gizlang_ChildProcess *process,int signal) {
    int error=process?owner(process->runtime):GIZLANG_IO_ARGUMENT;
    if(error)return error;
    process->killed=1;
    return uv_process_kill(&process->handle,signal);
}
