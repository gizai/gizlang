// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The runtime services behind gizlang/system (sdk/core/system.giz): files, TCP,
 * UDP, DNS, arguments and environment for programs, as Gizlang-convention
 * functions (int32_t *status, Gizlang_Context *, flattened arguments; an owned
 * string or bytes result is written through the last pointer).
 *
 * A program reaches them only through capability values: main(sys: System)
 * receives the root handle, and every directory, stream and listener is a
 * handle derived from it. A handle belongs to the task that opened it and is
 * closed when that task ends; using a closed handle is fault 14. I/O
 * suspends only the calling task, and cancellation (fault 12) settles the
 * operation before the task unwinds. Failures the program should handle
 * (missing files, refused connections) are negative codes, never faults. */
#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#include "stream.h"
#include "fs.h"
#include "runtime.h"
#include "replay.h"
#include "profile.h"
#include "process.h"
#include <errno.h>
#include <fcntl.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <uv.h>
#include <stdatomic.h>
#include <stdio.h>
#include <sys/stat.h>
#ifdef _WIN32
#include "win32.h"
#include <iphlpapi.h>
#include <tlhelp32.h>
#include <userenv.h>
#else
#include <unistd.h>
#include <sys/resource.h>
#include <sys/file.h>
#include <sys/socket.h>
#include <sys/ioctl.h>
#include <termios.h>
#include <pwd.h>
#include <grp.h>
#if defined(__APPLE__)
#include <mach/mach.h>
#include <sys/sysctl.h>
#include <net/if_dl.h>
#include <sys/un.h>
#include <sys/ucred.h>
#elif defined(__linux__)
#include <netpacket/packet.h>
#include <sys/sysinfo.h>
#endif
#include <ifaddrs.h>
#include <net/if.h>
#include <arpa/inet.h>
#include <sys/utsname.h>
extern char **environ;
#endif
#ifdef __APPLE__
#include <sys/random.h> // getentropy; glibc declares it in unistd.h
#include <libproc.h>
#endif
#include <signal.h>
#include <pthread.h>

enum {
    STREAM_TABLE_INITIAL_CAPACITY = 16, STREAM_READ_MAX_BYTES = 1 << 20, READ_WHOLE_BYTES = 64 << 20,
    RANDOM_READ_MAX_BYTES = 256, DNS_HOST_CAPACITY = 256,
    PROCESS_EXIT_MAX = 255
};

typedef enum { FREE, SYSTEM, DIRECTORY, FILE_STREAM, TCP_STREAM, LISTENER, DATAGRAM, READY, PIPE_STREAM, CHILD, ENTRIES, CHANNEL } Kind;
typedef struct Ready Ready;
typedef struct Stream Stream;
int gizlang_limits_create(int64_t memory,int64_t millicores,int64_t processes,char *path,size_t size);
void gizlang_limits_remove(const char *path);
int gizlang_profiling(void);
typedef struct ChildWait { Gizlang_Task *task; struct ChildWait *next; } ChildWait;
typedef struct {
    Gizlang_ChildProcess *process;
    int64_t pid, exit_code, exit_signal;
    int exited, detached;
    ChildWait *child_waiters;
    int64_t child_pipes[3];
    char *cgroup;  /* SpawnOptions.limits: its cgroup, removed when it ends */
} Child;
struct Stream {
    Gizlang_TaskDefer defer;  /* first: the defer is the stream */
    uint32_t generation, index;
    Kind kind;
    Gizlang_Resource resource;  /* directory capability or file */
    char *temporary_path;
    Child *child;
    Gizlang_TCP *tcp;
    int64_t access;  /* an imported socket or pipe: the access its import or duplicate grants (1 read, 2 write); 0 is all */
    Gizlang_UDP *udp;
    const Gizlang_StreamLayer *layer;  /* TLS and the like over a TCP stream */
    void *layer_state;
    int64_t offset, error;
    int64_t positional;  /* positional reads and writes in flight (read_at, write_at) */
    uint64_t unsent;  /* bytes gizlang_system_write_queued queued and the socket has not taken yet; later sends queue behind them */
    int64_t send_error;  /* the failure of a queued write, which the next one reports */
    uint8_t sent_watch;  /* its set reports it once its queued writes are all sent (gizlang_system_watch_sent) */
    uint8_t drained;  /* reported for that: wait() may give it with no bytes (gizlang_system_drained) */
    uint8_t is_stdout;  /* aliases fd 1: flush stdio stdout before writing so output stays ordered */
    int64_t timeout;  /* milliseconds a TCP read or write may wait; 0 waits forever */
    int64_t deadline;  /* when the current wait times out, on the monotonic clock */
    int64_t until;  /* a deadline on the monotonic clock no wait passes (a TLS handshake's); 0 for none */
    int64_t due;  /* when the armed timer fires, on the monotonic clock */
    Gizlang_IOOp *timer, *waiting;  /* the stream's armed timer; the wait it guards */
    Gizlang_IOOp *read_op;  /* the socket read a task waits in, which cancelRead ends */
    Gizlang_WorldServices *timer_world;
    Gizlang_Task *closer;  /* a task closing the stream, waiting for its timer to end */
    int timed_out;
    int controlling;  /* the wait in flight is a control operation (a sync, a truncation), which ends by itself */
    int closing;  /* close_stream runs: a second close of the handle meanwhile does nothing */
    int32_t port, sender_port;  /* bound port; a datagram socket's last sender */
    char sender[64];
    char peer_text[64]; int peer_fixed, peer_known;  /* the client address that a PROXY header gave (fix_peer), once; or the socket's, formatted once (peer_known) */
    int proxy;  /* a listener whose connections start with a PROXY header (listener_proxy) */
    Gizlang_Buffer *inbox;  /* the I/O buffer every read reuses */
    void *scratch;          /* a layer's (TLS) plaintext before it is copied out */
    size_t scratch_size;
    /* Read ahead (a connection of a Ready set, or one given bytes back): the
     * runtime reads whenever data arrives into ahead[start, end). */
    char *ahead; size_t ahead_start, ahead_end, ahead_size;  /* a program buffer's data (ahead_resize) */
    size_t ahead_hint;  /* the size of the last buffer a read took whole: the next buffer starts at it (ahead_take) */
    char *spare;  /* the last buffer a read took whole, held for reuse (ahead_new) */
    int reading_ahead, ahead_paused;  /* reading is on; stopped while ahead is full */
    int64_t ended;  /* 1 at the end of the stream, or its negative error */
    Gizlang_Task *reader;  /* a task waiting in read for bytes ahead */
    Gizlang_WorldServices *world;
    Ready *set;  /* the Ready set holding the connection, if any */
    int armed, queued;  /* watched (reported once when ready); in the ready queue */
    size_t given_back;  /* bytes at the front of ahead put back by unread */
    int64_t active;  /* when bytes last arrived, for the set's idle limit */
    Stream *next_ready;
    Stream *member_prev, *member_next;  /* intrusive list in Ready.member_head for O(members) tick/close */
    Stream *next_free;  /* in free_streams while FREE */
    Ready *group;  /* a READY handle's set */
    int64_t channel;  /* a CHANNEL member's crossing channel (Ready.channel) */
    Gizlang_IOOp *notice;  /* its armed watch, signalled once when the channel changes */
};
struct Ready {
    Stream *self, *head, *tail, *member_head;  /* the handle; ready queue; all members */
    Gizlang_Task **waiters; uint32_t waiter_count, waiter_capacity;
    Gizlang_WorldServices *world;
    Stream *listener; Gizlang_IOOp *accepting; Gizlang_TCP *incoming;
    uint32_t members, paused;  /* connections held; accepting waits while out of descriptors */
    int64_t idle, failed;  /* idle limit in ms (0: none); why accepting stopped */
    Gizlang_IOOp *timer;
    Gizlang_Task *closer;
};
/* Per thread: each thread runs its own World (Task.thread), and a handle
 * belongs to the thread that opened it. */
static GIZLANG_TLS Stream **streams;
static GIZLANG_TLS uint32_t stream_count, stream_capacity;
/* FREE entries to reuse, so opening a handle does not scan the table (a
 * server with 80,000 connections scanned 80,000 entries per accept). */
static GIZLANG_TLS Stream *free_streams;
static GIZLANG_TLS int64_t ambient_root;
static GIZLANG_TLS Gizlang_WorldServices *ambient_world;
static int argument_count;
static char **argument_values;

void gizlang_system_arguments(int count, char **values) { argument_count = count; argument_values = values; }
void gizlang_system_arguments_get(int *count, char ***values) {
    if (count) *count = argument_count;
    if (values) *values = argument_values;
}

/* A handle is {generation, thread tag (12 bits), index + 1 (20 bits)}: the
 * tag names the OS thread whose table minted it, so a handle a Task.thread
 * captured from its spawner is fault 14 there, not another resource of the
 * same index (tags repeat only past 4095 threads). */
static int64_t handle_of(Stream *stream) {
    return ((int64_t)stream->generation << GIZLANG_HANDLE_GENERATION_SHIFT) | ((int64_t)gizlang_thread_tag() << GIZLANG_HANDLE_INDEX_BITS) | (stream->index + 1);
}
static Stream *find(int32_t *status, int64_t handle, unsigned kinds) {
    uint64_t index = (uint64_t)(handle & GIZLANG_HANDLE_INDEX_MASK), tag = (uint64_t)(handle >> GIZLANG_HANDLE_INDEX_BITS) & GIZLANG_HANDLE_THREAD_MASK, generation = (uint64_t)handle >> GIZLANG_HANDLE_GENERATION_SHIFT;
    if (tag != gizlang_thread_tag()) index = 0;
    Stream *stream = index >= 1 && index <= stream_count ? streams[index - 1] : NULL;
    if (!stream || stream->kind == FREE || stream->generation != generation || !(kinds & (1u << stream->kind))) {
        *status = gizlang_fault_because(GIZLANG_FAULT_TASK, tag != gizlang_thread_tag()
            ? "a handle (a file, a socket, a listener, a System) was used in another thread than the one that made it: a handle stays in its thread"
            : "a handle (a file, a socket, a listener) was used after it was closed, or by a call for another kind of handle");
        return NULL;
    }
    return stream;
}
static void close_stream(Gizlang_Context *context, Stream *stream);
/* The read-ahead buffer is a program buffer (gizlang_buffer_take's 16-byte header, then the bytes), from the thread's
 * size classes: a read that takes all of it gets the buffer itself (gizlang_system_read), with no copy and no free.
 * malloc, a copy and free for each request were 3% of a plaintext request (2026-10-22). DATA is NULL or such a
 * buffer; the result has room for at least SIZE bytes, the first min(old, SIZE) kept, or is NULL (DATA unchanged). */
static char *ahead_resize(char *data, size_t size, size_t *room) {
    int64_t *block = data ? (int64_t *)(void *)data - 2 : NULL;
    uint64_t total = gizlang_block_size((uint64_t)size + 16);
    int64_t *moved = block ? gizlang_block_resize(block, (uint64_t)gizlang_buffer_capacity(block) + 16, total) : gizlang_block_take(&total);
    if (!moved) return NULL;
    moved[0] = 1; moved[1] = (int64_t)total - 16; *room = (size_t)total - 16;
    return (char *)(moved + 2);
}
static void ahead_free(char *data) {
    if (data) { int64_t *block = (int64_t *)(void *)data - 2; gizlang_block_free(block, (uint64_t)gizlang_buffer_capacity(block) + 16); }
}
static void bytes_hold(uint64_t data);
static void bytes_drop(uint64_t data);
static void spare_drop(Stream *stream) { if (stream->spare) bytes_drop((uint64_t)(uintptr_t)stream->spare); stream->spare = NULL; }
/* A buffer for SIZE bytes ahead, at least ahead_hint: the connection's spare once the program has let it go, else a
 * fresh one. A read that takes a buffer whole leaves it the spare (gizlang_system_read): a client that pipelines a
 * megabyte at a time faulted in a fresh buffer for each (half of a SET of 64 KiB values). NULL when out of memory. */
static char *ahead_new(Stream *stream, size_t size) {
    if (size < stream->ahead_hint) size = stream->ahead_hint;
    if (stream->spare) {
        int64_t *block = (int64_t *)(void *)stream->spare - 2; int64_t only = -2;
        /* -2: shared, and the spare's reference is the only one (bytes_hold). */
        if ((size_t)gizlang_buffer_capacity(block) >= size
            && __atomic_compare_exchange_n(block, &only, 1, 0, __ATOMIC_ACQUIRE, __ATOMIC_RELAXED)) {
            atomic_fetch_sub_explicit(&gizlang_shared_bytes, gizlang_buffer_capacity(block) + 16, memory_order_relaxed);
            char *data = stream->spare; stream->spare = NULL;
            stream->ahead_size = (size_t)gizlang_buffer_capacity(block);
            return data;
        }
    }
    return ahead_resize(NULL, size, &stream->ahead_size);
}
static void closed_at_end(Gizlang_Context *context, Gizlang_TaskDefer *defer) { close_stream(context, (Stream *)defer); }
static Stream *create(Gizlang_Context *context, int32_t *status, Kind kind) {
    Stream *stream = NULL;
    if (free_streams) { stream = free_streams; free_streams = stream->next_free; }
    else {
        if (stream_count == GIZLANG_HANDLE_INDEX_MASK) { *status = GIZLANG_FAULT_MEMORY; return NULL; }
        if (stream_count == stream_capacity) {
            uint32_t capacity = stream_capacity ? stream_capacity * 2 : STREAM_TABLE_INITIAL_CAPACITY;
            Stream **grown = realloc(streams, capacity * sizeof(*grown));
            if (!grown) { *status = GIZLANG_FAULT_MEMORY; return NULL; }
            streams = grown; stream_capacity = capacity;
        }
        stream = calloc(1, sizeof(*stream));
        if (!stream) { *status = GIZLANG_FAULT_MEMORY; return NULL; }
        stream->index = stream_count; streams[stream_count++] = stream;
    }
    uint32_t generation = stream->generation, index = stream->index;
    memset(stream, 0, sizeof(*stream));
    stream->generation = generation; stream->index = index; stream->kind = kind;
    if (kind == LISTENER) gizlang_task_listening(1);
    /* Without a context (a connection a Ready set accepts) the set holds it. */
    stream->defer.run = closed_at_end; if (context) gizlang_task_defer(context, &stream->defer);
    return stream;
}

typedef struct { Gizlang_Task *task; int done; Gizlang_IOResult result; } Wait;
static void finished(void *user, Gizlang_IOResult result) {
    Wait *wait = user; wait->result = result; wait->done = 1; gizlang_task_wake(wait->task);
}
/* Suspend until the operation completes; on cancellation, cancel it and still
 * wait, since its callback points into this frame. Returns 0 or the fault. */
static int32_t await(Gizlang_Context *context, Wait *wait, Gizlang_IOOp *operation) {
    int32_t fault = 0;
    while (!wait->done) {
        int32_t status = gizlang_task_park(context);
        if (status && !wait->done) {
            fault = status;
            if (operation) gizlang_io_cancel(operation);
            while (!wait->done) gizlang_task_settle(context);
        }
    }
    return fault;
}
int64_t gizlang_native_work(int32_t *status,Gizlang_Context *context,Gizlang_NativeWork work,void *state){
    Gizlang_WorldServices *world=gizlang_services_context(context);if(!world)return GIZLANG_SERVICES_UNBOUND;
    Gizlang_Task *task=gizlang_task_current(context);if(!task)return GIZLANG_SERVICES_UNBOUND;
    if(gizlang_task_cancelled(task)){*status=GIZLANG_FAULT_CANCELLED;return 0;}
    Wait wait={task,0};Gizlang_IOOp *operation=NULL;
    int32_t error=gizlang_services_work(world,work,state,finished,&wait,&operation);
    if(error)return error;
    *status=await(context,&wait,operation);
    if(*status)return 0;
    // Cancellation observed with completion still cannot approve native work.
    if(wait.result.cancel_requested||gizlang_task_cancelled(task)){*status=GIZLANG_FAULT_CANCELLED;return 0;}
    return wait.result.status;
}
/* Wait deadlines are lazy, as nginx's timers: a stream arms one timer and
 * each wait only moves its deadline. When the timer fires before the deadline
 * it is armed again for the rest; past it, the pending wait is cancelled and
 * ends with UV_ETIMEDOUT. A busy connection so costs a clock read per wait
 * and a timer about once per timeout, not a timer per wait. */
static void expired(void *user, Gizlang_IOResult result);
static void arm(Stream *stream, int64_t delay) {
    stream->due = gizlang_clock_ms() + (delay > 0 ? delay : 0);
    if (gizlang_services_timer(stream->timer_world, (uint64_t)(delay > 0 ? delay : 0), expired, stream, &stream->timer)) stream->timer = NULL;
}
static void expired(void *user, Gizlang_IOResult result) {
    Stream *stream = user; stream->timer = NULL;
    if (stream->closer) { gizlang_task_wake(stream->closer); return; }
    if (result.status || (!stream->waiting && !stream->reader) || (stream->timeout <= 0 && stream->until <= 0)) return;
    int64_t left = stream->deadline - gizlang_clock_ms();
    if (left > 0) { arm(stream, left); return; }
    stream->timed_out = 1;
    if (stream->waiting) gizlang_io_cancel(stream->waiting); else gizlang_task_wake(stream->reader);
}
/* A timer due by the stream's deadline. One armed for a longer wait (the timeout was made shorter since) is cancelled
 * first, as close cancels it, so a short wait after a long one ends on time. */
static void timed(Gizlang_Context *context, Stream *stream) {
    if (stream->timer && stream->due > stream->deadline) {
        stream->closer = gizlang_task_current(context); gizlang_io_cancel(stream->timer);
        while (stream->timer) gizlang_task_settle(context);
        stream->closer = NULL;
    }
    if (!stream->timer) { stream->timer_world = context->world_services; arm(stream, stream->deadline - gizlang_clock_ms()); }
}
/* When a wait that starts now times out: at the stream's timeout or its deadline (until), whichever comes first; 0
 * waits forever. */
static int64_t deadline_of(Stream *stream) {
    int64_t at = stream->timeout > 0 ? gizlang_clock_ms() + stream->timeout : 0;
    return stream->until > 0 && (!at || stream->until < at) ? stream->until : at;
}
/* One control operation (a sync, a truncation) of a file or directory runs at a time; a task that finds another task's
 * operation in flight waits for its turn here. A read or a write that meets one is still refused. It was refused (EBUSY): two tasks that synced one log or one folder at the same
 * time failed, and under load they met often. The stream again, or NULL with *status set when the task was cancelled
 * or the handle was closed meanwhile. Every waiter of the handle wakes when an operation ends and looks again, so
 * one that leaves without an operation of its own holds no other back. */
typedef struct Turn { struct Turn *next; int64_t handle; Gizlang_Task *task; } Turn;
static GIZLANG_TLS Turn *turns;
static void wake_turns(int64_t handle) {
    for (Turn *turn = turns; turn; turn = turn->next) if (turn->handle == handle) gizlang_task_wake(turn->task);
}
static Stream *take_turn(int32_t *status, Gizlang_Context *context, int64_t handle, unsigned kinds, Stream *stream) {
    /* Only behind another control operation: a read in flight may wait without end (a pipe opened as a file, a
     * followed log), and a sync behind it would never run. That one is refused as before. */
    if (!stream->waiting || !stream->controlling || (stream->kind != FILE_STREAM && stream->kind != DIRECTORY)) return stream;
    Turn turn = {turns, handle, gizlang_task_current(context)}; turns = &turn;
    int32_t fault = 0;
    while (stream && stream->waiting && stream->controlling && !stream->closer && !fault) {
        fault = gizlang_task_park(context);
        if (!fault) stream = find(status, handle, kinds);
    }
    for (Turn **at = &turns; *at; at = &(*at)->next) if (*at == &turn) { *at = turn.next; break; }
    if (fault) { *status = fault; return NULL; }
    return stream;
}
static int32_t await_stream(Gizlang_Context *context, Stream *stream, Wait *wait, Gizlang_IOOp *operation) {
    if(stream->kind==FILE_STREAM||stream->kind==DIRECTORY){
        int64_t handle=handle_of(stream);
        stream->waiting=operation;
        int32_t fault=await(context,wait,operation);
        stream->waiting=NULL;stream->controlling=0;
        if(stream->closer)gizlang_task_wake(stream->closer);
        wake_turns(handle);
        return fault;
    }
    int64_t deadline = deadline_of(stream);
    if (!deadline || (stream->kind != TCP_STREAM && stream->kind != PIPE_STREAM && stream->kind != DATAGRAM)) return await(context, wait, operation);
    stream->deadline = deadline; stream->waiting = operation; stream->timed_out = 0;
    timed(context, stream);
    int32_t fault = await(context, wait, operation);
    stream->waiting = NULL;
    if (stream->timed_out && wait->result.status == UV_ECANCELED) wait->result.status = UV_ETIMEDOUT;
    return fault;
}
/* Close the stream's socket, if any, and wait until it has closed. */
static void close_tcp(Gizlang_Context *context, Stream *stream) {
    /* The socket leaves the stream before the wait: the close frees it, and a sibling task that runs before this one
     * resumes (the other half of a tunnel, writing) took the freed socket and the gateway crashed in try_write. */
    Gizlang_TCP *tcp = stream->tcp; Gizlang_UDP *udp = stream->udp; stream->tcp = NULL; stream->udp = NULL;
    Wait wait = {gizlang_task_current(context), 0, {0}};
    if (tcp && !gizlang_services_tcp_close(context->world_services, tcp, finished, &wait)) while (!wait.done) gizlang_task_settle(context);
    wait.done = 0;
    if (udp && !gizlang_services_udp_close(context->world_services, udp, finished, &wait)) while (!wait.done) gizlang_task_settle(context);
}
static void ready_close(Gizlang_Context *context, Ready *ready);
static void child_close(Gizlang_Context *context, Stream *stream);
static void leave_set(Stream *stream);
static void close_stream(Gizlang_Context *context, Stream *stream) {
    /* This close waits below (a file operation, the reader, the socket). A second close of the same handle meanwhile,
     * from a sibling task, freed the stream twice, and two later streams then shared one slot (the database maintainers, the faults
     * partition relay: each relay task closes both of its streams). The handle stays valid until the end, so a
     * woken reader still reads its cancellation. */
    if (stream->closing) return;
    stream->closing = 1;
    /* A sibling task can still borrow a file opened by this task. Deferred
     * cleanup must retain its inbox and capability until that OS operation
     * settles, just as the public close refuses a busy owner. */
    if((stream->kind==FILE_STREAM||stream->kind==DIRECTORY)&&(stream->waiting||stream->positional)){
        stream->closer=gizlang_task_current(context);
        while(stream->waiting||stream->positional)gizlang_task_settle(context);
        stream->closer=NULL;
    }
    gizlang_task_undefer(&stream->defer);
    if (stream->kind == READY && stream->group) { ready_close(context, stream->group); free(stream->group); stream->group = NULL; }
    /* The notice's callback points at this stream: take it back from the channel, or wait for the signal on its way. */
    if (stream->notice) {
        if (gizlang_channel_unwatch(stream->channel, stream->notice)) gizlang_io_signal(stream->notice);
        stream->closer = gizlang_task_current(context);
        while (stream->notice) gizlang_task_settle(context);
        stream->closer = NULL;
    }
    leave_set(stream);
    if (stream->kind == CHILD) {
        child_close(context, stream);
        if (stream->child && stream->child->cgroup) { gizlang_limits_remove(stream->child->cgroup); free(stream->child->cgroup); }
        free(stream->child); stream->child = NULL;
    }
    /* The woken reader still runs its wait loop on this stream: free it only after the reader has left, or the slot
     * that the next create() takes (an accepted connection) is the one that reader parks on (the database maintainers, partition relay). */
    if (stream->reader) {
        stream->ended = UV_ECANCELED; stream->closer = gizlang_task_current(context); gizlang_task_wake(stream->reader);
        while (stream->reader) gizlang_task_settle(context);
        stream->closer = NULL;
    }
    /* The timer's callback points at this stream, which is reused after. */
    if (stream->timer) {
        stream->closer = gizlang_task_current(context); gizlang_io_cancel(stream->timer);
        while (stream->timer) gizlang_task_settle(context);
        stream->closer = NULL;
    }
    if (stream->layer) stream->layer->release(stream->layer_state);
    stream->layer = NULL; stream->layer_state = NULL;
    Gizlang_WorldServices *world = context->world_services;
    if ((stream->kind == DIRECTORY || stream->kind == FILE_STREAM || stream->kind == ENTRIES) && stream->resource) gizlang_services_close(world, stream->resource);
    close_tcp(context, stream);
    free(stream->scratch); stream->scratch = NULL; stream->scratch_size = 0;
    gizlang_buffer_release(stream->inbox); stream->inbox = NULL;
    ahead_free(stream->ahead); stream->ahead = NULL; stream->ahead_size = 0;
    spare_drop(stream);
    free(stream->temporary_path);stream->temporary_path=NULL;
    if (stream->kind == LISTENER) gizlang_task_listening(-1);
    if (stream->kind == SYSTEM && handle_of(stream) == ambient_root) { ambient_root = 0; ambient_world = NULL; }
    stream->kind = FREE; stream->generation++; stream->resource = 0;
    stream->next_free = free_streams; free_streams = stream;
}
static void owned(Gizlang_Context *context, int32_t *status, const void *data, int64_t length, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (length <= 0) return;
    void *copy = gizlang_buffer_allocate(context, (uint64_t)length);
    if (!copy) { *status = GIZLANG_FAULT_MEMORY; return; }
    memcpy(copy, data, (size_t)length); out->address = (uint64_t)(uintptr_t)copy; out->length = length;
}
int64_t gizlang_system_root(int32_t *status, Gizlang_Context *context) {
    Stream *stream = gizlang_task_current(context) ? create(context, status, SYSTEM) : NULL;
    if (!stream) { if (!*status) *status = gizlang_fault_because(GIZLANG_FAULT_TASK, "this context has no task, so it has no System"); return 0; }
    return handle_of(stream);
}
/* The System of this thread's World, which the name `sys` reads (gizlang/system ambient): one handle a World, made at
 * its first use and held by the World, not by the task that asked first. */
int64_t gizlang_system_ambient(int32_t *status, Gizlang_Context *context) {
    Gizlang_WorldServices *world = context ? context->world_services : NULL;
    if (ambient_root && ambient_world != world) {
        int32_t ignored = 0;
        Stream *old = find(&ignored, ambient_root, 1u << SYSTEM);
        if (old) {
            gizlang_task_undefer(&old->defer);
            old->kind = FREE; old->generation++; old->resource = 0;
            old->next_free = free_streams; free_streams = old;
        }
        ambient_root = 0; ambient_world = NULL;
    }
    if (!ambient_root) {
        Stream *stream = create(NULL, status, SYSTEM);
        if (!stream) { if (!*status) *status = GIZLANG_FAULT_MEMORY; return 0; }
        ambient_root = handle_of(stream);
        ambient_world = world;
        if (context && gizlang_task_current(context)) gizlang_task_defer_root(context, &stream->defer);
    }
    return ambient_root;
}
/* A directory, relative to the working directory or absolute, with read,
 * write, create and truncate rights: System holds the process's authority,
 * and what it hands out is confined below the directory (docs/internals/system.md). */
int64_t gizlang_system_directory(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    char path[GIZLANG_FS_PATH_BYTES];
    if (!gizlang_cstring(path, sizeof(path), address, length) || !path[0]) return UV_EINVAL;
    int fd = open(path, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    if (fd < 0) return uv_translate_sys_error(errno);
    Gizlang_FSCap capability = 0;
    int32_t error = gizlang_services_fs_grant(context->world_services, fd, GIZLANG_FS_READ | GIZLANG_FS_WRITE | GIZLANG_FS_CREATE | GIZLANG_FS_TRUNCATE, &capability);
    close(fd);
    if (error) return error;
    Stream *stream = create(context, status, DIRECTORY);
    if (!stream) { gizlang_services_close(context->world_services, capability); return 0; }
    stream->resource = capability; return handle_of(stream);
}
/* The wall clock in milliseconds since 1970-01-01 UTC. */
int64_t gizlang_system_time(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    gizlang_inputs_unseen("time");
    struct timespec now; clock_gettime(CLOCK_REALTIME, &now);
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}
/* The memory of process PID (0: this process) and its peak, in bytes: Linux VmRSS and VmHWM (/proc; the peak counts
 * from exec, where getrusage's ru_maxrss kept the parent's peak before it), macOS its physical footprint and that
 * footprint's peak (proc_pid_rusage, what the system counts for memory pressure), Windows its working set and peak.
 * A negative libuv code when the process is gone or not readable. */
static int process_memory(int64_t pid, int64_t *resident, int64_t *peak) {
    *resident = 0; *peak = 0;
#if defined(__linux__)
    char path[64], line[256];
    if (pid) snprintf(path, sizeof path, "/proc/%lld/status", (long long)pid); else snprintf(path, sizeof path, "/proc/self/status");
    FILE *file = fopen(path, "r"); if (!file) return -errno;
    int found = 0;
    while (fgets(line, sizeof line, file)) {
        if (!strncmp(line, "VmRSS:", 6)) { *resident = strtoll(line + 6, NULL, 10) * 1024; found |= 1; }
        if (!strncmp(line, "VmHWM:", 6)) { *peak = strtoll(line + 6, NULL, 10) * 1024; found |= 2; }
    }
    fclose(file);
    return found == 3 ? 0 : UV_ENOENT;
#elif defined(__APPLE__)
    struct rusage_info_v4 info;
    if (proc_pid_rusage(pid ? (int)pid : getpid(), RUSAGE_INFO_V4, (rusage_info_t *)&info) != 0) return -errno;
    *resident = (int64_t)info.ri_phys_footprint; *peak = (int64_t)info.ri_lifetime_max_phys_footprint;
    return 0;
#elif defined(_WIN32)
    HANDLE process = pid ? OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, (DWORD)pid) : GetCurrentProcess();
    if (!process) return UV_ESRCH;
    PROCESS_MEMORY_COUNTERS counters; BOOL read = K32GetProcessMemoryInfo(process, &counters, sizeof counters);
    if (pid) CloseHandle(process);
    if (!read) return UV_EACCES;
    *resident = (int64_t)counters.WorkingSetSize; *peak = (int64_t)counters.PeakWorkingSetSize;
    return 0;
#else
    (void)pid; return UV_ENOSYS;
#endif
}
/* The bytes this process read from and wrote to storage: Linux /proc/self/io, macOS proc_pid_rusage, Windows its I/O
 * counters (all reads and writes, not only storage's). */
static int process_io(int64_t *read, int64_t *written) {
    *read = 0; *written = 0;
#if defined(__linux__)
    FILE *file = fopen("/proc/self/io", "r"); if (!file) return -errno;
    char line[128];
    while (fgets(line, sizeof line, file)) {
        if (!strncmp(line, "read_bytes:", 11)) *read = strtoll(line + 11, NULL, 10);
        if (!strncmp(line, "write_bytes:", 12)) *written = strtoll(line + 12, NULL, 10);
    }
    fclose(file); return 0;
#elif defined(__APPLE__)
    struct rusage_info_v4 info;
    if (proc_pid_rusage(getpid(), RUSAGE_INFO_V4, (rusage_info_t *)&info) != 0) return -errno;
    *read = (int64_t)info.ri_diskio_bytesread; *written = (int64_t)info.ri_diskio_byteswritten; return 0;
#elif defined(_WIN32)
    IO_COUNTERS counters; if (!GetProcessIoCounters(GetCurrentProcess(), &counters)) return UV_EACCES;
    *read = (int64_t)counters.ReadTransferCount; *written = (int64_t)counters.WriteTransferCount; return 0;
#else
    return UV_ENOSYS;
#endif
}
/* System.usage's process part. */
typedef struct {int64_t resident,peak,user_micros,system_micros,read,written,error;} Gizlang_ProcessUsage;
void gizlang_system_process_usage(int32_t *status,Gizlang_Context *context,int64_t system,Gizlang_ProcessUsage *out){
    (void)context; *out=(Gizlang_ProcessUsage){0};if(!find(status,system,1u<<SYSTEM))return;
#ifdef _WIN32
    FILETIME created,ended,kernel,user;
    if(!GetProcessTimes(GetCurrentProcess(),&created,&ended,&kernel,&user)){out->error=uv_translate_sys_error(GetLastError());return;}
    out->user_micros=(int64_t)((((uint64_t)user.dwHighDateTime<<32)|user.dwLowDateTime)/10);
    out->system_micros=(int64_t)((((uint64_t)kernel.dwHighDateTime<<32)|kernel.dwLowDateTime)/10);
#else
    struct rusage usage;if(getrusage(RUSAGE_SELF,&usage)<0){out->error=-errno;return;}
    out->user_micros=(int64_t)usage.ru_utime.tv_sec*1000000+usage.ru_utime.tv_usec;
    out->system_micros=(int64_t)usage.ru_stime.tv_sec*1000000+usage.ru_stime.tv_usec;
#endif
    int error=process_memory(0,&out->resident,&out->peak);if(!error)error=process_io(&out->read,&out->written);
    out->error=error;
}
/* System.memoryOf: another process's memory (process_memory). */
typedef struct {int64_t resident,peak,error;} Gizlang_ProcessMemory;
void gizlang_system_process_memory(int32_t *status,Gizlang_Context *context,int64_t system,int64_t pid,Gizlang_ProcessMemory *out){
    (void)context; *out=(Gizlang_ProcessMemory){0};if(!find(status,system,1u<<SYSTEM))return;
    if(pid<=0){out->error=UV_EINVAL;return;}
    out->error=process_memory(pid,&out->resident,&out->peak);
}
#ifdef _WIN32
/* WIDE (LENGTH wide characters, or -1 up to its NUL) as UTF-8 in OUT, ROOM bytes ended by a NUL ("" when it does not
 * fit); its length. */
static int utf8_of(const wchar_t *wide, int length, char *out, int room) {
    int n = WideCharToMultiByte(CP_UTF8, 0, wide, length, out, room - 1, NULL, NULL);
    if (n < 0) n = 0;
    if (length == -1 && n > 0) n -= 1;
    out[n] = 0; return n;
}
/* The REG_SZ value NAME of key PATH under HKEY_LOCAL_MACHINE as UTF-8 in OUT, or "". */
static void machine_registry_text(const wchar_t *path, const wchar_t *name, char *out, int room) {
    wchar_t value[256]; DWORD size = sizeof value; out[0] = 0;
    if (RegGetValueW(HKEY_LOCAL_MACHINE, path, name, RRF_RT_REG_SZ, NULL, value, &size) == ERROR_SUCCESS) utf8_of(value, -1, out, room);
}
#endif
/* One line of the CPU text: "SPEED USER NICE SYS IDLE IRQ MODEL", MHz and milliseconds. */
static void cpu_line(char **text, size_t *used, size_t *room, int64_t speed, uint64_t user, uint64_t nice, uint64_t sys,
                     uint64_t idle, uint64_t irq, const char *model) {
    if (!*text) return;
    size_t need = 128 + strlen(model);
    if (*used + need > *room) {
        size_t grown = (*room + need) * 2; char *more = realloc(*text, grown);
        if (!more) { free(*text); *text = NULL; return; }
        *text = more; *room = grown;
    }
    *used += (size_t)snprintf(*text + *used, *room - *used, "%lld %llu %llu %llu %llu %llu %s\n", (long long)speed,
                              (unsigned long long)user, (unsigned long long)nice, (unsigned long long)sys,
                              (unsigned long long)idle, (unsigned long long)irq, model);
}
/* System.cpuInfo: one line a CPU, "SPEED USER NICE SYS IDLE IRQ MODEL" (MHz and milliseconds, as Node's os.cpus): Linux
 * /proc/stat, /proc/cpuinfo and cpufreq, macOS the host's processor load and sysctl, Windows the processor performance
 * counters and the registry. */
void gizlang_system_cpus(int32_t *status,Gizlang_Context *context,int64_t system,Gizlang_OwnedSlice *out){
    *out=(Gizlang_OwnedSlice){0};if(!find(status,system,1u<<SYSTEM))return;
    size_t room = 4096, used = 0; char *text = malloc(room);
#if defined(__linux__)
    const uint64_t tick = 1000 / (uint64_t)(sysconf(_SC_CLK_TCK) > 0 ? sysconf(_SC_CLK_TCK) : 100);
    char models[256][128]; int named = 0; char line[1024];
    FILE *info = fopen("/proc/cpuinfo", "r");
    while (info && fgets(line, sizeof line, info) && named < 256) {
        if (strncmp(line, "model name", 10) != 0) continue;
        const char *value = strchr(line, ':'); if (!value) continue;
        value += value[1] == ' ' ? 2 : 1;
        snprintf(models[named], sizeof models[named], "%.*s", (int)strcspn(value, "\n"), value); named++;
    }
    if (info) fclose(info);
    FILE *stat = fopen("/proc/stat", "r");
    while (stat && fgets(line, sizeof line, stat)) {
        unsigned cpu; unsigned long long user, nice, sys, idle, wait, irq;
        if (strncmp(line, "cpu", 3) != 0 || line[3] < '0' || line[3] > '9') continue;
        if (sscanf(line + 3, "%u %llu %llu %llu %llu %llu %llu", &cpu, &user, &nice, &sys, &idle, &wait, &irq) != 7) continue;
        char path[96]; snprintf(path, sizeof path, "/sys/devices/system/cpu/cpu%u/cpufreq/scaling_cur_freq", cpu);
        long long khz = 0; FILE *frequency = fopen(path, "r");
        if (frequency) { if (fscanf(frequency, "%lld", &khz) != 1) khz = 0; fclose(frequency); }
        cpu_line(&text, &used, &room, khz / 1000, user * tick, nice * tick, sys * tick, idle * tick, irq * tick,
                 (int)cpu < named ? models[cpu] : named ? models[0] : "unknown");
    }
    if (stat) fclose(stat);
#elif defined(__APPLE__)
    natural_t count = 0; processor_info_array_t loads = NULL; mach_msg_type_number_t size = 0;
    if (host_processor_info(mach_host_self(), PROCESSOR_CPU_LOAD_INFO, &count, &loads, &size) == KERN_SUCCESS) {
        const uint64_t tick = 1000 / (uint64_t)(sysconf(_SC_CLK_TCK) > 0 ? sysconf(_SC_CLK_TCK) : 100);
        char model[256] = "unknown"; size_t model_size = sizeof model; uint64_t hertz = 0; size_t hertz_size = sizeof hertz;
        if (sysctlbyname("machdep.cpu.brand_string", model, &model_size, NULL, 0) != 0) strcpy(model, "unknown");
        if (sysctlbyname("hw.cpufrequency", &hertz, &hertz_size, NULL, 0) != 0) hertz = 0;
        const processor_cpu_load_info_data_t *each = (const processor_cpu_load_info_data_t *)loads;
        for (natural_t i = 0; i < count; i++)
            cpu_line(&text, &used, &room, (int64_t)(hertz / 1000000), (uint64_t)each[i].cpu_ticks[CPU_STATE_USER] * tick,
                     (uint64_t)each[i].cpu_ticks[CPU_STATE_NICE] * tick, (uint64_t)each[i].cpu_ticks[CPU_STATE_SYSTEM] * tick,
                     (uint64_t)each[i].cpu_ticks[CPU_STATE_IDLE] * tick, 0, model);
        vm_deallocate(mach_task_self(), (vm_address_t)loads, (vm_size_t)size * sizeof(integer_t));
    }
#elif defined(_WIN32)
    /* SYSTEM_PROCESSOR_PERFORMANCE_INFORMATION of NtQuerySystemInformation (class 8); its kernel time holds the idle time. */
    typedef struct { LARGE_INTEGER idle, kernel, user, dpc, interrupt; ULONG interrupts; } Performance;
    typedef LONG (WINAPI *Query)(int, void *, ULONG, ULONG *);
    Query query = (Query)(void *)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "NtQuerySystemInformation");
    const DWORD count = GetActiveProcessorCount(ALL_PROCESSOR_GROUPS);
    Performance *each = count ? calloc(count, sizeof *each) : NULL; ULONG got = 0;
    if (query && each && query(8, each, (ULONG)(count * sizeof *each), &got) == 0) {
        for (DWORD i = 0; i < got / sizeof *each; i++) {
            wchar_t path[96]; char model[256]; DWORD mhz = 0, size = sizeof mhz;
            swprintf(path, 96, L"HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\%lu", (unsigned long)i);
            machine_registry_text(path, L"ProcessorNameString", model, sizeof model);
            if (RegGetValueW(HKEY_LOCAL_MACHINE, path, L"~MHz", RRF_RT_REG_DWORD, NULL, &mhz, &size) != ERROR_SUCCESS) mhz = 0;
            cpu_line(&text, &used, &room, mhz, (uint64_t)each[i].user.QuadPart / 10000, 0,
                     (uint64_t)(each[i].kernel.QuadPart - each[i].idle.QuadPart) / 10000, (uint64_t)each[i].idle.QuadPart / 10000,
                     (uint64_t)each[i].interrupt.QuadPart / 10000, model[0] ? model : "unknown");
        }
    }
    free(each);
#endif
    if(!text){*status=GIZLANG_FAULT_MEMORY;return;}
    owned(context,status,text,(int64_t)used,out);free(text);
}
/* 64 bits from the operating system's random source. The bits come from a per-thread pool of OS random bytes filled
 * 256 at a time: one getentropy call per word was a system call on every SQL statement (db/server/server.giz runStatement
 * seeds each one). A forked child drops the pool (entropy_forked), or parent and child would hand out the same words. */
static GIZLANG_TLS uint64_t entropy_pool[32];
static GIZLANG_TLS int entropy_left;
static atomic_uint entropy_epoch;
static GIZLANG_TLS unsigned entropy_seen;
static void entropy_forked(void) { atomic_fetch_add(&entropy_epoch, 1); }
static pthread_once_t entropy_once = PTHREAD_ONCE_INIT;
static void entropy_install(void) { pthread_atfork(NULL, NULL, entropy_forked); }
uint64_t gizlang_system_entropy(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    pthread_once(&entropy_once, entropy_install);
    unsigned epoch = atomic_load(&entropy_epoch);
    if (entropy_left == 0 || entropy_seen != epoch) {
        if (getentropy(entropy_pool, sizeof(entropy_pool)) != 0) { entropy_left = 0; *status = GIZLANG_FAULT_MEMORY; return 0; }
        entropy_left = 32; entropy_seen = epoch;
    }
    entropy_left -= 1; uint64_t bits = entropy_pool[entropy_left]; entropy_pool[entropy_left] = 0;
    return bits;
}
/* The secure OS bytes primitive: one allocation, filled by synchronous
 * OS randomness (getentropy, 256 bytes a call) in bounded chunks; never return partial bytes.
 * Result layout matches sdk/core/system.giz RandomBytes (bytes, error). */
typedef struct { Gizlang_OwnedSlice data; int64_t error; } Gizlang_RandomBytes;
void gizlang_system_random_bytes(int32_t *status, Gizlang_Context *context,
        int64_t system, int64_t count, Gizlang_RandomBytes *out) {
    memset(out, 0, sizeof(*out));
    if (!find(status, system, 1u << SYSTEM)) return;
    gizlang_inputs_unseen("random");
    if (count < 0) { out->error = UV_EINVAL; return; }
    if (!count) return;
    void *data = gizlang_buffer_allocate(context, (uint64_t)count);
    if (!data) { *status = GIZLANG_FAULT_MEMORY; return; }
    size_t done = 0;
    while (done < (uint64_t)count) {
        size_t chunk = (uint64_t)count - done;
        if (chunk > RANDOM_READ_MAX_BYTES) chunk = RANDOM_READ_MAX_BYTES;
        int error = getentropy((char *)data + done, chunk) ? -errno : 0;
        if (error) {
            out->error = error;
            gizlang_buffer_free(context, data); return;
        }
        done += chunk;
    }
    out->data.address = (uint64_t)(uintptr_t)data;
    out->data.length = count;
}
int64_t gizlang_system_argument_count(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)context; return find(status, system, 1u << SYSTEM) ? argument_count : 0;
}
void gizlang_system_argument(int32_t *status, Gizlang_Context *context, int64_t system, int64_t index, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!find(status, system, 1u << SYSTEM)) return;
    if (index < 0 || index >= argument_count) { *status = 1; return; }
    owned(context, status, argument_values[index], (int64_t)strlen(argument_values[index]), out);
}
static const char *variable(int32_t *status, int64_t system, int64_t address, int64_t length) {
    static GIZLANG_TLS char name[GIZLANG_FS_PATH_BYTES];
    if (!find(status, system, 1u << SYSTEM)) return NULL;
    const char *text = gizlang_cstring(name, sizeof(name), address, length);
    if (!text) return NULL;
#ifdef _WIN32
    static GIZLANG_TLS char wide_value_utf8[32768];
    wchar_t wname[GIZLANG_FS_PATH_BYTES];
    int wn = MultiByteToWideChar(CP_UTF8, 0, text, -1, wname, (int)(sizeof(wname) / sizeof(wname[0])));
    const wchar_t *wval = wn > 0 ? _wgetenv(wname) : NULL;
    const char *value = NULL;
    if (wval) {
        if (wval[0] == L'\0') {
            wide_value_utf8[0] = '\0';
            value = wide_value_utf8;
        } else if (utf8_of(wval, -1, wide_value_utf8, (int)sizeof(wide_value_utf8)) > 0) {
            value = wide_value_utf8;
        }
    }
#else
    const char *value = getenv(text);
#endif
    char seen[2 * GIZLANG_FS_PATH_BYTES + 2]; int n = snprintf(seen, sizeof(seen), value ? "%s=%s" : "%s", text, value ? value : "");
    gizlang_inputs_note('e', -1, seen, n < 0 ? 0 : (size_t)n < sizeof(seen) ? (size_t)n : sizeof(seen) - 1);
    return value;
}
bool gizlang_system_has_environment(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    (void)context; return variable(status, system, address, length) != NULL;
}
void gizlang_system_environment(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, Gizlang_OwnedSlice *out) {
    const char *value = variable(status, system, address, length);
    out->address = 0; out->length = 0;
    if (value) owned(context, status, value, (int64_t)strlen(value), out);
}
/* System.environmentVariables: every variable as NAME=VALUE entries, each ended by a NUL, UTF-8 on every OS (Windows'
 * environ is the ANSI code page, so its wide block is read there). Each entry is noted, as a read of one name is. */
void gizlang_system_environment_all(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!find(status, system, 1u << SYSTEM)) return;
    size_t room = 1, used = 0;
#ifdef _WIN32
    wchar_t *block = GetEnvironmentStringsW();
    for (wchar_t *at = block; at && *at; at += wcslen(at) + 1) room += wcslen(at) * 3 + 1;
    char *text = malloc(room);
    // Entries that start with '=' are the shell's hidden per-drive folders, not variables.
    for (wchar_t *at = block; text && at && *at; at += wcslen(at) + 1) {
        if (at[0] == L'=' || !wcschr(at, L'=')) continue;
        int n = utf8_of(at, -1, text + used, (int)(room - used)); if (n <= 0) continue;
        gizlang_inputs_note('e', -1, text + used, (size_t)n); used += (size_t)n + 1;
    }
    if (block) FreeEnvironmentStringsW(block);
#else
    for (char **at = environ; at && *at; at++) room += strlen(*at) + 1;
    char *text = malloc(room);
    for (char **at = environ; text && at && *at; at++) {
        const char *equals = strchr(*at, '='); if (!equals || equals == *at) continue;
        size_t n = strlen(*at); memcpy(text + used, *at, n + 1);
        gizlang_inputs_note('e', -1, text + used, n); used += n + 1;
    }
#endif
    if (!text) { *status = GIZLANG_FAULT_MEMORY; return; }
    owned(context, status, text, (int64_t)used, out); free(text);
}

int64_t gizlang_system_open(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length, int64_t mode) {
    Stream *parent = find(status, directory, 1u << DIRECTORY);
    if (!parent) return 0;
    if (mode <= 0 || mode > GIZLANG_FS_OPEN_MASK || !gizlang_span_ok(address, length) || length <= 0 || length > GIZLANG_FS_PATH_BYTES) return GIZLANG_FS_PATH;
    Gizlang_File file = 0;
    int32_t error = gizlang_services_fs_open(context->world_services, parent->resource, (const char *)(uintptr_t)address, (uint32_t)length, (uint32_t)mode, &file);
    if (error) return error;
    Stream *stream = create(context, status, FILE_STREAM);
    if (!stream) { gizlang_services_close(context->world_services, file); return 0; }
    stream->resource = file; return handle_of(stream);
}
/* The file PATH opened by the process's authority (fs.c gizlang_fs_open_path), a stream as Dir.open's is. */
int64_t gizlang_system_open_path(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t mode) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    if (mode <= 0 || mode > GIZLANG_FS_OPEN_MASK) return GIZLANG_FS_PATH;
    char path[GIZLANG_FS_PATH_BYTES];
    if (!gizlang_cstring(path, sizeof(path), address, length) || !path[0]) return UV_EINVAL;
    Gizlang_File file = 0;
    int32_t error = gizlang_services_fs_open_path(context->world_services, path, (uint32_t)length, (uint32_t)mode, &file);
    if (error) return error;
    Stream *stream = create(context, status, FILE_STREAM);
    if (!stream) { gizlang_services_close(context->world_services, file); return 0; }
    stream->resource = file; return handle_of(stream);
}
/* Whether the OS open-file description of FD allows the access MODE asks (1 read, 2 write): an import or a grant
 * never gives an access the descriptor lacks. */
static int64_t descriptor_access(int fd){
    int flags=fcntl(fd,F_GETFL);if(flags<0)return 0;int access=flags&O_ACCMODE;
    return (access==O_RDONLY||access==O_RDWR?1:0)|(access==O_WRONLY||access==O_RDWR?2:0);
}
static int descriptor_allows(int fd,int64_t mode){return (descriptor_access(fd)&mode)==mode;}
/* What descriptor FD is: a terminal, a file (a regular file or another device), a pipe (a fifo or a stream socket) or a
 * datagram socket. HANDLE_UNKNOWN when it is closed or none of these. */
enum { HANDLE_UNKNOWN, HANDLE_FILE, HANDLE_TTY, HANDLE_PIPE, HANDLE_DATAGRAM };
static int handle_kind(int fd) {
#if defined(_WIN32)
    HANDLE handle = (HANDLE)_get_osfhandle(fd); DWORD mode;
    if (handle == INVALID_HANDLE_VALUE) return HANDLE_UNKNOWN;
    switch (GetFileType(handle)) {
    case FILE_TYPE_DISK: return HANDLE_FILE;
    case FILE_TYPE_PIPE: return HANDLE_PIPE;
    case FILE_TYPE_CHAR: return GetConsoleMode(handle, &mode) ? HANDLE_TTY : HANDLE_FILE;
    default: return HANDLE_UNKNOWN;
    }
#else
    if (isatty(fd)) return HANDLE_TTY;
    struct stat info; if (fstat(fd, &info) < 0) return HANDLE_UNKNOWN;
    if (S_ISREG(info.st_mode) || S_ISCHR(info.st_mode)) return HANDLE_FILE;
    if (S_ISFIFO(info.st_mode)) return HANDLE_PIPE;
    if (!S_ISSOCK(info.st_mode)) return HANDLE_UNKNOWN;
    int type; socklen_t length = sizeof type;
    if (getsockopt(fd, SOL_SOCKET, SO_TYPE, &type, &length)) return HANDLE_UNKNOWN;
    if (type == SOCK_STREAM) return HANDLE_PIPE;
    /* A Unix datagram socket is an IPC channel too (a parent's channel of messages). */
    struct sockaddr_storage address; length = sizeof address;
    if (getsockname(fd, (struct sockaddr *)&address, &length)) return HANDLE_UNKNOWN;
    return address.ss_family == AF_UNIX ? HANDLE_PIPE : type == SOCK_DGRAM ? HANDLE_DATAGRAM : HANDLE_UNKNOWN;
#endif
}
/* A socket or pipe stream given to a child: the child gets the OS descriptor with all its access, so a stream narrowed
 * below that access (an import or duplicate with less) is refused, as a narrowed file grant is. 0, or a negative code. */
static int64_t stream_grant(Gizlang_Context *context,Stream *source,int64_t need,int *fd){
    int error=gizlang_services_unix_descriptor(context->world_services,source->tcp,fd);if(error)return error;
    int64_t os=descriptor_access(*fd);
    if((os&need)!=need)return UV_EACCES;
    if(source->access&&(os&~source->access))return UV_EACCES;
    return 0;
}
/* Import a descriptor returned by an OS ABI into ordinary task-owned I/O.
 * Duplicate it, preserving the caller's original descriptor ownership. */
int64_t gizlang_system_import_descriptor(int32_t *status,Gizlang_Context *context,int64_t system,int64_t fd,int64_t mode){
    if(!find(status,system,1u<<SYSTEM))return 0;
    /* POLLED (32): a device that polls is a stream too, read when epoll says it is ready (/dev/fuse: a blocking read in
     * the file pool held one of its threads, and each request cost two thread hops). */
    const int64_t polled=32;const int64_t access=mode&~polled;
    if(fd<0||fd>INT32_MAX||access<1||access>3||(mode&~(polled|3)))return UV_EINVAL;
    /* A socket or fifo (an IPC channel, a pipe end) is a stream, which reads and writes at once: as a file, the reader
     * task's wait turned every write away with EBUSY (a cluster worker's first process.send). */
    int kind=handle_kind((int)fd);
    if(kind==HANDLE_PIPE||(mode&polled)){
        if(!descriptor_allows((int)fd,access))return UV_EACCES;
        Stream *stream=create(context,status,PIPE_STREAM);if(!stream)return 0;
        int error=gizlang_services_standard(context->world_services,(int)fd,&stream->tcp);
        if(error){close_stream(context,stream);return error;}
        stream->access=access;
        if(fd==1)stream->is_stdout=1;
        return handle_of(stream);
    }
    Gizlang_File file=0;int error=gizlang_services_file_grant(context->world_services,(int)fd,(uint32_t)mode,&file);
    if(error)return error;
    Stream *stream=create(context,status,FILE_STREAM);
    if(!stream){gizlang_services_close(context->world_services,file);return 0;}
    stream->resource=file;stream->offset=-1;if(fd==1)stream->is_stdout=1;return handle_of(stream);
}
int64_t gizlang_system_duplicate(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t mode){
    Stream *source=find(status,handle,1u<<FILE_STREAM|1u<<TCP_STREAM|1u<<PIPE_STREAM);
    if(!source)return 0;
    if(mode<1||mode>3)return UV_EINVAL;
    /* An imported socket or pipe duplicates as one, with at most its own access; other streams do not duplicate. */
    if(source->kind==PIPE_STREAM&&source->access){
        if((source->access&mode)!=mode)return UV_EACCES;
        int fd=-1;int error=gizlang_services_unix_descriptor(context->world_services,source->tcp,&fd);if(error)return error;
        Stream *stream=create(context,status,PIPE_STREAM);if(!stream)return 0;
        error=gizlang_services_standard(context->world_services,fd,&stream->tcp);
        if(error){close_stream(context,stream);return error;}
        stream->access=mode;return handle_of(stream);
    }
    if(source->kind!=FILE_STREAM)return UV_EINVAL;
    if(source->closer)return UV_EBUSY;
    int fd=-1;int error=gizlang_services_file_descriptor(context->world_services,source->resource,(uint32_t)mode,&fd);
    if(error)return error;
    Gizlang_File file=0;error=gizlang_services_file_grant(context->world_services,fd,(uint32_t)mode,&file);
    if(error)return error;
    Stream *stream=create(context,status,FILE_STREAM);
    if(!stream){gizlang_services_close(context->world_services,file);return 0;}
    stream->resource=file;stream->offset=source->offset;return handle_of(stream);
}
/* An open file's size, last modification (milliseconds since 1970 UTC) and
 * read position; a negative code on failure. */
int64_t gizlang_system_file_size(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return 0;
    uint64_t size = 0; int64_t modified = 0;
    int32_t error = gizlang_services_fs_info(context->world_services, file->resource, &size, &modified);
    return error ? error : (int64_t)size;
}
int64_t gizlang_system_file_modified(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return 0;
    uint64_t size = 0; int64_t modified = 0;
    int32_t error = gizlang_services_fs_info(context->world_services, file->resource, &size, &modified);
    return error ? error : modified;
}
/* File.lock: 1 when this process now holds the file's lock, 0 when another
 * does; a negative code on failure. */
int64_t gizlang_system_file_lock(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return 0;
    int32_t taken = 0;
    int32_t error = gizlang_services_fs_lock(context->world_services, file->resource, &taken);
    return error ? error : taken;
}
/* File.lockWait: waits for the file's lock on a worker thread (flock without LOCK_NB), so the task parks and its
 * thread runs others; 1 once this process holds it, or a negative code. */
static int32_t lock_wait(void *state) {
    int fd = *(int *)state;
    int r;
    do { r = flock(fd, LOCK_EX); } while (r < 0 && errno == EINTR);
    return r == 0 ? 1 : -errno;
}
int64_t gizlang_system_file_lock_wait(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return 0;
    if (file->closing) return UV_EBADF;
    int fd = -1;
    int32_t error = gizlang_services_file_descriptor(context->world_services, file->resource, 0, &fd);
    if (error) return error;
    /* Keep the descriptor alive across the blocking pool call so concurrent close() waits instead of closing a live fd. */
    file->positional++;
    int64_t result = gizlang_native_work(status, context, lock_wait, &fd);
    if (!*status && result == GIZLANG_SERVICES_UNBOUND) result = lock_wait(&fd);
    file->positional--;
    if (!file->positional && file->closer) gizlang_task_wake(file->closer);
    return *status ? 0 : result;
}
int64_t gizlang_system_timeout(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t milliseconds) {
    (void)context;
    /* A socket, a pipe or a POLLED device. Only TCP was taken: a timeout on the FUSE io_uring eventfd faulted the mount's
     * ring task, and every request the kernel then queued on the ring waited for an answer forever (10/17). */
    Stream *stream = find(status, handle, 1u << TCP_STREAM | 1u << PIPE_STREAM | 1u << DATAGRAM);
    if (!stream) return 0;
    if (milliseconds < 0) return GIZLANG_IO_ARGUMENT;
    stream->timeout = milliseconds; return 0;
}
int64_t gizlang_system_seek(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t offset) {
    (void)context;
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return 0;
    if(file->waiting||file->closer)return UV_EBUSY;
    if (offset < 0) return GIZLANG_IO_ARGUMENT;
    file->offset = offset; return 0;
}
int64_t gizlang_system_make(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length) {
    Stream *parent = find(status, directory, 1u << DIRECTORY);
    if (!parent) return 0;
    if (!gizlang_span_ok(address, length) || length <= 0 || length > GIZLANG_FS_PATH_BYTES) return GIZLANG_FS_PATH;
    return gizlang_services_fs_make(context->world_services, parent->resource, (const char *)(uintptr_t)address, (uint32_t)length);
}
int64_t gizlang_system_remove(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length) {
    Stream *parent = find(status, directory, 1u << DIRECTORY);
    if (!parent) return 0;
    if (!gizlang_span_ok(address, length) || length <= 0 || length > GIZLANG_FS_PATH_BYTES) return GIZLANG_FS_PATH;
    return gizlang_services_fs_remove(context->world_services, parent->resource, (const char *)(uintptr_t)address, (uint32_t)length);
}
int64_t gizlang_system_touch(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t address, int64_t length) {
    Stream *parent = find(status, directory, 1u << DIRECTORY);
    if (!parent) return 0;
    if (!gizlang_span_ok(address, length) || length <= 0 || length > GIZLANG_FS_PATH_BYTES) return GIZLANG_FS_PATH;
    return gizlang_services_fs_touch(context->world_services, parent->resource, (const char *)(uintptr_t)address, (uint32_t)length);
}
/* Entry names joined by '/'; on failure empty, with the code for `failure`. */
int64_t gizlang_system_entries(int32_t *status,Gizlang_Context *context,int64_t directory,int64_t address,int64_t length){
    Stream *parent=find(status,directory,1u<<DIRECTORY);if(!parent)return 0;
    if(!gizlang_span_ok(address,length)||length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    Stream *cursor=create(context,status,ENTRIES);if(!cursor)return 0;
    int32_t error=gizlang_services_fs_entries(context->world_services,parent->resource,(const char *)(uintptr_t)address,(uint32_t)length,&cursor->resource);
    if(error){close_stream(context,cursor);return error;}return handle_of(cursor);
}
void gizlang_system_entries_read(int32_t *status, Gizlang_Context *context, int64_t directory, int64_t limit, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Stream *parent = find(status, directory, 1u << ENTRIES);
    if (!parent) return;
    /* POSIX readdir() on a shared DIR* is not thread-safe: reject concurrent reads on the same ENTRIES cursor. */
    if (parent->controlling || parent->closing) { parent->error = UV_EBUSY; return; }
    parent->controlling = 1;
    char *names = NULL; size_t size = 0;
    int32_t error = limit<1||limit>GIZLANG_FS_ENTRIES_MAX?UV_EINVAL:gizlang_services_fs_entries_read(context->world_services,parent->resource,(uint32_t)limit,&names,&size);
    parent->controlling = 0;
    if (parent->closer) gizlang_task_wake(parent->closer);
    parent->error = error;
    if (!error) owned(context, status, names, (int64_t)size, out);
    free(names);
}
/* Read ahead: once on, the runtime reads a connection whenever data
 * arrives (io.h gizlang_tcp_stream), into a buffer that grows to AHEAD_MOST
 * and pauses reading while full; reads take from it. A connection with no
 * bytes ahead holds no buffer: a read lands in the thread's scratch, and only
 * the bytes it got are kept, so an idle keep-alive connection holds no read
 * buffer (16 KiB each made 2,000 idle connections hold 33 MB). */
/* AHEAD_MOST holds a whole request at gizlang/http's limits. */
enum { AHEAD_FIRST = 16384, AHEAD_MOST = 1 << 25, AHEAD_ROOM = 4096, AHEAD_HAND = 65536 };
/* A loop thread reads one connection at a time: give, then take. */
static GIZLANG_TLS char ahead_scratch[AHEAD_FIRST];
static void ready_push(Stream *stream);
static void ahead_give(void *user, char **base, size_t *size) {
    Stream *stream = user;
    if (!stream->ahead) { *base = ahead_scratch; *size = sizeof ahead_scratch; return; }
    if (stream->ahead_start == stream->ahead_end) stream->ahead_start = stream->ahead_end = 0;
    /* Bytes are moved to the front only when that frees at least half the buffer: a full buffer that a slow reader
     * empties 64 KiB at a time would else be moved whole for each 64 KiB (quadratic). Short of room, reading pauses
     * until the reader has taken everything (ahead_wait). */
    if (stream->ahead_size - stream->ahead_end < AHEAD_ROOM && stream->ahead_start > 0 && stream->ahead_start >= stream->ahead_size / 2) {
        memmove(stream->ahead, stream->ahead + stream->ahead_start, stream->ahead_end - stream->ahead_start);
        stream->ahead_end -= stream->ahead_start; stream->ahead_start = 0;
    }
    if (stream->ahead_size - stream->ahead_end < AHEAD_ROOM && stream->ahead_size < AHEAD_MOST) {
        size_t grown = stream->ahead_size * 2 < AHEAD_FIRST ? AHEAD_FIRST : stream->ahead_size * 2;
        if (grown < stream->ahead_hint) grown = stream->ahead_hint;
        char *larger = ahead_resize(stream->ahead, grown, &stream->ahead_size);
        if (larger) stream->ahead = larger;
    }
    if (stream->ahead_size - stream->ahead_end < AHEAD_ROOM) { *base = NULL; *size = 0; stream->ahead_paused = 1; return; }
    *base = stream->ahead + stream->ahead_end; *size = stream->ahead_size - stream->ahead_end;
}
static void ahead_take(void *user, int64_t count) {
    Stream *stream = user;
    if (count > 0 && !stream->ahead) {  /* in the scratch: keep these bytes, in a buffer the size of the last one taken */
        /* A connection that sends a megabyte at a time grew each buffer from 16 KiB by doubling, each step a copy or
         * fresh pages (a third of a SET of 64 KiB values); a buffer that grows (ahead_give) also goes to that size. */
        stream->ahead = ahead_new(stream, (size_t)count);
        if (stream->ahead) { memcpy(stream->ahead, ahead_scratch, (size_t)count); stream->ahead_end = (size_t)count; stream->ahead_start = 0; }
        else stream->ended = UV_ENOMEM;
    } else if (count > 0) stream->ahead_end += (size_t)count; else stream->ended = count < 0 ? count : 1;
    stream->active = gizlang_clock_ms();
    if (stream->reader) gizlang_task_wake(stream->reader);
    ready_push(stream);
}
static int32_t ahead_resume(Stream *stream) {
    stream->ahead_paused = 0;
    int32_t error = gizlang_services_tcp_stream(stream->world, stream->tcp, ahead_give, ahead_take, stream);
    if (error) stream->ended = error == UV_EOF ? 1 : error;
    return error;
}
static int32_t ahead_on(Stream *stream, Gizlang_WorldServices *world) {
    if (stream->reading_ahead) return 0;
    if (stream->kind != TCP_STREAM || !stream->tcp) return UV_EINVAL;
    stream->world = world;
    int32_t error = gizlang_services_tcp_stream(stream->world, stream->tcp, ahead_give, ahead_take, stream);
    if (error && error != UV_EOF) return error;
    stream->reading_ahead = 1;
    stream->ahead_paused = 0;
    if (error == UV_EOF) stream->ended = 1;
    return 0;
}
/* Bytes ahead, waiting for some: the count, 0 at the end, or a negative code. */
static int64_t ahead_wait(int32_t *status, Gizlang_Context *context, Stream *stream) {
    stream->timed_out = 0;
    while (stream->ahead_start == stream->ahead_end && !stream->ended) {
        if (stream->ahead_paused && ahead_resume(stream)) break;
        int64_t deadline = deadline_of(stream);
        if (deadline) { stream->deadline = deadline; timed(context, stream); }
        stream->reader = gizlang_task_current(context);
        int32_t fault = gizlang_task_park(context);
        stream->reader = NULL;
        if (stream->closer) gizlang_task_wake(stream->closer);
        if (fault) { *status = fault; return 0; }
        if (stream->timed_out) return UV_ETIMEDOUT;
    }
    size_t count = stream->ahead_end - stream->ahead_start;
    /* At the end, an unfinished message put back will never finish: the
     * read reports the end (or the idle timeout) instead of it again. */
    if (stream->ended && count <= stream->given_back) count = 0;
    return count ? (int64_t)count : stream->ended < 0 ? stream->ended : 0;
}
static void ahead_consume(Stream *stream, size_t count) {
    stream->ahead_start += count;
    stream->given_back = stream->given_back > count ? stream->given_back - count : 0;
    if (stream->ahead_start == stream->ahead_end) { ahead_free(stream->ahead); stream->ahead = NULL; stream->ahead_size = stream->ahead_start = stream->ahead_end = 0; }
    if (stream->ahead_paused
        && (!stream->ahead || (stream->ahead_size - stream->ahead_end >= AHEAD_ROOM)
            || (stream->ahead_start >= stream->ahead_size / 2) || (stream->ahead_size < AHEAD_MOST)))
        ahead_resume(stream);
}
/* Up to `size` bytes of the file or connection itself into `into`: the
 * count, 0 at the end, or a negative code. */
/* Read up to `size` bytes into the stream's inbox: the count, 0 at the end,
 * or a negative code. The inbox is kept for the next read unless a cancelled
 * read still holds it. */
static int64_t receive_inbox(int32_t *status, Gizlang_Context *context, Stream *stream, uint64_t size) {
    if (!stream->inbox || gizlang_buffer_size(stream->inbox) < size || !gizlang_buffer_data(stream->inbox)) {
        gizlang_buffer_release(stream->inbox);
        stream->inbox = gizlang_buffer_create(size < 16384 ? 16384 : size);
        if (!stream->inbox) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    }
    Gizlang_Buffer *buffer = stream->inbox;
    Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL; int32_t error;
    uint64_t now = 0;
    /* A cached file read completes here, without a pool hop. */
    if (stream->kind == FILE_STREAM && !gizlang_services_fs_read_now(context->world_services, stream->resource, buffer, 0, size, stream->offset, &now)) error = 0, wait.done = 1, wait.result.transferred = now;
    else {
        if (stream->kind == FILE_STREAM) error = gizlang_services_fs_read(context->world_services, stream->resource, buffer, 0, size, stream->offset, finished, &wait, &operation);
        else error = gizlang_services_tcp_read(context->world_services, stream->tcp, buffer, 0, size, finished, &wait, &operation);
        if (error == UV_EOF) error = 0, wait.done = 1, wait.result.transferred = 0;
        else if (!error) {
            if (stream->kind != FILE_STREAM) stream->read_op = operation;
            *status = await_stream(context, stream, &wait, operation);
            stream->read_op = NULL;
        }
    }
    if (!error && !*status) error = wait.result.status;
    int64_t count = 0;
    if (!*status && !error && wait.result.transferred > 0) {
        if (stream->kind == FILE_STREAM && stream->offset >= 0) stream->offset += wait.result.transferred;
        count = wait.result.transferred;
    }
    return *status ? 0 : error ? error : count;
}
static int64_t receive(int32_t *status, Gizlang_Context *context, Stream *stream, void *into, uint64_t size) {
    if (stream->reading_ahead) {
        int64_t count = ahead_wait(status, context, stream);
        if (count > (int64_t)size) count = (int64_t)size;
        if (count > 0) { memcpy(into, stream->ahead + stream->ahead_start, (size_t)count); ahead_consume(stream, (size_t)count); }
        return count;
    }
    int64_t count = receive_inbox(status, context, stream, size);
    if (count > 0) memcpy(into, gizlang_buffer_data(stream->inbox), (size_t)count);
    return count;
}
/* Up to `limit` bytes; empty at the end or on failure, which `failure` reports. */
void gizlang_system_read(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Stream *stream = find(status, handle, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    if (!stream) return;
    if(stream->kind==FILE_STREAM&&(stream->waiting||stream->closer)){stream->error=UV_EBUSY;return;}
    if(stream->access&&!(stream->access&1)){stream->error=UV_EBADF;return;}
    if (limit <= 0) { stream->error = UV_EINVAL; return; }
    uint64_t size = limit > STREAM_READ_MAX_BYTES ? STREAM_READ_MAX_BYTES : (uint64_t)limit;
    int64_t count;
    if (!stream->layer && stream->reading_ahead) {
        count = ahead_wait(status, context, stream);
        if (count > limit) count = limit;
        if (!*status && count > 0) {
            /* All the bytes ahead, at the front of a buffer not much larger or holding 64 KiB or more: the program takes
             * the buffer itself, past the cap of a copy too. A smaller part is copied, and the next buffer starts
             * smaller. */
            if (stream->ahead_start == 0 && (size_t)count == stream->ahead_end
                && (stream->ahead_size <= 2 * (size_t)count || count >= AHEAD_HAND)) {
                stream->ahead_hint = stream->ahead_size;
                int64_t *budget = (int64_t *)context; int64_t total = (int64_t)stream->ahead_size + 16;
                while (total > budget[4]) if (!gizlang_memory_more(budget, total)) { *status = GIZLANG_FAULT_MEMORY; return; }
                budget[4] -= total;
                out->address = (uint64_t)(uintptr_t)stream->ahead; out->length = count;
                spare_drop(stream);
                if (count >= AHEAD_HAND) { bytes_hold(out->address); stream->spare = stream->ahead; }
                stream->ahead = NULL; stream->ahead_size = stream->ahead_end = 0; stream->given_back = 0;
                if (stream->ahead_paused) ahead_resume(stream);
            } else {
                stream->ahead_hint /= 2;
                if (stream->ahead_hint < AHEAD_HAND) spare_drop(stream);
                if (count > (int64_t)size) count = (int64_t)size;
                owned(context, status, stream->ahead + stream->ahead_start, count, out);
                if (!*status) ahead_consume(stream, (size_t)count);
            }
        }
    } else if (!stream->layer) {
        /* One copy: from the inbox into the program's bytes. */
        count = receive_inbox(status, context, stream, size);
        if (!*status && count > 0) owned(context, status, gizlang_buffer_data(stream->inbox), count, out);
    } else {
        if (stream->scratch_size < size) {
            void *larger = realloc(stream->scratch, size);
            if (!larger) { *status = GIZLANG_FAULT_MEMORY; return; }
            stream->scratch = larger; stream->scratch_size = size;
        }
        count = stream->layer->read(status, context, stream->layer_state, handle, stream->scratch, (int64_t)size);
        if (!*status && count > 0) owned(context, status, stream->scratch, count, out);
    }
    if (!*status && count < 0) stream->error = count;
}
/* Ends the read another task waits in on socket or pipe HANDLE, if one waits: it fails with UV_ECANCELED, the stream
 * stays open, and later bytes go to the next read (Node's TLS wrap of a socket whose reader waits). 0, or a code. */
int64_t gizlang_system_read_cancel(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context;
    Stream *stream = find(status, handle, 1u << TCP_STREAM | 1u << PIPE_STREAM);
    if (!stream) return 0;
    if (stream->read_op) gizlang_io_cancel(stream->read_op);
    return 0;
}
/* At most `limit` bytes that a socket, pipe or POLLED device has now, without waiting: empty when it has none. One
 * read(2) of its descriptor, which the event loop does not read while no read waits (read_allocate gives no buffer).
 * A FUSE mount polls /dev/fuse so for a short time after each request: the next one of the same caller comes before
 * its thread sleeps, and a wake from epoll cost more than the request. */
void gizlang_system_read_ready(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    /* A file stream (a file, or a descriptor libuv cannot poll, such as a SOCK_SEQPACKET socket) has nothing ready
     * here: its reads go through read. */
    Stream *stream = find(status, handle, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    if (!stream || stream->kind == FILE_STREAM) return;
    if (stream->access && !(stream->access & 1)) { stream->error = UV_EBADF; return; }
    if (limit <= 0) { stream->error = UV_EINVAL; return; }
#ifndef _WIN32
    if (stream->layer || stream->reading_ahead || !stream->tcp) return;
    uint64_t size = limit > STREAM_READ_MAX_BYTES ? STREAM_READ_MAX_BYTES : (uint64_t)limit;
    int fd = -1; int32_t error = gizlang_services_unix_descriptor(context->world_services, stream->tcp, &fd);
    if (error) return;
    if (!stream->inbox || gizlang_buffer_size(stream->inbox) < size || !gizlang_buffer_data(stream->inbox)) {
        gizlang_buffer_release(stream->inbox);
        stream->inbox = gizlang_buffer_create(size < 16384 ? 16384 : size);
        if (!stream->inbox) { *status = GIZLANG_FAULT_MEMORY; return; }
    }
    ssize_t count = read(fd, gizlang_buffer_data(stream->inbox), (size_t)size);
    if (count > 0) owned(context, status, gizlang_buffer_data(stream->inbox), count, out);
    else if (count < 0 && errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) stream->error = -errno;
#endif
}
/* The descriptor of a socket stream of this thread (a unix socket, a pipe or a TCP connection: an HTTP server asks for
 * its client's, peerClosed), -1 for any other handle. */
int64_t gizlang_system_descriptor(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)status; int32_t quiet = 0; Stream *stream = find(&quiet, handle, 1u << TCP_STREAM);
    int fd = -1;
    if (!stream || !stream->tcp) return -1;
    if (!gizlang_services_unix_descriptor(context->world_services, stream->tcp, &fd)) return fd;
    if (!gizlang_services_tcp_descriptor(context->world_services, stream->tcp, &fd)) return fd;
    return -1;
}
/* The process at the other end of unix-domain stream HANDLE as it connected (Linux SO_PEERCRED, macOS LOCAL_PEERCRED and
 * LOCAL_PEERPID): its uid << 32 | its pid, or a negative code. A server reads who asks from the kernel, not from what
 * the client says. */
int64_t gizlang_system_peer_credentials(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream) return UV_EBADF;
    int fd = -1;
    if (!stream->tcp || gizlang_services_unix_descriptor(context->world_services, stream->tcp, &fd)) return UV_ENOTSOCK;
#if defined(__linux__)
    struct ucred cred; socklen_t length = sizeof cred;
    if (getsockopt(fd, SOL_SOCKET, SO_PEERCRED, &cred, &length)) return -errno;
    return ((int64_t)cred.uid << 32) | (int64_t)(uint32_t)cred.pid;
#elif defined(__APPLE__)
    struct xucred cred; socklen_t length = sizeof cred; pid_t pid = 0; socklen_t size = sizeof pid;
    if (getsockopt(fd, SOL_LOCAL, LOCAL_PEERCRED, &cred, &length) || getsockopt(fd, SOL_LOCAL, LOCAL_PEERPID, &pid, &size))
        return -errno;
    return ((int64_t)cred.cr_uid << 32) | (int64_t)(uint32_t)pid;
#else
    return UV_ENOTSUP;
#endif
}
/* Makes the next close of TCP stream HANDLE abortive: SO_LINGER 0, so the close sends a reset (RST) in place of the end
 * (FIN) and the peer's reads fail with ECONNRESET (Node's socket.resetAndDestroy). 0, or a code. */
int64_t gizlang_system_reset_on_close(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream) return 0;
    int fd = -1;
    if (!stream->tcp || gizlang_services_tcp_descriptor(context->world_services, stream->tcp, &fd)) return UV_ENOTSOCK;
#ifdef _WIN32
    return UV_ENOTSUP;
#else
    struct linger abortive = {1, 0};
    return setsockopt(fd, SOL_SOCKET, SO_LINGER, &abortive, sizeof abortive) ? -errno : 0;
#endif
}
/* 1 when the peer of socket descriptor FD has closed its side, 0 while it is open, has bytes waiting, or FD is no
 * socket: a recv of one byte with MSG_PEEK takes nothing (a TLS layer's records stay where they are), from any thread.
 * A server asks it between the parts of a long statement, whose client may have left (psql's timeout). */
int64_t gizlang_system_peer_closed(int32_t *status, Gizlang_Context *context, int64_t fd) {
    (void)status; (void)context;
#ifndef _WIN32
    if (fd < 0) return 0;
    char byte; ssize_t count = recv((int)fd, &byte, 1, MSG_PEEK | MSG_DONTWAIT);
    if (count == 0) return 1;
    if (count < 0 && (errno == ECONNRESET || errno == EPIPE || errno == ENOTCONN)) return 1;
#else
    /* FD is the SOCKET of gizlang_tcp_descriptor. Winsock has no MSG_DONTWAIT: a select of no time says whether a
     * recv would return now, so the peek never waits. Without it a server on Windows generated for a client that left
     * until its token limit. */
    if (fd < 0) return 0;
    SOCKET socket = (SOCKET)fd; fd_set readable; FD_ZERO(&readable); FD_SET(socket, &readable);
    struct timeval none = {0, 0};
    if (select(0, &readable, NULL, NULL, &none) != 1) return 0;
    char byte; int count = recv(socket, &byte, 1, MSG_PEEK);
    if (count == 0) return 1;
    if (count == SOCKET_ERROR) {
        int error = WSAGetLastError();
        if (error == WSAECONNRESET || error == WSAECONNABORTED || error == WSAENOTCONN || error == WSAESHUTDOWN) return 1;
    }
#endif
    return 0;
}
int64_t gizlang_system_failure(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *stream = find(status, handle, 1u << DIRECTORY | 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM | 1u << DATAGRAM | 1u << ENTRIES);
    if (!stream) return 0;
    int64_t error = stream->error; stream->error = 0; return error;
}
/* The most bytes one write copies at a time. */
enum { TRANSMIT_PIECE = 8 << 20 };
/* Write all of the bytes to the file or connection itself; the count written,
 * or a negative code. */
static int64_t transmit(int32_t *status, Gizlang_Context *context, Stream *stream, const void *data, int64_t length) {
    if (length <= 0) return 0;
    if (!gizlang_span_ok((uintptr_t)data, length)) return UV_EINVAL;
    if (stream->kind == TCP_STREAM) {
        /* Most writes fit the socket buffer: written at once, without a copy,
         * an operation or suspending the task. The rest goes the queued way. */
        int64_t sent = gizlang_services_tcp_try_write(context->world_services, stream->tcp, data, (uint64_t)length);
        if (sent == length) return length;
        if (sent > 0) { data = (const char *)data + sent; length -= sent; int64_t rest = transmit(status, context, stream, data, length); return rest < 0 ? rest : sent + rest; }
        if (sent != UV_EAGAIN && sent != UV_ENOSYS) return sent;
    }
    /* The operation writes from a copy, made a piece at a time: a copy of the whole cost its size again, and a 1.4 GB
     * file failed with R011 (a GizOS image, 2026-12-02). */
    const int64_t piece = length < TRANSMIT_PIECE ? length : TRANSMIT_PIECE;
    Gizlang_Buffer *buffer = gizlang_buffer_create((uint64_t)piece);
    if (!buffer) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    int64_t written = 0, copied = 0, held = 0; int32_t error = 0;
    while (written < length && !error && !*status) {
        if (written == copied + held) {
            copied = written; held = length - copied < piece ? length - copied : piece;
            memcpy(gizlang_buffer_data(buffer), (const char *)data + copied, (size_t)held);
        }
        Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
        uint64_t at = (uint64_t)(written - copied), size = (uint64_t)(copied + held - written);
        if (stream->kind == FILE_STREAM) error = gizlang_services_fs_write(context->world_services, stream->resource, buffer, at, size, stream->offset, finished, &wait, &operation);
        else error = gizlang_services_tcp_write(context->world_services, stream->tcp, buffer, at, size, finished, &wait, &operation);
        if (!error) *status = await_stream(context, stream, &wait, operation);
        if (!error && !*status) error = wait.result.status;
        if (!*status && wait.result.transferred > 0) {
            written += wait.result.transferred;
            if (stream->kind == FILE_STREAM && stream->offset >= 0) stream->offset += wait.result.transferred;
        } else if (!error && !*status) error = UV_EIO;
    }
    gizlang_buffer_release(buffer);
    return error && !*status ? error : written;
}
int64_t gizlang_system_write(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return UV_EINVAL;
    Stream *stream = find(status, handle, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    if (!stream || length <= 0) return 0;
    if(stream->kind==FILE_STREAM&&(stream->waiting||stream->closer))return UV_EBUSY;
    if(stream->access&&!(stream->access&2))return UV_EBADF;
    /* print buffers in stdio: a write to a duplicated stdout must not overtake the lines printed before it. */
    if (stream->is_stdout) fflush(stdout);
    const void *data = (const void *)(uintptr_t)address;
    return stream->layer ? stream->layer->write(status, context, stream->layer_state, handle, data, length)
                         : transmit(status, context, stream, data, length);
}
/* A queued write holds the program's bytes, not a copy: their buffer (count at data - 16) becomes shared, as a value
 * sent to another thread does, so its bytes leave the World's budget, and the write's reference is one more. A copy of
 * the rest cost a fresh buffer each time: a KV reply of 16 values of 64 KB spent most of its time faulting one in. */
static void bytes_hold(uint64_t data) {
    int64_t *block = (int64_t *)(uintptr_t)data - 2; int64_t count = __atomic_load_n(block, __ATOMIC_RELAXED);
    if (count == -1) return;
    if (count >= 0) { gizlang_marked_bytes += gizlang_buffer_capacity(block) + 16; block[0] = -1 - count; }
    __atomic_fetch_sub(block, 1, __ATOMIC_RELAXED);
}
static void bytes_drop(uint64_t data) {
    int64_t *block = (int64_t *)(uintptr_t)data - 2;
    if (__atomic_load_n(block, __ATOMIC_RELAXED) == -1) return;
    if (__atomic_fetch_add(block, 1, __ATOMIC_ACQ_REL) != -2) return;
    int64_t total = gizlang_buffer_capacity(block) + 16;
    atomic_fetch_sub_explicit(&gizlang_shared_bytes, total, memory_order_relaxed);
    gizlang_block_free(block, (uint64_t)total);
}
/* A write that did not wait: the program's bytes it holds, until the socket took them. */
typedef struct { Stream *stream; Gizlang_Buffer *buffer; uint64_t size, data; } Sending;
static void ready_push(Stream *stream);
static void sent(void *user, Gizlang_IOResult result) {
    Sending *sending = user;
    Stream *stream = sending->stream;
    stream->unsent -= sending->size;
    if (!stream->unsent && stream->sent_watch) { stream->sent_watch = 0; stream->drained = 1; ready_push(stream); }
    if (result.status && !sending->stream->send_error) sending->stream->send_error = result.status;
    gizlang_buffer_release(sending->buffer);
    bytes_drop(sending->data);
    free(sending);
}
/* Writes LENGTH bytes to a TCP connection without waiting: what its socket takes now goes at once, the rest is held
 * and queued behind the sends before it. A server with many connections sends with it: a wait for one slow reader
 * (transmit) stopped every other connection of its task, and a KV shard sent 64 KB values at a fifth of Redis's rate.
 * Another stream writes as gizlang_system_write. LENGTH, or a negative code (a queued send's failure too). */
int64_t gizlang_system_write_queued(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return UV_EINVAL;
    Stream *stream = find(status, handle, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    if (!stream || length <= 0) return 0;
    if (stream->kind != TCP_STREAM || stream->layer) return gizlang_system_write(status, context, handle, address, length);
    if (stream->access && !(stream->access & 2)) return UV_EBADF;
    if (stream->send_error) return stream->send_error;
    if (!stream->tcp) return UV_EBADF;
    const char *data = (const char *)(uintptr_t)address;
    int64_t taken = 0;
    if (!stream->unsent) {
        taken = gizlang_services_tcp_try_write(context->world_services, stream->tcp, data, (uint64_t)length);
        if (taken == length) return length;
        if (taken == UV_EAGAIN || taken == UV_ENOSYS) taken = 0;
        else if (taken < 0) return taken;
    }
    uint64_t rest = (uint64_t)(length - taken);
    Gizlang_Buffer *buffer = gizlang_buffer_borrow((void *)(data + taken), rest);
    Sending *sending = buffer ? malloc(sizeof *sending) : NULL;
    if (!sending) { if (buffer) gizlang_buffer_release(buffer); *status = GIZLANG_FAULT_MEMORY; return 0; }
    bytes_hold((uint64_t)address);
    *sending = (Sending){stream, buffer, rest, (uint64_t)address};
    Gizlang_IOOp *operation = NULL;
    int32_t error = gizlang_services_tcp_write(context->world_services, stream->tcp, buffer, 0, rest, sent, sending, &operation);
    if (error) { gizlang_buffer_release(buffer); bytes_drop((uint64_t)address); free(sending); return error; }
    stream->unsent += rest;
    return length;
}
/* The bytes of a connection's queued writes that its socket has not taken yet (gizlang_system_write_queued). */
int64_t gizlang_system_unsent(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *stream = find(status, handle, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    return stream ? (int64_t)stream->unsent : 0;
}
/* Its set reports the connection once more when its queued writes are all sent, at once when none wait: a server stops
 * answering a client whose socket holds too much (it does not read) and goes on when this report comes, with no wait
 * for it. 0, or a negative code: a stream outside a set never comes back. */
int64_t gizlang_system_watch_sent(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream) return 0;
    if (!stream->set) return UV_EINVAL;
    if (!stream->unsent) { stream->drained = 1; ready_push(stream); return 0; }
    stream->sent_watch = 1; return 0;
}
/* 1 once when wait() reported the connection because its queued writes were sent (gizlang_system_watch_sent), else 0. */
int64_t gizlang_system_drained(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream || !stream->drained) return 0;
    stream->drained = 0; return 1;
}
/* The bytes a plain TCP connection takes now, without waiting: fewer than LENGTH (0 too) while its socket buffer is
 * full, as a libuv write tries first. Another stream writes all of them, waiting as gizlang_system_write does. */
int64_t gizlang_system_try_write(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return UV_EINVAL;
    Stream *stream = find(status, handle, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    if (!stream || length <= 0) return 0;
    if (stream->kind != TCP_STREAM || stream->layer) return gizlang_system_write(status, context, handle, address, length);
    if(stream->access&&!(stream->access&2))return UV_EBADF;
    int64_t sent = gizlang_services_tcp_try_write(context->world_services, stream->tcp, (const void *)(uintptr_t)address, (uint64_t)length);
    if (sent == UV_EAGAIN) return 0;
    if (sent == UV_ENOSYS) return transmit(status, context, stream, (const void *)(uintptr_t)address, length);
    return sent;
}
/* Positional file I/O (pread and pwrite): each call owns its buffer and offset,
 * and does not use or move the stream position, so several reads and writes
 * at offsets run at once beside sequential ones. `positional` counts them;
 * close waits for them, as for `waiting`. */
static int32_t positional(Gizlang_Context *context, Stream *file, Gizlang_Buffer *buffer, uint64_t at, uint64_t size, int64_t offset, int write, Gizlang_IOResult *result) {
    /* A cached read completes here: a pool hop cost 20-60 us per small file. */
    uint64_t now = 0;
    if (!write && !gizlang_services_fs_read_now(context->world_services, file->resource, buffer, at, size, offset, &now)) { result->status = 0; result->transferred = now; return 0; }
    /* A small write completes here too: it takes less than the hop (gizlang_fs_write_now). */
    if (write && !gizlang_services_fs_write_now(context->world_services, file->resource, buffer, at, size, offset, &now)) { result->status = 0; result->transferred = now; return 0; }
    Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
    int32_t error = write ? gizlang_services_fs_write(context->world_services, file->resource, buffer, at, size, offset, finished, &wait, &operation)
                          : gizlang_services_fs_read(context->world_services, file->resource, buffer, at, size, offset, finished, &wait, &operation);
    if (error == UV_EOF) { result->status = 0; result->transferred = 0; return 0; }
    if (error) { result->status = error; result->transferred = 0; return 0; }
    file->positional += 1;
    int32_t fault = await(context, &wait, operation);
    file->positional -= 1;
    if (file->closer) gizlang_task_wake(file->closer);
    *result = wait.result;
    return fault;
}
/* A result of SIZE bytes that file reads land in at once (read_at, read_many): its own allocation, which the result keeps,
 * lent to the I/O as a buffer. A cold column block of 10 MB was copied 2.5 times: grown from 1 MiB, then copied out
 * (ClickBench Q23). NULL when memory refuses. */
static Gizlang_Buffer *landing(Gizlang_Context *context, uint64_t size, char **data) {
    *data = gizlang_buffer_allocate(context, size);
    Gizlang_Buffer *buffer = *data ? gizlang_buffer_borrow(*data, size) : NULL;
    if (!buffer) { gizlang_buffer_free(context, *data); *data = NULL; }
    return buffer;
}
/* `limit` bytes of the file from `offset`, fewer only at its end; empty on
 * failure, which `failure` reports. */
void gizlang_system_read_at(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t offset, int64_t limit, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return;
    if (file->closer) { file->error = UV_EBUSY; return; }
    if (offset < 0 || limit <= 0 || limit > INT64_MAX - offset) { file->error = UV_EINVAL; return; }
    /* A count up to READ_WHOLE_BYTES is allocated at once; past it the allocation doubles as bytes arrive, so a count past
     * the end of the file allocates at most twice what the file gives. A result under half its allocation is copied to
     * its size. */
    uint64_t capacity = limit < READ_WHOLE_BYTES ? (uint64_t)limit : READ_WHOLE_BYTES;
    char *data = NULL; Gizlang_Buffer *buffer = landing(context, capacity, &data);
    if (!buffer) { *status = GIZLANG_FAULT_MEMORY; return; }
    int64_t count = 0; int64_t error = 0;
    while (count < limit && !*status) {
        if ((uint64_t)count == capacity) {
            uint64_t grown = capacity > (uint64_t)limit / 2 ? (uint64_t)limit : capacity * 2;
            char *larger = NULL; Gizlang_Buffer *wider = landing(context, grown, &larger);
            if (!wider) { *status = GIZLANG_FAULT_MEMORY; break; }
            memcpy(larger, data, (size_t)count);
            gizlang_buffer_release(buffer); gizlang_buffer_free(context, data); buffer = wider; data = larger; capacity = grown;
        }
        Gizlang_IOResult result = {0};
        *status = positional(context, file, buffer, (uint64_t)count, capacity - (uint64_t)count, offset + count, 0, &result);
        if (*status) break;
        if (result.status) { error = result.status; break; }
        if (result.transferred == 0) break;
        count += result.transferred;
    }
    gizlang_buffer_release(buffer);
    if (!*status && !error && count > 0 && (uint64_t)count >= capacity / 2) { out->address = (uint64_t)(uintptr_t)data; out->length = count; return; }
    if (!*status && !error) owned(context, status, data, count, out);
    gizlang_buffer_free(context, data);
    if (!*status && error) file->error = error;
}
/* The parts of the file at `parts` (`length` bytes at `address`: an i64 offset and an i64 size each), in their order in
 * one buffer: the reads of a walk over rows that sit apart in a file: one io_uring batch (fs.c
 * gizlang_fs_read_many_now), or each part as readAt reads it when the ring cannot. A part past the end of the file is
 * an error. Empty on failure, which `failure` reports. */
void gizlang_system_read_many(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    if (!gizlang_span_ok(address, length)) { *status = GIZLANG_FAULT_OVERFLOW; return; }
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file) return;
    if (file->closer) { file->error = UV_EBUSY; return; }
    int64_t count = length / 16;
    const unsigned char *parts = (const unsigned char *)(uintptr_t)address;
    int64_t total = 0;
    for (int64_t i = 0; i < count; i++) {
        int64_t offset, size; memcpy(&offset, parts + 16 * i, 8); memcpy(&size, parts + 16 * i + 8, 8);
        if (offset < 0 || size <= 0 || size > INT64_MAX - offset || size > INT64_MAX - total) { file->error = UV_EINVAL; return; }
        total += size;
    }
    if (count <= 0) { file->error = UV_EINVAL; return; }
    char *data = NULL; Gizlang_Buffer *buffer = landing(context, (uint64_t)total, &data);
    if (!buffer) { *status = GIZLANG_FAULT_MEMORY; return; }
    int64_t error = 0;
    /* One batch when the ring takes it; else each part as readAt reads it (a pool read when not cached). */
    int batched = ((uintptr_t)parts % 8) == 0 && !gizlang_services_fs_read_many_now(context->world_services, file->resource, buffer, (const int64_t *)parts, count, (uint64_t)total);
    int64_t at = 0;
    for (int64_t i = 0; !batched && i < count && !*status && !error; i++) {
        int64_t offset, size; memcpy(&offset, parts + 16 * i, 8); memcpy(&size, parts + 16 * i + 8, 8);
        int64_t got = 0;
        while (got < size) {
            Gizlang_IOResult result = {0};
            *status = positional(context, file, buffer, (uint64_t)(at + got), (uint64_t)(size - got), offset + got, 0, &result);
            if (*status) break;
            if (result.status) { error = result.status; break; }
            if (result.transferred == 0) { error = UV_EOF; break; }
            got += (int64_t)result.transferred;
        }
        at += size;
    }
    gizlang_buffer_release(buffer);
    if (!*status && !error) { out->address = (uint64_t)(uintptr_t)data; out->length = total; return; }
    gizlang_buffer_free(context, data);
    if (!*status && error) file->error = error;
}
/* Writes all of the bytes at `offset` of the file: the count, or a negative code. */
int64_t gizlang_system_write_at(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t offset, int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return UV_EINVAL;
    Stream *file = find(status, handle, 1u << FILE_STREAM);
    if (!file || length <= 0) return 0;
    if (file->closer) return UV_EBUSY;
    if (offset < 0 || length > INT64_MAX - offset) return GIZLANG_IO_ARGUMENT;
    /* The caller's bytes, not a copy: positional returns only when the write has completed, a cancelled one too
     * (await), so they outlive it. The copy was a tenth of a ClickBench COPY's commit thread. */
    Gizlang_Buffer *buffer = gizlang_buffer_borrow((void *)(uintptr_t)address, (uint64_t)length);
    if (!buffer) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    int64_t written = 0; int64_t error = 0;
    while (written < length && !*status) {
        Gizlang_IOResult result = {0};
        *status = positional(context, file, buffer, (uint64_t)written, (uint64_t)(length - written), offset + written, 1, &result);
        if (*status) break;
        if (result.status) { error = result.status; break; }
        if (result.transferred == 0) { error = UV_EIO; break; }
        written += result.transferred;
    }
    gizlang_buffer_release(buffer);
    return *status ? 0 : error ? error : written;
}
bool gizlang_system_close(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *stream = find(status, handle, 1u << DIRECTORY | 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM | 1u << LISTENER | 1u << DATAGRAM | 1u << READY | 1u << CHILD | 1u << ENTRIES | 1u << CHANNEL);
    if (!stream) return false;
    if (stream->closing) return true;
    /* An in-flight file operation owns this stream's buffer and cursor. It may
     * already be inside a non-cancellable OS read; do not invalidate its handle
     * or free its inbox. The caller resolves that operation before closing. */
    if((stream->kind==FILE_STREAM||stream->kind==DIRECTORY)&&(stream->waiting||stream->positional||stream->closer))return false;
    if (stream->layer) stream->layer->finish(status, context, stream->layer_state, handle);
    close_stream(context, stream); return true;
}

/* Put bytes back before what the connection reads next (a parser's unfinished message); it then reads ahead. 0, or a
 * negative code. Only the bytes put back are not news (given_back): bytes already ahead that the reader did not take
 * still report the connection, or a reader that read less than all of them and put a part back waited forever. */
int64_t gizlang_system_unread(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return UV_EINVAL;
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream || length <= 0) return 0;
    if (stream->layer) return UV_EINVAL;
    int32_t error = ahead_on(stream, context->world_services);
    if (error) return error;
    const char *data = (const char *)(uintptr_t)address; size_t held = stream->ahead_end - stream->ahead_start;
    if (stream->ahead_start >= (size_t)length) { stream->ahead_start -= (size_t)length; memcpy(stream->ahead + stream->ahead_start, data, (size_t)length); stream->given_back += (size_t)length; return 0; }
    size_t need = held + (size_t)length;
    if (!stream->ahead) {
        stream->ahead = ahead_new(stream, need);
        if (!stream->ahead) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    }
    if (need > stream->ahead_size) {
        size_t grown = stream->ahead_size ? stream->ahead_size : AHEAD_FIRST; while (grown < need) grown *= 2;
        char *larger = ahead_resize(stream->ahead, grown, &stream->ahead_size);
        if (!larger) { *status = GIZLANG_FAULT_MEMORY; return 0; }
        stream->ahead = larger;
    }
    memmove(stream->ahead + length, stream->ahead + stream->ahead_start, held);
    memcpy(stream->ahead, data, (size_t)length);
    stream->ahead_start = 0; stream->ahead_end = need;
    stream->given_back += (size_t)length;
    return 0;
}

/* A Ready set: connections it accepts or is given wait in it without a task
 * and are reported, once per watch, when bytes arrive or they end (or stay
 * idle past its limit, reported as ended with UV_ETIMEDOUT). A reported
 * connection belongs to the task that took it, so it closes when that task
 * ends, until the task watches it again. As epoll with EPOLLONESHOT. */
static void dropped(void *user, Gizlang_IOResult result) { (void)user; (void)result; }
static void ready_wake_all(Ready *ready) {
    while (ready->waiter_count) gizlang_task_wake(ready->waiters[--ready->waiter_count]);
}
static void ready_push(Stream *stream) {
    Ready *ready = stream->set;
    if (!ready || stream->queued || !stream->armed) return;
    /* Bytes put back are not news: only more bytes, the end, or bytes its layer holds (stream.h pending) report it. */
    int held = stream->kind == CHANNEL || stream->drained || (stream->layer && stream->layer->pending && stream->layer->pending(stream->layer_state));
    if (stream->ahead_end - stream->ahead_start <= stream->given_back && !stream->ended && !held) return;
    stream->queued = 1; stream->next_ready = NULL;
    if (ready->tail) ready->tail->next_ready = stream; else ready->head = stream;
    ready->tail = stream;
    if (ready->waiter_count) gizlang_task_wake(ready->waiters[--ready->waiter_count]);
}
static void ready_accept_next(Ready *ready);
/* A crossing channel in a set (Ready.channel) is reported when another thread changes it: its send signals the set's
 * World once (gizlang_channel_watch), with no socket and no syscall for each value, where a TCP hop took two. */
static void channel_noticed(void *user, Gizlang_IOResult result) {
    (void)result; Stream *stream = user; stream->notice = NULL;
    if (stream->closer) { gizlang_task_wake(stream->closer); return; }
    ready_push(stream);
}
static int32_t channel_arm(Stream *stream) {
    if (stream->notice) return 0;
    if (gizlang_services_signal_open(stream->set->world, 0, channel_noticed, stream, &stream->notice)) { stream->notice = NULL; return UV_ENOMEM; }
    int64_t now = 0; gizlang_channel_watch(stream->channel, stream->notice, &now);
    if (now) gizlang_io_signal(stream->notice);
    return 0;
}
static void join_set(Ready *ready, Stream *stream) {
    stream->set = ready;
    stream->member_prev = NULL;
    stream->member_next = ready->member_head;
    if (ready->member_head) ready->member_head->member_prev = stream;
    ready->member_head = stream;
    ready->members++;
}
static void leave_set(Stream *stream) {
    Ready *ready = stream->set;
    if (!ready) return;
    if (stream->queued) {
        Stream **at = &ready->head, *previous = NULL;
        while (*at && *at != stream) { previous = *at; at = &(*at)->next_ready; }
        if (*at) { *at = stream->next_ready; if (ready->tail == stream) ready->tail = previous; }
        stream->queued = 0;
    }
    if (stream->member_prev) stream->member_prev->member_next = stream->member_next;
    else if (ready->member_head == stream) ready->member_head = stream->member_next;
    if (stream->member_next) stream->member_next->member_prev = stream->member_prev;
    stream->member_prev = stream->member_next = NULL;
    stream->set = NULL; stream->armed = 0; ready->members--;
    if (ready->paused) { ready->paused = 0; ready_accept_next(ready); }
}
static void ready_accepted(void *user, Gizlang_IOResult result) {
    Ready *ready = user; Gizlang_TCP *tcp = ready->incoming;
    ready->accepting = NULL; ready->incoming = NULL;
    if (ready->closer) { gizlang_task_wake(ready->closer); if (tcp) gizlang_services_tcp_close(ready->world, tcp, dropped, NULL); return; }
    /* Out of descriptors (RLIMIT_NOFILE, the one bound on connections): accept
     * again once a connection leaves; the waiting ones stay in the backlog. */
    if ((result.status == UV_EMFILE || result.status == UV_ENFILE) && ready->members) { ready->paused = 1; return; }
    if (result.status) { ready->failed = result.status; ready->listener = NULL; ready_wake_all(ready); return; }
    int32_t status = 0; Stream *stream = create(NULL, &status, TCP_STREAM);
    if (!stream) gizlang_services_tcp_close(ready->world, tcp, dropped, NULL);
    else {
        stream->tcp = tcp; join_set(ready, stream); stream->armed = 1; stream->active = gizlang_clock_ms();
        if (ahead_on(stream, ready->world)) stream->ended = UV_EIO;
        ready_push(stream);
    }
    ready_accept_next(ready);
}
static void ready_accept_next(Ready *ready) {
    Stream *listener = ready->listener;
    if (ready->accepting || !listener || ready->failed || ready->closer) return;
    if (listener->kind != LISTENER) { ready->listener = NULL; ready->failed = UV_ECANCELED; ready_wake_all(ready); return; }
    int32_t error = gizlang_services_tcp_accept(ready->world, listener->tcp, &ready->incoming, ready_accepted, ready, &ready->accepting);
    if (error) { ready->accepting = NULL; ready->failed = error; ready_wake_all(ready); }
}
static void ready_tick(void *user, Gizlang_IOResult result) {
    Ready *ready = user; ready->timer = NULL;
    if (ready->closer) { gizlang_task_wake(ready->closer); return; }
    if (result.status) return;
    int64_t limit = gizlang_clock_ms() - ready->idle;
    for (Stream *stream = ready->member_head; stream; stream = stream->member_next) {
        if (stream->kind != CHANNEL && stream->armed && !stream->queued && !stream->ended && stream->active < limit) { stream->ended = UV_ETIMEDOUT; ready_push(stream); }
    }
    if (gizlang_services_timer(ready->world, 1000, ready_tick, ready, &ready->timer)) ready->timer = NULL;
}
static void ready_close(Gizlang_Context *context, Ready *ready) {
    ready->closer = gizlang_task_current(context);
    if (ready->accepting) { gizlang_io_cancel(ready->accepting); while (ready->accepting) gizlang_task_settle(context); }
    if (ready->timer) { gizlang_io_cancel(ready->timer); while (ready->timer) gizlang_task_settle(context); }
    ready->closer = NULL; ready->listener = NULL; ready->failed = UV_ECANCELED;
    /* Connections waiting in the set close; one a task holds stays its own. */
    while (ready->member_head) {
        Stream *stream = ready->member_head;
        if (stream->defer.task) leave_set(stream); else close_stream(context, stream);
    }
    ready_wake_all(ready); free(ready->waiters); ready->waiters = NULL;
}
int64_t gizlang_system_ready(int32_t *status, Gizlang_Context *context, int64_t idle) {
    if (idle < 0) return UV_EINVAL;
    Ready *ready = calloc(1, sizeof *ready);
    if (!ready) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    Stream *stream = create(context, status, READY);
    if (!stream) { free(ready); return 0; }
    stream->group = ready; ready->self = stream; ready->world = context->world_services; ready->idle = idle;
    if (idle > 0 && gizlang_services_timer(ready->world, 1000, ready_tick, ready, &ready->timer)) ready->timer = NULL;
    return handle_of(stream);
}
/* Accept the listener's connections into the set: 0, or a negative code. */
int64_t gizlang_system_ready_accept(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t listener) {
    (void)context; Stream *self = find(status, handle, 1u << READY); Stream *source = self ? find(status, listener, 1u << LISTENER) : NULL;
    if (!source) return 0;
    Ready *ready = self->group;
    if (ready->listener) return UV_EBUSY;
    ready->listener = source; ready->failed = 0;
    ready_accept_next(ready);
    return ready->failed;
}
/* A member for the crossing channel CHANNEL, reported by wait() once per watch when it may have a value or was closed.
 * One set watches a channel: a second one is reported at once each time. */
int64_t gizlang_system_ready_channel(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t channel) {
    (void)context; Stream *self = find(status, handle, 1u << READY);
    if (!self) return 0;
    Stream *stream = create(NULL, status, CHANNEL);
    if (!stream) return 0;
    stream->channel = channel; join_set(self->group, stream);
    return handle_of(stream);
}
/* Report the connection once when it is ready; the set holds it meanwhile.
 * 0, or a negative code (UV_EBUSY when another set holds it). */
int64_t gizlang_system_ready_watch(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t connection) {
    Stream *self = find(status, handle, 1u << READY); Stream *stream = self ? find(status, connection, 1u << TCP_STREAM | 1u << CHANNEL) : NULL;
    if (!stream) return 0;
    Ready *ready = self->group;
    if (stream->set && stream->set != ready) return UV_EBUSY;
    if (stream->kind == CHANNEL) {
        const int added = !stream->set;
        if (added) join_set(ready, stream);
        int32_t error = channel_arm(stream);
        if (error) { if (added) leave_set(stream); return error; }
        gizlang_task_undefer(&stream->defer);
        stream->armed = 1;
        return 0;
    }
    int32_t error = ahead_on(stream, context->world_services);
    if (error) return error;
    gizlang_task_undefer(&stream->defer);
    if (!stream->set) join_set(ready, stream);
    stream->armed = 1; stream->active = gizlang_clock_ms();
    ready_push(stream);
    return 0;
}
/* Tasks waiting in wait() now: 0 means a connection reported next would wait
 * for one of them to finish (a server adds a worker then). */
int64_t gizlang_system_ready_idle(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *self = find(status, handle, 1u << READY);
    return self ? (int64_t)self->group->waiter_count : 0;
}
/* 1 when a connection is reported next at once (wait() returns it without parking), else 0. */
int64_t gizlang_system_ready_queued(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *self = find(status, handle, 1u << READY);
    return self && self->group->head ? 1 : 0;
}
/* The wall clock in milliseconds for a set serving connections that came from a System (the listener it accepts, or
 * the TCP streams it watches): an HTTP server's Date (RFC 9110 6.6.1) without a System of its own. 0 for a set that
 * has neither, so the clock stays behind the System capability. */
int64_t gizlang_system_ready_time(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *self = find(status, handle, 1u << READY);
    if (!self) return 0;
    Ready *ready = self->group;
    if (!ready->listener && !ready->members) return 0;
#if defined(CLOCK_REALTIME_COARSE)
    struct timespec now; clock_gettime(CLOCK_REALTIME_COARSE, &now);
#else
    struct timespec now; clock_gettime(CLOCK_REALTIME, &now); // macOS has no coarse clock
#endif
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}
/* The next ready connection's handle, now the caller's; a negative code once
 * the set stops (its listener failed or it was closed). */
int64_t gizlang_system_ready_wait(int32_t *status, Gizlang_Context *context, int64_t handle) {
    for (;;) {
        Stream *self = find(status, handle, 1u << READY);
        if (!self) { *status = 0; return UV_ECANCELED; }
        Ready *ready = self->group;
        Stream *stream = ready->head;
        if (stream) {
            ready->head = stream->next_ready; if (!ready->head) ready->tail = NULL;
            stream->queued = 0; stream->armed = 0; stream->next_ready = NULL;
            gizlang_task_defer(context, &stream->defer);
            return handle_of(stream);
        }
        if (ready->failed) return ready->failed;
        if (ready->waiter_count == ready->waiter_capacity) {
            uint32_t capacity = ready->waiter_capacity ? ready->waiter_capacity * 2 : 8;
            Gizlang_Task **grown = realloc(ready->waiters, capacity * sizeof *grown);
            if (!grown) { *status = GIZLANG_FAULT_MEMORY; return 0; }
            ready->waiters = grown; ready->waiter_capacity = capacity;
        }
        Gizlang_Task *me = gizlang_task_current(context);
        ready->waiters[ready->waiter_count++] = me;
        int32_t fault = gizlang_task_park(context);
        /* The set may be closed meanwhile: found again by its handle. */
        self = find(status, handle, 1u << READY);
        /* A wake took the waiter off the list; a cancelled one is still on it. */
        if (!self) *status = 0;
        else if (fault) { ready = self->group; for (uint32_t i = 0; i < ready->waiter_count; i++) if (ready->waiters[i] == me) { ready->waiters[i] = ready->waiters[--ready->waiter_count]; break; } }
        if (fault) { *status = fault; return 0; }
    }
}

static _Atomic(const Gizlang_StreamLayer *) described;  /* the layer that describes its codes (gizlang_stream_describes) */
int64_t gizlang_stream_layer(int32_t *status, int64_t handle, const Gizlang_StreamLayer *layer, void *state) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream) return 0;
    if (stream->layer) return UV_EINVAL;
    stream->layer = layer; stream->layer_state = state;
    return 0;
}
/* LAYER describes its codes from now on: before its first stream, as a handshake fails before the layer is installed
 * (no trusted roots read "unknown error"). */
void gizlang_stream_describes(const Gizlang_StreamLayer *layer) {
    atomic_store_explicit(&described, layer, memory_order_release);
}
void *gizlang_stream_layer_state(int32_t *status, int64_t handle, const Gizlang_StreamLayer *layer) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    return stream && stream->layer == layer ? stream->layer_state : NULL;
}
int64_t gizlang_stream_receive(int32_t *status, Gizlang_Context *context, int64_t handle, void *into, int64_t limit) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    return !stream ? 0 : limit <= 0 ? UV_EINVAL : receive(status, context, stream, into, (uint64_t)limit);
}
void gizlang_stream_until(int32_t *status, int64_t handle, int64_t until) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (stream) stream->until = until;
}
int64_t gizlang_stream_transmit(int32_t *status, Gizlang_Context *context, int64_t handle, const void *data, int64_t length) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    return stream ? transmit(status, context, stream, data, length) : 0;
}

/* A name or numeric address as numeric addresses (64-byte slots); *count of them. */
static int32_t resolve(Gizlang_Context *context, int32_t *status, int64_t address, int64_t length, char numeric[GIZLANG_RESOLVE_MAX * 64], int64_t *count) {
    char host[DNS_HOST_CAPACITY]; *count = 0;
    if (!gizlang_cstring(host, sizeof(host), address, length) || !length) return UV_EINVAL;
    /* A numeric address (no zone) is its own answer: getaddrinfo runs on a pool thread (io.c), and each UDP datagram to
     * a numeric host waited for one. Other forms (127.1, fe80::1%eth0) still go to getaddrinfo. */
    struct sockaddr_in6 parsed; memset(&parsed, 0, sizeof(parsed));
    if (!strchr(host, '%') && uv_inet_pton(AF_INET6, host, &parsed.sin6_addr) == 0) {
        memset(numeric, 0, GIZLANG_RESOLVE_MAX * 64); parsed.sin6_family = AF_INET6;
        uv_ip6_name(&parsed, numeric, 64); *count = 1; return 0;
    }
    struct sockaddr_in four; memset(&four, 0, sizeof(four));
    if (uv_inet_pton(AF_INET, host, &four.sin_addr) == 0) {
        memset(numeric, 0, GIZLANG_RESOLVE_MAX * 64); four.sin_family = AF_INET;
        uv_ip4_name(&four, numeric, 64); *count = 1; return 0;
    }
    Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
    int32_t error = gizlang_services_resolve(context->world_services, host, numeric, finished, &wait, &operation);
    if (error) return error;
    *status = await(context, &wait, operation);
    if (*status) return 0;
    *count = wait.result.transferred;
    return wait.result.status ? wait.result.status : *count ? 0 : UV_EAI_NONAME;
}
/* One connection attempt; 0 or a negative code, or a fault in *status. */
static int32_t attempt(Gizlang_Context *context, int32_t *status, Stream *stream, const char *numeric, int64_t port) {
    stream->tcp = gizlang_services_tcp_create(context->world_services);
    if (!stream->tcp) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
    int32_t error = gizlang_services_tcp_connect(context->world_services, stream->tcp, numeric, (uint16_t)port, finished, &wait, &operation);
    if (error) return error;
    /* A connect is cancelled by closing its handle (io.h); the caller closes. */
    while (!wait.done) {
        int32_t fault = gizlang_task_park(context);
        if (fault && !wait.done) { *status = fault; close_tcp(context, stream); while (!wait.done) gizlang_task_settle(context); return 0; }
    }
    return wait.result.status;
}
/* Happy Eyeballs (RFC 8305 §5): the addresses in the resolver's order, each started RACE_DELAY_MS after the one before
 * unless one connected, or at once when the ones started all failed; the first to connect is the stream's and the rest
 * are closed. Tried one at a time, an address whose packets vanish (an IPv6 route that leads nowhere, as in QEMU's user
 * network) held the connect for the kernel's two minutes before the next was tried. */
#define RACE_DELAY_MS 250
typedef struct { Gizlang_Task *task; int fired; } Stagger;
static void staggered(void *user, Gizlang_IOResult result) {
    (void)result; Stagger *stagger = user; stagger->fired = 1; gizlang_task_wake(stagger->task);
}
/* Closes the attempt TCP and waits for its connect's callback too, which points at WAIT. */
static void drop_attempt(Gizlang_Context *context, Gizlang_TCP *tcp, Wait *wait) {
    Wait closed = {gizlang_task_current(context), 0, {0}};
    if (!gizlang_services_tcp_close(context->world_services, tcp, finished, &closed)) while (!closed.done) gizlang_task_settle(context);
    while (!wait->done) gizlang_task_settle(context);
}
static int64_t race(Gizlang_Context *context, int32_t *status, Stream *stream, const char *numeric, int64_t count, int64_t port) {
    Gizlang_TCP *tcp[GIZLANG_RESOLVE_MAX] = {0}; Wait waits[GIZLANG_RESOLVE_MAX]; int seen[GIZLANG_RESOLVE_MAX] = {0};
    Gizlang_Task *self = gizlang_task_current(context);
    Stagger stagger = {self, 1}; Gizlang_IOOp *timer = NULL;
    int64_t started = 0, failed = 0, winner = -1; int32_t error = UV_ECONNREFUSED, fault = 0;
    while (winner < 0 && !fault) {
        /* The next address: when its delay passed, or when every one started has failed. */
        if (started < count && (stagger.fired || failed == started)) {
            if (!stagger.fired && timer) { gizlang_io_cancel(timer); while (!stagger.fired) gizlang_task_settle(context); }
            int64_t i = started++;
            waits[i] = (Wait){self, 0, {0}};
            tcp[i] = gizlang_services_tcp_create(context->world_services);
            if (!tcp[i]) { fault = GIZLANG_FAULT_MEMORY; waits[i].done = 1; seen[i] = 1; break; }
            Gizlang_IOOp *operation = NULL;
            int32_t refused = gizlang_services_tcp_connect(context->world_services, tcp[i], numeric + i * 64, (uint16_t)port, finished, &waits[i], &operation);
            if (refused) { waits[i].done = 1; waits[i].result.status = refused; }
            stagger.fired = 0; timer = NULL;
            if (started < count && gizlang_services_timer(context->world_services, RACE_DELAY_MS, staggered, &stagger, &timer)) stagger.fired = 1;
        }
        for (int64_t i = 0; i < started && winner < 0; i++) {
            if (!waits[i].done || seen[i]) continue;
            seen[i] = 1;
            if (waits[i].result.status == 0) { winner = i; break; }
            error = waits[i].result.status; failed++;
        }
        if (winner >= 0 || (failed == started && started == count)) break;
        if (failed == started && started < count) continue;
        fault = gizlang_task_park(context);
    }
    if (!stagger.fired && timer) { gizlang_io_cancel(timer); while (!stagger.fired) gizlang_task_settle(context); }
    for (int64_t i = 0; i < started; i++) { if (i != winner && tcp[i]) drop_attempt(context, tcp[i], &waits[i]); }
    if (fault) { *status = fault; return 0; }
    if (winner < 0) return error;
    stream->tcp = tcp[winner];
    return 0;
}
static int64_t connect_stream(int32_t *status, Gizlang_Context *context, Stream *stream, int64_t address, int64_t length, int64_t port) {
    if (stream->tcp || stream->layer || stream->set) return UV_EISCONN;
    if (port < 1 || port > 65535) return UV_EINVAL;
    char numeric[GIZLANG_RESOLVE_MAX * 64]; int64_t count = 0;
    int32_t error = resolve(context, status, address, length, numeric, &count);
    if (error || *status) return error;
    if (count > 1 && gizlang_replay_mode == GIZLANG_REPLAY_OFF) return race(context, status, stream, numeric, count, port);
    /* Each address in the resolver's order until one accepts (a name like
     * localhost may resolve to ::1 and 127.0.0.1). A recorded or replayed run keeps this order: its wakes are the
     * recorded ones, and a race's timer has none. */
    for (int64_t i = 0; i < count; i++) {
        error = attempt(context, status, stream, numeric + i * 64, port);
        if (*status) return 0;
        if (!error) return 0;
        close_tcp(context, stream);
    }
    return error;
}
int64_t gizlang_system_socket(int32_t *status, Gizlang_Context *context, int64_t system) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    Stream *stream=create(context,status,TCP_STREAM);return stream?handle_of(stream):0;
}
int64_t gizlang_system_socket_connect(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length, int64_t port) {
    Stream *stream=find(status,handle,1u<<TCP_STREAM);if(!stream)return 0;
    return connect_stream(status,context,stream,address,length,port);
}
int64_t gizlang_system_connect(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t port) {
    const int64_t handle=gizlang_system_socket(status,context,system);if(*status||handle<0)return handle;
    Stream *stream=find(status,handle,1u<<TCP_STREAM);if(!stream)return 0;
    const int64_t error=connect_stream(status,context,stream,address,length,port);
    if(*status||error){close_stream(context,stream);return error;}return handle;
}
int64_t gizlang_system_listen(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t port, bool shared) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    if (port < 0 || port > 65535) return UV_EINVAL;
    char numeric[GIZLANG_RESOLVE_MAX * 64]; int64_t count = 0;
    int32_t error = resolve(context, status, address, length, numeric, &count);
    if (error || *status) return error;
    Stream *stream = create(context, status, LISTENER);
    if (!stream) return 0;
    stream->tcp = gizlang_services_tcp_create(context->world_services);
    if (!stream->tcp) { close_stream(context, stream); *status = GIZLANG_FAULT_MEMORY; return 0; }
    error = gizlang_services_tcp_listen(context->world_services, stream->tcp, numeric, (uint16_t)port, shared, &stream->port);
    if (error) { close_stream(context, stream); return error; }
    return handle_of(stream);
}
/* Unix-domain sockets at PATH (System.listenUnix, connectUnix): an isolated
 * process reaches what its folder holds this way, a database's socket. */
int64_t gizlang_system_listen_unix(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    char path[108];
    if (length < 1 || !gizlang_cstring(path, sizeof(path), address, length)) return UV_ENAMETOOLONG;
    Stream *stream = create(context, status, LISTENER);
    if (!stream) return 0;
    stream->tcp = gizlang_services_unix_create(context->world_services);
    if (!stream->tcp) { close_stream(context, stream); *status = GIZLANG_FAULT_MEMORY; return 0; }
    int32_t error = gizlang_services_unix_listen(context->world_services, stream->tcp, path);
    if (error) { close_stream(context, stream); return error; }
    return handle_of(stream);
}
int64_t gizlang_system_connect_unix(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    char path[108];
    if (length < 1 || !gizlang_cstring(path, sizeof(path), address, length)) return UV_ENAMETOOLONG;
    Stream *stream = create(context, status, TCP_STREAM);
    if (!stream) return 0;
    stream->tcp = gizlang_services_unix_create(context->world_services);
    if (!stream->tcp) { close_stream(context, stream); *status = GIZLANG_FAULT_MEMORY; return 0; }
    Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
    int32_t error = gizlang_services_unix_connect(context->world_services, stream->tcp, path, finished, &wait, &operation);
    if (error) { close_stream(context, stream); return error; }
    /* As attempt: a connect is cancelled by closing its handle. */
    while (!wait.done) {
        int32_t fault = gizlang_task_park(context);
        if (fault && !wait.done) { *status = fault; close_tcp(context, stream); while (!wait.done) gizlang_task_settle(context); close_stream(context, stream); return 0; }
    }
    if (wait.result.status) { close_stream(context, stream); return wait.result.status; }
    return handle_of(stream);
}
/* Two connected streams inside this process (a unix socketpair): what one
 * writes the other reads. A loop watches one in its Ready set and is woken by
 * a write to the other, where it once dialled its own TCP port (which a
 * handed unix listener does not have). Layout matches sdk/core/system.giz
 * StreamPair; a negative FIRST is the error. */
typedef struct { int64_t first; int64_t second; } Gizlang_StreamPair;
void gizlang_system_stream_pair(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_StreamPair *out) {
    out->first = 0; out->second = 0;
    if (!find(status, system, 1u << SYSTEM)) return;
    int fds[2];
#ifdef _WIN32
    /* One duplex named pipe: the first end overlapped, as libuv reads it; the second synchronous, so a child given it as
     * standard input or output (SpawnOptions, Node's stdio pipes) reads and writes it as an ordinary file. */
    static volatile LONG pairs;
    wchar_t name[96];
    swprintf(name, 96, L"\\\\.\\pipe\\gizlang-%lu-%ld", GetCurrentProcessId(), InterlockedIncrement(&pairs));
    HANDLE server = CreateNamedPipeW(name, PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | FILE_FLAG_FIRST_PIPE_INSTANCE,
                                     PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS, 1, 65536, 65536, 0, NULL);
    if (server == INVALID_HANDLE_VALUE) { out->first = uv_translate_sys_error(GetLastError()); return; }
    HANDLE client = CreateFileW(name, GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (client == INVALID_HANDLE_VALUE) { out->first = uv_translate_sys_error(GetLastError()); CloseHandle(server); return; }
    fds[0] = _open_osfhandle((intptr_t)server, 0); fds[1] = _open_osfhandle((intptr_t)client, 0);
    if (fds[0] < 0 || fds[1] < 0) {
        if (fds[0] < 0) CloseHandle(server); else _close(fds[0]);
        if (fds[1] < 0) CloseHandle(client); else _close(fds[1]);
        out->first = UV_EMFILE; return;
    }
#else
    // Close-on-exec by fcntl: macOS has no SOCK_CLOEXEC.
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, fds)) { out->first = -errno; return; }
    if (fcntl(fds[0], F_SETFD, FD_CLOEXEC) || fcntl(fds[1], F_SETFD, FD_CLOEXEC)) {
        out->first = -errno; close(fds[0]); close(fds[1]); return;
    }
#endif
    Stream *made[2] = {NULL, NULL};
    for (int i = 0; i < 2; i++) {
        Stream *stream = create(context, status, TCP_STREAM);
        if (stream) stream->tcp = gizlang_services_unix_create(context->world_services);
        int32_t error = !stream ? 0 : !stream->tcp ? UV_ENOMEM : gizlang_services_unix_open(context->world_services, stream->tcp, fds[i]);
        if (!stream || error) {
            if (stream) close_stream(context, stream);
            for (int j = 0; j < i; j++) close_stream(context, made[j]);
            for (int j = i; j < 2; j++) close(fds[j]);
            out->first = error;
            return;
        }
        made[i] = stream;
    }
    out->first = handle_of(made[0]); out->second = handle_of(made[1]);
}
/* A connected TCP or unix-domain stream's socket as a descriptor of its own (a duplicate), for another thread of this
 * process to take (gizlang_system_adopt), and the stream closed. A stream in a Ready set, with a layer (TLS) or with
 * bytes it read ahead cannot: those bytes and that state would stay here (UV_EBUSY). */
int64_t gizlang_system_release(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream) return 0;
#ifdef _WIN32
    return UV_ENOSYS;
#else
    if (!stream->tcp || stream->layer || stream->set || stream->ahead_end > stream->ahead_start) return UV_EBUSY;
    int fd = -1; int32_t error = gizlang_services_tcp_descriptor(context->world_services, stream->tcp, &fd);
    if (error) return error;
    int copy = fcntl(fd, F_DUPFD_CLOEXEC, 0);
    if (copy < 0) return -errno;
    close_stream(context, stream);
    return copy;
#endif
}
/* The connected TCP socket this process holds at FD (gizlang_system_release on another thread) as this thread's
 * stream, which a Ready set watches. On an error FD is closed (libuv takes it only once it opens). */
int64_t gizlang_system_adopt(int32_t *status, Gizlang_Context *context, int64_t system, int64_t fd) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    if (fd < 0 || fd > INT32_MAX) return UV_EINVAL;
    Stream *stream = create(context, status, TCP_STREAM);
    if (!stream) return 0;
    stream->tcp = gizlang_services_tcp_create(context->world_services);
    int32_t error = !stream->tcp ? UV_ENOMEM : gizlang_services_tcp_open(context->world_services, stream->tcp, (int)fd);
    if (error) { close_stream(context, stream); close((int)fd); return error; }
    return handle_of(stream);
}
/* The listener this process was handed at INDEX (a parent's SpawnOptions.handed:
 * descriptor 3 + INDEX, GIZLANG_HANDED of them), taken once. */
int64_t gizlang_system_handed(int32_t *status, Gizlang_Context *context, int64_t system, int64_t index) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    static _Atomic uint32_t taken;
    const char *count = getenv("GIZLANG_HANDED");
    long handed = count ? strtol(count, NULL, 10) : 0;
    if (index < 0 || index >= handed || index >= GIZLANG_HANDED_MAX) return UV_EBADF;
    uint32_t bit = 1u << index;
    if (atomic_fetch_or(&taken, bit) & bit) return UV_EBUSY;
    Stream *stream = create(context, status, LISTENER);
    if (!stream) return 0;
    stream->tcp = gizlang_services_tcp_create(context->world_services);
    if (!stream->tcp) { close_stream(context, stream); *status = GIZLANG_FAULT_MEMORY; return 0; }
    int32_t error = gizlang_services_tcp_adopt(context->world_services, stream->tcp, 3 + (int)index, &stream->port);
    if (error) { close_stream(context, stream); return error; }
    return handle_of(stream);
}
int64_t gizlang_system_port(int32_t *status, Gizlang_Context *context, int64_t listener) {
    (void)context; Stream *stream = find(status, listener, 1u << LISTENER | 1u << DATAGRAM);
    return stream ? stream->port : 0;
}
int64_t gizlang_system_backlog(int32_t *status,Gizlang_Context *context,int64_t listener,int64_t capacity) {
    Stream *stream=find(status,listener,1u<<LISTENER);if(!stream)return 0;
    if(capacity<1||capacity>INT32_MAX)return UV_EINVAL;
    return gizlang_services_tcp_backlog(context->world_services,stream->tcp,(int32_t)capacity);
}
int64_t gizlang_system_accept(int32_t *status, Gizlang_Context *context, int64_t listener) {
    Stream *server = find(status, listener, 1u << LISTENER);
    if (!server) return 0;
    Gizlang_TCP *client = NULL;
    Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
    int32_t error = gizlang_services_tcp_accept(context->world_services, server->tcp, &client, finished, &wait, &operation);
    if (!error) *status = await(context, &wait, operation);
    if (!error && !*status) error = wait.result.status;
    if (*status || error) {
        if (client) { Wait closing = {gizlang_task_current(context), 0, {0}}; if (!gizlang_services_tcp_close(context->world_services, client, finished, &closing)) while (!closing.done) gizlang_task_settle(context); }
        return *status ? 0 : error;
    }
    Stream *stream = create(context, status, TCP_STREAM);
    if (!stream) { Wait closing = {gizlang_task_current(context), 0, {0}}; if (!gizlang_services_tcp_close(context->world_services, client, finished, &closing)) while (!closing.done) gizlang_task_settle(context); return 0; }
    stream->tcp = client; return handle_of(stream);
}
/* A UDP socket bound to the first address `host` resolves to. */
int64_t gizlang_system_bind(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t port) {
    if (!find(status, system, 1u << SYSTEM)) return 0;
    if (port < 0 || port > 65535) return UV_EINVAL;
    char numeric[GIZLANG_RESOLVE_MAX * 64]; int64_t count = 0;
    int32_t error = resolve(context, status, address, length, numeric, &count);
    if (error || *status) return error;
    Stream *stream = create(context, status, DATAGRAM);
    if (!stream) return 0;
    stream->udp = gizlang_services_udp_create(context->world_services);
    if (!stream->udp) { close_stream(context, stream); *status = GIZLANG_FAULT_MEMORY; return 0; }
    error = gizlang_services_udp_bind(context->world_services, stream->udp, numeric, (uint16_t)port, &stream->port);
    if (error) { close_stream(context, stream); return error; }
    return handle_of(stream);
}
/* Send one datagram to the first of `host`'s addresses that accepts it (the
 * socket's address family decides which can); the bytes sent or a negative code. */
int64_t gizlang_system_send(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length, int64_t port, int64_t data, int64_t size) {
    Stream *stream = find(status, handle, 1u << DATAGRAM);
    if (!stream) return 0;
    if (port < 1 || port > 65535 || size < 0 || size > 65507 || !gizlang_span_ok(data, size)) return UV_EINVAL;
    char numeric[GIZLANG_RESOLVE_MAX * 64]; int64_t count = 0;
    int32_t error = resolve(context, status, address, length, numeric, &count);
    if (error || *status) return error;
    Gizlang_Buffer *buffer = NULL;
    for (int64_t i = 0; i < count; i++) {
        /* A socket with room takes the datagram now: no copy and no turn of the loop, which cost 46 us a datagram. */
        int64_t sent = gizlang_services_udp_try_send(context->world_services, stream->udp, numeric + i * 64, (uint16_t)port, (const void *)(uintptr_t)data, (uint64_t)size);
        if (sent >= 0) { error = 0; break; }
        error = (int32_t)sent;
        if (sent != UV_EAGAIN) continue;
        if (!buffer) {
            buffer = gizlang_buffer_create(size ? (uint64_t)size : 1);
            if (!buffer) { *status = GIZLANG_FAULT_MEMORY; return 0; }
            if (size) memcpy(gizlang_buffer_data(buffer), (const void *)(uintptr_t)data, (size_t)size);
        }
        Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
        error = gizlang_services_udp_send(context->world_services, stream->udp, numeric + i * 64, (uint16_t)port, buffer, 0, (uint64_t)size, finished, &wait, &operation);
        if (!error) *status = await(context, &wait, operation);
        if (*status) break;
        if (!error) error = wait.result.status;
        if (!error) break;
    }
    if (buffer) gizlang_buffer_release(buffer);
    return *status ? 0 : error ? error : size;
}
/* The next datagram, at most `limit` bytes of it; its sender is kept for
 * `sender` and `sender_port`, a failure for `failure`. */
void gizlang_system_receive(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Stream *stream = find(status, handle, 1u << DATAGRAM);
    if (!stream) return;
    if (limit <= 0) { stream->error = UV_EINVAL; return; }
    uint64_t size = limit > 65536 ? 65536 : (uint64_t)limit;
    /* One buffer per socket, as a stream's inbox: a fresh 64 KiB block per datagram was an mmap and a munmap each, and
     * their TLB shootdowns took most of a receiver's time. A cancelled wait may still hold it, so it is dropped then. */
    if (!stream->inbox || gizlang_buffer_size(stream->inbox) < size) {
        gizlang_buffer_release(stream->inbox); stream->inbox = gizlang_buffer_create(65536);
        if (!stream->inbox) { *status = GIZLANG_FAULT_MEMORY; return; }
    }
    Gizlang_Buffer *buffer = stream->inbox; gizlang_buffer_retain(buffer);
    /* A datagram already there is taken now; the loop waits only for one that is not. */
    int64_t taken = gizlang_services_udp_try_receive(context->world_services, stream->udp, gizlang_buffer_data(buffer), size, stream->sender, &stream->sender_port);
    if (taken >= 0) { owned(context, status, gizlang_buffer_data(buffer), taken, out); gizlang_buffer_release(buffer); return; }
    int32_t error = 0;
    if (taken != UV_EAGAIN) error = (int32_t)taken;
    else {
        Wait wait = {gizlang_task_current(context), 0, {0}}; Gizlang_IOOp *operation = NULL;
        error = gizlang_services_udp_receive(context->world_services, stream->udp, buffer, 0, size, stream->sender, &stream->sender_port, finished, &wait, &operation);
        if (!error) *status = await_stream(context, stream, &wait, operation);
        if (!error && !*status) error = wait.result.status;
        if (!*status && !error) owned(context, status, gizlang_buffer_data(buffer), wait.result.transferred, out);
    }
    if (error && !*status) stream->error = error;
    if (*status) { gizlang_buffer_release(stream->inbox); stream->inbox = NULL; }
    gizlang_buffer_release(buffer);
}
/* A datagram socket's kernel option (gizlang_udp_option): 0, or a negative code. */
int64_t gizlang_system_datagram_option(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t which, int64_t value) {
    Stream *stream = find(status, handle, 1u << DATAGRAM);
    if (!stream) return 0;
    return gizlang_services_udp_option(context->world_services, stream->udp, (int32_t)which, value);
}
void gizlang_system_sender(int32_t *status, Gizlang_Context *context, int64_t handle, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Stream *stream = find(status, handle, 1u << DATAGRAM);
    if (stream) owned(context, status, stream->sender, (int64_t)strnlen(stream->sender, sizeof(stream->sender)), out);
}
/* The address of the peer of an accepted connection, as text. */
void gizlang_system_peer(int32_t *status, Gizlang_Context *context, int64_t handle, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Stream *stream = find(status, handle, 1u << TCP_STREAM | 1u << PIPE_STREAM | 1u << FILE_STREAM);
    if (stream && stream->kind == TCP_STREAM && (stream->peer_fixed || stream->peer_known)) { owned(context, status, stream->peer_text, (int64_t)strlen(stream->peer_text), out); return; }
    if (!stream || stream->kind != TCP_STREAM) return;
    char text[64];
    int32_t error = gizlang_services_tcp_peer(context->world_services, stream->tcp, text, sizeof(text));
    if (error) return;
    memcpy(stream->peer_text, text, strlen(text) + 1); stream->peer_known = 1;
    owned(context, status, text, (int64_t)strlen(text), out);
}
/* The client address of a connection behind a proxy, set once from its PROXY header: 1 when set, 0 when it was set before. */
int64_t gizlang_system_fix_peer(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length) {
    (void)context; Stream *stream = find(status, handle, 1u << TCP_STREAM);
    if (!stream || stream->peer_fixed || !gizlang_span_ok(address, length)
        || length >= (int64_t)sizeof(stream->peer_text)) return 0;
    memcpy(stream->peer_text, (const char *)(uintptr_t)address, (size_t)length); stream->peer_text[length] = 0; stream->peer_fixed = 1;
    return 1;
}
/* Whether the listener of a Ready set expects a PROXY header at the start of each connection. */
int64_t gizlang_system_ready_proxy(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *self = find(status, handle, 1u << READY);
    return self && self->group->listener && self->group->listener->proxy;
}
/* A listener whose connections start with a PROXY header (a balancer's): set it before a Ready set accepts from it. */
int64_t gizlang_system_listener_proxy(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t on) {
    (void)context; Stream *self = find(status, handle, 1u << LISTENER);
    if (!self) return 0;
    self->proxy = on != 0;
    return 1;
}
int64_t gizlang_system_sender_port(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Stream *stream = find(status, handle, 1u << DATAGRAM);
    return stream ? stream->sender_port : 0;
}
/* A failure code as text: a platform error name or a Gizlang runtime code. */
/* The SDK names Linux's error numbers (sdk/core/system.giz NOT_FOUND, TIMED_OUT, ...). On Linux libuv's codes are
 * those numbers. On macOS libuv's codes are its own -errno, and on Windows they are libuv's (UV_E*, such as -4058)
 * and, from the C runtime's file calls, its -errno. gizlang_error_portable maps each code to the Linux number of its
 * name, once, where a native returns it (sdk/core/system.giz portable); native_error maps back for uv_strerror. A code of
 * neither kind (Gizlang's own, such as GIZLANG_FS_DENIED) passes unchanged. */
#if defined(__linux__)
int64_t gizlang_error_portable(int32_t *status, Gizlang_Context *context, int64_t code) { (void)status; (void)context; return code; }
#else
enum {
    LINUX_E2BIG = -7, LINUX_EACCES = -13, LINUX_EADDRINUSE = -98, LINUX_EADDRNOTAVAIL = -99, LINUX_EAFNOSUPPORT = -97,
    LINUX_EAGAIN = -11, LINUX_EAI_ADDRFAMILY = -3000, LINUX_EAI_AGAIN = -3001, LINUX_EAI_BADFLAGS = -3002,
    LINUX_EAI_BADHINTS = -3013, LINUX_EAI_CANCELED = -3003, LINUX_EAI_FAIL = -3004, LINUX_EAI_FAMILY = -3005,
    LINUX_EAI_MEMORY = -3006, LINUX_EAI_NODATA = -3007, LINUX_EAI_NONAME = -3008, LINUX_EAI_OVERFLOW = -3009,
    LINUX_EAI_PROTOCOL = -3014, LINUX_EAI_SERVICE = -3010, LINUX_EAI_SOCKTYPE = -3011, LINUX_EALREADY = -114,
    LINUX_EBADF = -9, LINUX_EBUSY = -16, LINUX_ECANCELED = -125, LINUX_ECHARSET = -4080, LINUX_ECONNABORTED = -103,
    LINUX_ECONNREFUSED = -111, LINUX_ECONNRESET = -104, LINUX_EDESTADDRREQ = -89, LINUX_EEXIST = -17,
    LINUX_EFAULT = -14, LINUX_EFBIG = -27, LINUX_EHOSTUNREACH = -113, LINUX_EINTR = -4, LINUX_EINVAL = -22,
    LINUX_EIO = -5, LINUX_EISCONN = -106, LINUX_EISDIR = -21, LINUX_ELOOP = -40, LINUX_EMFILE = -24,
    LINUX_EMSGSIZE = -90, LINUX_ENAMETOOLONG = -36, LINUX_ENETDOWN = -100, LINUX_ENETUNREACH = -101,
    LINUX_ENFILE = -23, LINUX_ENOBUFS = -105, LINUX_ENODEV = -19, LINUX_ENOENT = -2, LINUX_ENOMEM = -12,
    LINUX_ENONET = -64, LINUX_ENOPROTOOPT = -92, LINUX_ENOSPC = -28, LINUX_ENOSYS = -38, LINUX_ENOTCONN = -107,
    LINUX_ENOTDIR = -20, LINUX_ENOTEMPTY = -39, LINUX_ENOTSOCK = -88, LINUX_ENOTSUP = -95, LINUX_EOVERFLOW = -75,
    LINUX_EPERM = -1, LINUX_EPIPE = -32, LINUX_EPROTO = -71, LINUX_EPROTONOSUPPORT = -93, LINUX_EPROTOTYPE = -91,
    LINUX_ERANGE = -34, LINUX_EROFS = -30, LINUX_ESHUTDOWN = -108, LINUX_ESPIPE = -29, LINUX_ESRCH = -3,
    LINUX_ETIMEDOUT = -110, LINUX_ETXTBSY = -26, LINUX_EXDEV = -18, LINUX_UNKNOWN = -4094, LINUX_EOF = -4095,
    LINUX_ENXIO = -6, LINUX_EMLINK = -31, LINUX_EHOSTDOWN = -112, LINUX_EREMOTEIO = -121, LINUX_ENOTTY = -25,
    LINUX_EFTYPE = -134, LINUX_EILSEQ = -84, LINUX_ESOCKTNOSUPPORT = -94, LINUX_ENODATA = -61, LINUX_EUNATCH = -49,
    LINUX_ENOEXEC = -8,
};
int64_t gizlang_error_portable(int32_t *status, Gizlang_Context *context, int64_t code) {
    (void)status; (void)context;
    switch (code) {
#define XX(name, _) case UV_##name: return LINUX_##name;
        UV_ERRNO_MAP(XX)
#undef XX
    }
#if defined(_WIN32)
    switch (-code) {
#define CRT(name) case name: return LINUX_##name;
        CRT(E2BIG) CRT(EACCES) CRT(EADDRINUSE) CRT(EADDRNOTAVAIL) CRT(EAFNOSUPPORT) CRT(EAGAIN) CRT(EALREADY)
        CRT(EBADF) CRT(EBUSY) CRT(ECANCELED) CRT(ECONNABORTED) CRT(ECONNREFUSED) CRT(ECONNRESET) CRT(EDESTADDRREQ)
        CRT(EEXIST) CRT(EFAULT) CRT(EFBIG) CRT(EHOSTUNREACH) CRT(EINTR) CRT(EINVAL) CRT(EIO) CRT(EISCONN) CRT(EISDIR)
        CRT(ELOOP) CRT(EMFILE) CRT(EMSGSIZE) CRT(ENAMETOOLONG) CRT(ENETDOWN) CRT(ENETUNREACH) CRT(ENFILE) CRT(ENOBUFS)
        CRT(ENODEV) CRT(ENOENT) CRT(ENOMEM) CRT(ENOPROTOOPT) CRT(ENOSPC) CRT(ENOSYS) CRT(ENOTCONN) CRT(ENOTDIR)
        CRT(ENOTEMPTY) CRT(ENOTSOCK) CRT(ENOTSUP) CRT(EOVERFLOW) CRT(EPERM) CRT(EPIPE) CRT(EPROTO)
        CRT(EPROTONOSUPPORT) CRT(EPROTOTYPE) CRT(ERANGE) CRT(EROFS) CRT(ESPIPE) CRT(ESRCH) CRT(ETIMEDOUT) CRT(ETXTBSY)
        CRT(EXDEV) CRT(ENXIO) CRT(EMLINK) CRT(ENOTTY) CRT(EILSEQ) CRT(ENODATA) CRT(ENOEXEC)
#undef CRT
    }
#endif
    return code;
}
#endif
/* The text a stream layer gives its code (the last layer installed), or "" when none does. The other texts are the Gizlang
 * table of IoError.message (sdk/core/system.giz), the same on giz and on Node. */
void gizlang_system_layer_describe(int32_t *status, Gizlang_Context *context, int64_t code, Gizlang_OwnedSlice *out) {
    const Gizlang_StreamLayer *layer = atomic_load_explicit(&described, memory_order_acquire);
    const char *layered = layer && code >= layer->last && code <= layer->first ? layer->describe(code) : NULL;
    const char *text = layered ? layered : "";
    owned(context, status, text, (int64_t)strlen(text), out);
}

/* Standard descriptors are duplicated: closing a capability leaves fd 0/1/2
 * available to inherited children and the host's console. */
int64_t gizlang_system_standard(int32_t *status,Gizlang_Context *context,int64_t system,int64_t fd) {
    if(!find(status,system,1u<<SYSTEM))return 0;
    if(fd<0||fd>2)return UV_EINVAL;
    struct stat info;if(fstat((int)fd,&info)<0)return -errno;
    int kind=handle_kind((int)fd);
    int file=kind==HANDLE_FILE||kind==HANDLE_UNKNOWN;
    Stream *stream=create(context,status,file?FILE_STREAM:PIPE_STREAM);if(!stream)return 0;
    int error;
    if(file){
        error=gizlang_services_file_grant(context->world_services,(int)fd,fd==0?GIZLANG_FS_READ:GIZLANG_FS_WRITE,&stream->resource);
        stream->offset=-1; /* Standard files share the descriptor cursor. */
    }else error=gizlang_services_standard(context->world_services,(int)fd,&stream->tcp);
    if(error){close_stream(context,stream);return error;}
    if(fd==1)stream->is_stdout=1;
    return handle_of(stream);
}
static void child_exited(void *user,Gizlang_IOResult result) {
    Child *child=user;child->exit_code=result.transferred;child->exit_signal=result.status?gizlang_signal_id((int)result.status):0;
    child->exited=1;child->process=NULL;
    if(child->cgroup){gizlang_limits_remove(child->cgroup);free(child->cgroup);child->cgroup=NULL;}
    for(ChildWait *wait=child->child_waiters;wait;wait=wait->next)gizlang_task_wake(wait->task);
}
static void child_close(Gizlang_Context *context,Stream *stream) {
    Child *child=stream->child;if(!child)return;
    if(!child->exited&&child->process){
        if(!child->detached&&child->pid>0)gizlang_io_process_kill(child->process,SIGKILL);
        ChildWait wait={gizlang_task_current(context),child->child_waiters};child->child_waiters=&wait;
        while(!child->exited)gizlang_task_settle(context);
        ChildWait **at=&child->child_waiters;while(*at&&*at!=&wait)at=&(*at)->next;if(*at)*at=wait.next;
    }
}
/* Gizlang packs each argument/environment entry with a trailing NUL after
 * rejecting embedded NULs. This avoids a native Vec layout dependency. */
static char **unpack(char *data,size_t size,size_t prefix) {
    size_t count=0;for(size_t i=0;i<size;i++)if(!data[i])count++;
    if(size&&data[size-1])return NULL;
    char **list=calloc(prefix+count+1,sizeof(*list));if(!list)return NULL;
    size_t index=prefix;
    for(size_t i=0;i<size;){list[index++]=data+i;i+=strlen(data+i)+1;}
    return list;
}
/* The environment of a new program (System.spawn, System.exec): ADDS (NAME=VALUE; the last of a name wins), then,
 * when INHERIT, this process's entries that ADDS does not replace. On Windows, reads GetEnvironmentStringsW() as UTF-8
 * instead of ANSI `environ` so non-ASCII (e.g. CP949/Unicode) values never trigger UV_EINVAL in uv_spawn.
 * An explicitly empty environment never copies platform secrets. NULL with *ERROR set when an entry has no name or memory runs out. */
static char **environment_with(char **adds,int inherit,int spawned,char **owned_block,int64_t *error){
    *owned_block=NULL;
    size_t added=0;while(adds[added])added++;
#ifdef _WIN32
    char **inherited_list=NULL;size_t inherited=0;
    if(inherit){
        wchar_t *block=GetEnvironmentStringsW();
        if(block){
            size_t room=1,entries=0;
            for(wchar_t *at=block;*at;at+=wcslen(at)+1){
                if(at[0]==L'='||!wcschr(at,L'='))continue;
                room+=wcslen(at)*3+1;entries++;
            }
            char *buf=malloc(room);
            inherited_list=calloc(entries+1,sizeof(*inherited_list));
            if(!buf||!inherited_list){free(buf);free(inherited_list);FreeEnvironmentStringsW(block);*error=UV_ENOMEM;return NULL;}
            size_t used=0;
            for(wchar_t *at=block;*at;at+=wcslen(at)+1){
                if(at[0]==L'='||!wcschr(at,L'='))continue;
                int n=utf8_of(at,-1,buf+used,(int)(room-used));
                if(n<=0)continue;
                inherited_list[inherited++]=buf+used;
                used+=(size_t)n+1;
            }
            FreeEnvironmentStringsW(block);
            *owned_block=buf;
        }
    }
    char **env=calloc(inherited+added+1,sizeof(*env));
    if(!env){free(inherited_list);free(*owned_block);*owned_block=NULL;*error=UV_ENOMEM;return NULL;}
    size_t count=0;
    for(size_t i=0;i<added;i++){
        char *equals=strchr(adds[i],'=');if(!equals||equals==adds[i]){free(env);free(inherited_list);free(*owned_block);*owned_block=NULL;*error=UV_EINVAL;return NULL;}
        size_t name=(size_t)(equals-adds[i])+1;int replaced=0;
        for(size_t j=i+1;j<added;j++)if(!_strnicmp(adds[i],adds[j],name))replaced=1;
        if(!replaced)env[count++]=adds[i];
    }
    for(size_t i=0;i<inherited;i++){
        int replaced=0;
        if(spawned&&!_strnicmp(inherited_list[i],"GIZLANG_HANDED=",15))continue;
        for(size_t j=0;j<added;j++){size_t name=(size_t)(strchr(adds[j],'=')-adds[j])+1;if(!_strnicmp(inherited_list[i],adds[j],name))replaced=1;}
        if(!replaced)env[count++]=inherited_list[i];
    }
    free(inherited_list);
    return env;
#else
    size_t inherited=0;if(inherit&&environ)while(environ[inherited])inherited++;
    char **env=calloc(inherited+added+1,sizeof(*env));if(!env){*error=UV_ENOMEM;return NULL;}
    size_t count=0;
    for(size_t i=0;i<added;i++){
        char *equals=strchr(adds[i],'=');if(!equals||equals==adds[i]){free(env);*error=UV_EINVAL;return NULL;}
        size_t name=(size_t)(equals-adds[i])+1;int replaced=0;
        for(size_t j=i+1;j<added;j++)if(!strncmp(adds[i],adds[j],name))replaced=1;
        if(!replaced)env[count++]=adds[i];
    }
    for(size_t i=0;i<inherited;i++){
        int replaced=0;
        /* The descriptors this process was handed are its own (gizlang_system_handed), never a spawned child's; an exec keeps
         * them (the same process), so `giz storage node start --listen HOST:handed` reaches the storage tool with them. */
        if(spawned&&!strncmp(environ[i],"GIZLANG_HANDED=",15))continue;
        for(size_t j=0;j<added;j++){size_t name=(size_t)(strchr(adds[j],'=')-adds[j])+1;if(!strncmp(environ[i],adds[j],name))replaced=1;}
        if(!replaced)env[count++]=environ[i];
    }
    return env;
#endif
}
int64_t gizlang_system_spawn(int32_t *status,Gizlang_Context *context,int64_t system,
    int64_t pa,int64_t pl,int64_t aa,int64_t al,int64_t in,int64_t out,int64_t err,
    int64_t ca,int64_t cl,bool has_cwd,int64_t ea,int64_t el,bool inherit_environment) {
    if(!find(status,system,1u<<SYSTEM))return 0;
    if(!gizlang_span_ok(pa,pl)||!gizlang_span_ok(aa,al)||!gizlang_span_ok(ca,cl)||!gizlang_span_ok(ea,el))return UV_EINVAL;
    int64_t requested[3]={in,out,err};int modes[3]={0};
    char cgroup_entry[4300];int cgroup_made=0;  /* GIZLANG_CGROUP=PATH; removed at the end unless the child owns it */
    for(int i=0;i<3;i++){
        if(requested[i]<0)return UV_EINVAL;
        if(requested[i]<=2){modes[i]=(int)requested[i];continue;}
        /* An imported socket or pipe (import_descriptor) is a PIPE_STREAM: its uv stream gives the descriptor, as a TCP stream. */
        Stream *source=find(status,requested[i]-3,1u<<FILE_STREAM|1u<<TCP_STREAM|1u<<PIPE_STREAM);if(!source)return 0;
        int fd=-1;
        if(source->kind==TCP_STREAM||source->kind==PIPE_STREAM){int64_t error=stream_grant(context,source,i==0?1:2,&fd);if(error)return error;modes[i]=-fd-1;continue;}
        int error=gizlang_services_file_descriptor(context->world_services,source->resource,i==0?GIZLANG_FS_READ:GIZLANG_FS_WRITE,&fd);
        if(error)return error;
        /* Native children receive the OS descriptor's full physical access,
         * independently of stdin/stdout conventions. Do not broaden a grant. */
        error=gizlang_services_file_descriptor(context->world_services,source->resource,0,&fd);
        if(error)return error;if(fd==INT32_MAX)return UV_EINVAL;modes[i]=-fd-1;
    }
    char *program=malloc((size_t)pl+1),*cwd=malloc((size_t)cl+1);
    char *argdata=malloc((size_t)al+1),*envdata=malloc((size_t)el+1);
    char **args=NULL,**adds=NULL,**env=NULL,*env_block=NULL;
    int64_t result=UV_ENOMEM;
    if(!program||!cwd||!argdata||!envdata)goto done;
    if(!gizlang_cstring(program,(size_t)pl+1,pa,pl)||!pl||!gizlang_cstring(cwd,(size_t)cl+1,ca,cl)){result=UV_EINVAL;goto done;}
    if(al>0)memcpy(argdata,(void *)(uintptr_t)aa,(size_t)al);
    if(el>0)memcpy(envdata,(void *)(uintptr_t)ea,(size_t)el);
    args=unpack(argdata,(size_t)al,1);adds=unpack(envdata,(size_t)el,0);
    if(!args||!adds){result=UV_EINVAL;goto done;}
    args[0]=program;
    /* SpawnOptions.handed arrives as GIZLANG_HANDED=lID,sID,...
     * (owned resources): these become the child's descriptors 3,
     * 4, ... and the child sees GIZLANG_HANDED=COUNT (gizlang_system_handed). */
    Gizlang_ProcessGrant handed[GIZLANG_HANDED_MAX]={{0}};int handed_count=0;char handed_entry[32];
    for(size_t i=0;adds[i];i++){
        if(strncmp(adds[i],"GIZLANG_HANDED=",15))continue;
        for(char *at=adds[i]+15;*at;){
            char kind=*at++;char *end;long long id=strtoll(at,&end,10);
            if((kind!='l'&&kind!='s')||end==at||id<=0||(*end&&*end!=',')||handed_count==GIZLANG_HANDED_MAX){result=UV_EINVAL;goto done;}
            Stream *source=find(status,id,kind=='l'?1u<<LISTENER:1u<<FILE_STREAM|1u<<TCP_STREAM|1u<<PIPE_STREAM);
            if(!source){result=0;goto done;}
            if(kind=='l')handed[handed_count].listener=source->tcp;
            else if(source->kind==TCP_STREAM||source->kind==PIPE_STREAM){
                int fd=-1;int error=(int)stream_grant(context,source,0,&fd);
                if(error){result=error;goto done;}handed[handed_count].descriptor=fd;
                /* A child expects a blocking descriptor; libuv clears O_NONBLOCK only on stdio 0-2, the same way. */
                int flags=fcntl(fd,F_GETFL);if(flags>=0)fcntl(fd,F_SETFL,flags&~O_NONBLOCK);
            }else{
                int fd=-1;int error=gizlang_services_file_descriptor(context->world_services,source->resource,0,&fd);
                if(error){result=error;goto done;}handed[handed_count].descriptor=fd;
            }
            handed_count++;at=*end?end+1:end;
        }
        snprintf(handed_entry,sizeof(handed_entry),"GIZLANG_HANDED=%d",handed_count);adds[i]=handed_entry;
    }
    /* SpawnOptions.limits arrives as GIZLANG_LIMITS=MEMORY,MILLICORES,PROCESSES:
     * the child gets a cgroup with them, GIZLANG_CGROUP=PATH, which it enters
     * itself before its code runs (runtime/isolate.c). */
    for(size_t i=0;adds[i];i++){
        if(strncmp(adds[i],"GIZLANG_LIMITS=",15))continue;
        long long memory,millicores,processes;char end;
        if(cgroup_made||sscanf(adds[i]+15,"%lld,%lld,%lld%c",&memory,&millicores,&processes,&end)!=3){result=UV_EINVAL;goto done;}
        memcpy(cgroup_entry,"GIZLANG_CGROUP=",15);
        if(gizlang_limits_create(memory,millicores,processes,cgroup_entry+15,sizeof(cgroup_entry)-15)){result=-errno;goto done;}
        cgroup_made=1;
        adds[i]=cgroup_entry;
    }
    /* SpawnOptions.detached arrives as GIZLANG_DETACH=1, which the child does not see. */
    int detached=0;
    for(size_t i=0,kept=0;;i++){
        if(adds[i]&&!strcmp(adds[i],"GIZLANG_DETACH=1")){detached=1;continue;}
        adds[kept++]=adds[i];if(!adds[i])break;
    }
    /* Runtime process grants above remain ordinary explicit additions. */
    env=environment_with(adds,inherit_environment,1,&env_block,&result);if(!env)goto done;
    Stream *handle=create(context,status,CHILD);if(!handle){result=0;goto done;}
    Child *child=calloc(1,sizeof(*child));
    if(!child){close_stream(context,handle);goto done;}
    child->detached=detached;
    handle->child=child;
    if(cgroup_made){child->cgroup=strdup(cgroup_entry+15);if(!child->cgroup){close_stream(context,handle);goto done;}cgroup_made=0;}
    /* Allocate language handles before spawn so a successful child is always owned. */
    Stream *handles[3]={0};Gizlang_TCP *pipes[3]={0};int failed=0;
    for(int i=0;i<3;i++)if(modes[i]==1){handles[i]=create(context,status,PIPE_STREAM);if(!handles[i])failed=1;}
    if(*status){failed=2;}
    int error=failed?UV_ENOMEM:gizlang_services_spawn(context->world_services,program,args,has_cwd?cwd:NULL,env,modes,pipes,handed,handed_count,detached,child_exited,child,&child->process,&child->pid);
    for(int i=0;i<3;i++)if(handles[i]){handles[i]->tcp=pipes[i];child->child_pipes[i]=handle_of(handles[i]);}
    if(error){
        for(int i=0;i<3;i++)if(handles[i])close_stream(context,handles[i]);
        close_stream(context,handle);result=error;
    }else result=handle_of(handle);
done:
    if(cgroup_made)gizlang_limits_remove(cgroup_entry+15);
    free(program);free(cwd);free(argdata);free(envdata);free(args);free(adds);free(env);free(env_block);return result;
}
/* System.exec: this process becomes PROGRAM (found on PATH as spawn finds it) with ARGS and the environment of
 * environment_with, so its PID, signals, handed listeners and exit status are the program's own. The new image
 * starts as a spawned child does: default signal handlers, no blocked signal, blocking standard descriptors. Only a
 * failure returns (a negative error); descriptors the runtime opened are close-on-exec. */
#ifdef _WIN32
static void exec_exited(uv_process_t *process,int64_t code,int signal){
    *(int64_t *)process->data=signal?128+signal:code;uv_close((uv_handle_t *)process,NULL);
}
#else
static void exec_path(const char *program,char *const args[],char *const env[]) {
#if defined(__linux__)
    execvpe(program,args,env);
#else
    if(strchr(program,'/')){execve(program,args,env);return;}
    const char *path=getenv("PATH");
    if(!path||!path[0])path="/usr/bin:/bin";
    size_t prog_len=strlen(program);
    int saved=ENOENT;
    for(const char *p=path;;){
        const char *colon=strchr(p,':');
        size_t dir_len=colon?(size_t)(colon-p):strlen(p);
        char candidate[4096];
        if(dir_len==0){
            if(prog_len<sizeof(candidate)){
                memcpy(candidate,program,prog_len+1);
                execve(candidate,args,env);
                if(errno!=ENOENT&&errno!=ENOTDIR)saved=errno;
            }
        }else if(dir_len+1+prog_len<sizeof(candidate)){
            memcpy(candidate,p,dir_len);
            candidate[dir_len]='/';
            memcpy(candidate+dir_len+1,program,prog_len+1);
            execve(candidate,args,env);
            if(errno!=ENOENT&&errno!=ENOTDIR)saved=errno;
        }
        if(!colon)break;
        p=colon+1;
    }
    errno=saved;
#endif
}
#endif
int64_t gizlang_system_exec(int32_t *status,Gizlang_Context *context,int64_t system,
    int64_t pa,int64_t pl,int64_t aa,int64_t al,int64_t ea,int64_t el) {
    (void)context;
    if(!find(status,system,1u<<SYSTEM))return 0;
    if(!gizlang_span_ok(pa,pl)||!gizlang_span_ok(aa,al)||!gizlang_span_ok(ea,el))return UV_EINVAL;
    char *program=malloc((size_t)pl+1),*argdata=malloc((size_t)al+1),*envdata=malloc((size_t)el+1);
    char **args=NULL,**adds=NULL,**env=NULL,*env_block=NULL;int64_t result=UV_ENOMEM;
    if(!program||!argdata||!envdata)goto done;
    if(!gizlang_cstring(program,(size_t)pl+1,pa,pl)||!pl){result=UV_EINVAL;goto done;}
    if(al>0)memcpy(argdata,(void *)(uintptr_t)aa,(size_t)al);
    if(el>0)memcpy(envdata,(void *)(uintptr_t)ea,(size_t)el);
    args=unpack(argdata,(size_t)al,1);adds=unpack(envdata,(size_t)el,0);
    if(!args||!adds){result=UV_EINVAL;goto done;}
    args[0]=program;
    env=environment_with(adds,1,0,&env_block,&result);if(!env)goto done;
    fflush(NULL);
#ifdef _WIN32
    /* Windows replaces no process image: PROGRAM runs as a child on this console, and this process exits with its
     * status. libuv quotes the arguments as the C runtime parses them; _spawnvp would split one with a space. */
    {
        uv_loop_t loop;uv_process_t process;int64_t code=1;
        uv_stdio_container_t stdio[3]={{0}};
        const int win_headless=(GetConsoleWindow()==NULL);
        static const DWORD std_ids[3]={STD_INPUT_HANDLE,STD_OUTPUT_HANDLE,STD_ERROR_HANDLE};
        for(int fd=0;fd<3;fd++){
            HANDLE h=win_headless?GetStdHandle(std_ids[fd]):INVALID_HANDLE_VALUE;
            if(win_headless&&(!h||h==INVALID_HANDLE_VALUE||GetFileType(h)==FILE_TYPE_UNKNOWN)){
                stdio[fd].flags=UV_IGNORE;
            }else{
                stdio[fd].flags=UV_INHERIT_FD;stdio[fd].data.fd=fd;
            }
        }
        uv_process_options_t options={0};
        options.file=program;options.args=args;options.env=env;options.stdio_count=3;options.stdio=stdio;
        if(win_headless)options.flags|=UV_PROCESS_WINDOWS_HIDE_CONSOLE;
        options.exit_cb=exec_exited;
        if((result=uv_loop_init(&loop))<0)goto done;
        process.data=&code;
        if((result=uv_spawn(&loop,&process,&options))<0){uv_loop_close(&loop);goto done;}
        uv_run(&loop,UV_RUN_DEFAULT);
        exit((int)code);
    }
#else
    for(int fd=0;fd<3;fd++){int flags=fcntl(fd,F_GETFL);if(flags>=0&&(flags&O_NONBLOCK))fcntl(fd,F_SETFL,flags&~O_NONBLOCK);}
    sigset_t none;sigemptyset(&none);
    /* A profiled process's sampler runs until execvp: a SIGPROF it sends meanwhile, at SIG_DFL, ended the program
     * (exit 155 under tools/perf/profile.giz). Ignored, it is dropped; a profiled new program installs its own handler. */
    const int sampled=gizlang_profiling();
    char profile_parent[96];gizlang_profile_parent_entry(gizlang_profile_task,profile_parent,sizeof(profile_parent));
    if(profile_parent[0]){
        size_t count=0;while(env[count])count++;
        char **extended=realloc(env,(count+2)*sizeof(*env));if(!extended)goto done;env=extended;
        size_t at=0;while(at<count&&strncmp(env[at],"GIZLANG_PROFILE_PARENT=",23))at++;
        env[at]=profile_parent;if(at==count)env[at+1]=NULL;
    }
    gizlang_profile_exec();
    for(int sig=1;sig<NSIG;sig++){if(sig!=SIGKILL&&sig!=SIGSTOP)signal(sig,sampled&&sig==SIGPROF?SIG_IGN:SIG_DFL);}
    pthread_sigmask(SIG_SETMASK,&none,NULL);
    gizlang_inputs_spawn(program,NULL,env);exec_path(program,args,env);
    result=-errno;
#endif
done:
    free(program);free(argdata);free(envdata);free(args);free(adds);free(env);free(env_block);return result;
}
int64_t gizlang_system_child_pipe(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t index) {
    (void)context;Stream *stream=find(status,handle,1u<<CHILD);
    Child *child=stream?stream->child:NULL;
    if(!child)return 0;if(index<0||index>2)return UV_EINVAL;return child->child_pipes[index];
}
int64_t gizlang_system_child_pid(int32_t *status,Gizlang_Context *context,int64_t handle) {
    (void)context;Stream *stream=find(status,handle,1u<<CHILD);
    Child *child=stream?stream->child:NULL;return child?child->pid:0;
}
int64_t gizlang_system_child_wait(int32_t *status,Gizlang_Context *context,int64_t handle) {
    Stream *stream=find(status,handle,1u<<CHILD);
    Child *child=stream?stream->child:NULL;if(!child)return 0;
    ChildWait wait={gizlang_task_current(context),child->child_waiters};child->child_waiters=&wait;
    int32_t fault=0;
    while(!fault&&!child->exited){
        if(gizlang_profile_on){gizlang_profile_reason=PROFILE_FOR_CHILD_ID;gizlang_profile_resource=(int64_t)gizlang_io_process_profile(child->process);}
        fault=gizlang_task_park(context);
        int32_t check=0;
        if(!find(&check,handle,1u<<CHILD)){
            *status=fault?fault:check;
            return 0;
        }
    }
    int32_t check=0;
    if(find(&check,handle,1u<<CHILD)){
        ChildWait **at=&child->child_waiters;while(*at&&*at!=&wait)at=&(*at)->next;if(*at)*at=wait.next;
    }else if(!fault){
        *status=check;
    }
    if(fault)*status=fault;
    return 0;
}
/* System.kill: SIGNAL to process PID (signal 0 only checks that it exists): 0, or a negative errno, libuv's codes. */
int64_t gizlang_system_kill(int32_t *status,Gizlang_Context *context,int64_t system,int64_t pid,int64_t signal) {
    (void)context;
    if(!find(status,system,1u<<SYSTEM))return 0;
    if(pid<INT32_MIN||pid>INT32_MAX||signal<0||signal>INT32_MAX)return UV_EINVAL;
    int platform=gizlang_signal_platform(signal);if(platform<0)return UV_EINVAL;
    return kill((pid_t)pid,platform)==0?0:-errno;
}
/* Stream.shutdown: ends a connection's write side (the peer reads its end); reads go on. 0, or a negative code. */
int64_t gizlang_system_shutdown(int32_t *status,Gizlang_Context *context,int64_t handle) {
    Stream *stream=find(status,handle,1u<<TCP_STREAM|1u<<PIPE_STREAM);if(!stream)return 0;
    if(!stream->tcp)return UV_ENOTSOCK;
    return gizlang_services_tcp_shutdown(context->world_services,stream->tcp);
}
int64_t gizlang_system_child_kill(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t signal) {
    (void)context;Stream *stream=find(status,handle,1u<<CHILD);
    Child *child=stream?stream->child:NULL;if(!child)return 0;
    if(signal<0||signal>INT32_MAX)return UV_EINVAL;
    if(child->exited)return UV_ESRCH;
    int platform=gizlang_signal_platform(signal);if(platform<0)return UV_EINVAL;
    return gizlang_io_process_kill(child->process,platform);
}

int64_t gizlang_system_child_status(int32_t *status,Gizlang_Context *context,int64_t handle,bool signal) {
    (void)context;Stream *stream=find(status,handle,1u<<CHILD);
    Child *child=stream?stream->child:NULL;if(!child)return 0;
    return signal?child->exit_signal:child->exit_code;
}

/* Transfer a captured pipe to its collecting task. A collector fault must
 * close its pipe too, so the child cannot remain blocked writing to it. */
int64_t gizlang_system_own_pipe(int32_t *status,Gizlang_Context *context,int64_t handle) {
    Stream *stream=find(status,handle,1u<<PIPE_STREAM);if(!stream)return 0;
    gizlang_task_undefer(&stream->defer);gizlang_task_defer(context,&stream->defer);return 0;
}

/* A pooled connection between requests belongs to no task (detach, MODE 1), so it
 * outlives the task that dialed it; the next request adopts it (MODE 0), and its task
 * then closes it when it ends. A file or folder a thread keeps (Stream.last, Dir.last, MODE 2) is its thread's root
 * task's: it outlives the read task that opened it and still closes when the thread ends. A connection in a Ready set is the set's. */
int64_t gizlang_system_own_stream(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t mode) {
    Stream *stream=find(status,handle,mode==2?1u<<TCP_STREAM|1u<<FILE_STREAM|1u<<DIRECTORY:1u<<TCP_STREAM);if(!stream)return 0;
    if(stream->set)return UV_EBUSY;
    if(mode==2)return gizlang_task_defer_root(context,&stream->defer)?0:UV_EINVAL;
    gizlang_task_undefer(&stream->defer);if(!mode)gizlang_task_defer(context,&stream->defer);return 0;
}

/* Filesystem SDK ABI. Metadata travels in one record, including its error (runtime.h SystemFileInfo). */
typedef struct {Gizlang_OwnedSlice target;int64_t error;} SystemLink;
void gizlang_system_read_link(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t address,int64_t length,SystemLink *out){
    memset(out,0,sizeof(*out));Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;out->error=UV_EBADF;return;}
    if(!gizlang_span_ok(address,length)||length<=0||length>GIZLANG_FS_PATH_BYTES){out->error=GIZLANG_FS_PATH;return;}char target[GIZLANG_FS_PATH_CAPACITY];uint32_t size=0;
    out->error=gizlang_services_fs_read_link(context->world_services,dir->resource,(const char *)(uintptr_t)address,(uint32_t)length,target,&size);
    if(!out->error){owned(context,status,target,size,&out->target);if(*status){*status=0;out->error=UV_ENOMEM;}}
}
int64_t gizlang_system_make_link(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t path,int64_t length,int64_t target,int64_t size){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(path,length)||length<=0||length>GIZLANG_FS_PATH_BYTES||!gizlang_span_ok(target,size)||size<=0||size>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    return gizlang_services_fs_make_link(context->world_services,dir->resource,(const char *)(uintptr_t)path,(uint32_t)length,(const char *)(uintptr_t)target,(uint32_t)size);
}
void gizlang_system_attribute(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t path,int64_t length,int64_t name,int64_t size,SystemLink *out){
    memset(out,0,sizeof(*out));Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;out->error=UV_EBADF;return;}
    if(!gizlang_span_ok(path,length)||length<=0||length>GIZLANG_FS_PATH_BYTES||!gizlang_span_ok(name,size)||size<=0||size>GIZLANG_FS_NAME_BYTES){out->error=GIZLANG_FS_PATH;return;}char value[GIZLANG_FS_ATTRIBUTE_CAPACITY];uint32_t read=0;
    out->error=gizlang_services_fs_attribute(context->world_services,dir->resource,(const char *)(uintptr_t)path,(uint32_t)length,(const char *)(uintptr_t)name,(uint32_t)size,value,&read);
    if(!out->error){owned(context,status,value,read,&out->target);if(*status){*status=0;out->error=UV_ENOMEM;}}
}
int64_t gizlang_system_set_attribute(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t path,int64_t length,int64_t name,int64_t size,int64_t value,int64_t bytes){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(path,length)||length<=0||length>GIZLANG_FS_PATH_BYTES||!gizlang_span_ok(name,size)||size<=0||size>GIZLANG_FS_NAME_BYTES||!gizlang_span_ok(value,bytes)||bytes<0||bytes>GIZLANG_FS_ATTRIBUTE_BYTES)return GIZLANG_FS_PATH;
    return gizlang_services_fs_set_attribute(context->world_services,dir->resource,(const char *)(uintptr_t)path,(uint32_t)length,(const char *)(uintptr_t)name,(uint32_t)size,(const char *)(uintptr_t)value,(uint32_t)bytes);
}
int64_t gizlang_system_watch(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t path,int64_t length){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(path,length)||length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    int fd=-1;int64_t error=gizlang_services_fs_watch(context->world_services,dir->resource,(const char *)(uintptr_t)path,(uint32_t)length,&fd);
    if(error)return error;
    /* The descriptor is read when epoll says it is ready, as a POLLED import is. */
    Stream *stream=create(context,status,PIPE_STREAM);if(!stream){close(fd);return 0;}
    error=gizlang_services_standard(context->world_services,fd,&stream->tcp);close(fd);
    if(error){close_stream(context,stream);return error;}
    stream->access=1;return handle_of(stream);
}
/* One more folder on watch WATCH's inotify descriptor (a stream gizlang_system_watch made; another descriptor is
 * refused by the kernel): its watch number, or an error. */
int64_t gizlang_system_watch_add(int32_t *status,Gizlang_Context *context,int64_t watch,int64_t handle,int64_t path,int64_t length){
    Stream *stream=find(status,watch,1u<<PIPE_STREAM),*dir=find(status,handle,1u<<DIRECTORY);
    if(!stream||!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(path,length)||length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    int fd=-1;int64_t error=gizlang_services_unix_descriptor(context->world_services,stream->tcp,&fd);if(error)return error;
    int wd=-1;error=gizlang_services_fs_watch_add(context->world_services,dir->resource,(const char *)(uintptr_t)path,(uint32_t)length,fd,&wd);
    return error?error:wd;
}
/* The rest of file FROM appended to file TO by the kernel (copy_file_range: a reflink or an in-kernel copy, no bytes
 * through the process), on the I/O pool so that the task, not its thread, waits. The pool works on copies of the two
 * positions, which the task's thread moves by the bytes copied once the work ends; both streams count as positional
 * work meanwhile, so a close waits for the descriptors to be free. UV_ENOSYS when the two cannot (another kind of
 * stream, another file system, another OS): the caller copies through buffers. */
typedef struct { int input, output; int seek_in, seek_out; int64_t in, out, total; } FileCopy;
static int32_t file_copy(void *state) {
#if defined(__linux__)
    FileCopy *copy = state;
    /* A file written a moment ago goes through the caller's buffers: its bytes are still in memory, and the kernel's
     * copy of them waits until the filesystem has written them out, as a clone does (fs.c clone_work). On ZFS a
     * 2 KB file took 1 to 7 s, twice in each library build (2026-11-19). */
    struct stat written;
    if (fstat(copy->input, &written) == 0 && time(NULL) - written.st_mtime < 30) return UV_ENOSYS;
    for (;;) {
        loff_t in = copy->in, out = copy->out;
        ssize_t n = copy_file_range(copy->input, copy->seek_in ? &in : NULL, copy->output, copy->seek_out ? &out : NULL, (size_t)1 << 30, 0);
        if (n < 0) {
            if (errno == EINTR) continue;
            int unsupported = errno == EXDEV || errno == EINVAL || errno == ENOSYS || errno == EOPNOTSUPP || errno == EBADF;
            return copy->total == 0 && unsupported ? UV_ENOSYS : -errno;
        }
        if (n == 0) return 0;
        copy->in += n; copy->out += n; copy->total += n;
    }
#else
    (void)state; return UV_ENOSYS;
#endif
}
int64_t gizlang_system_copy_file(int32_t *status, Gizlang_Context *context, int64_t from, int64_t to) {
    Stream *source = find(status, from, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM);
    Stream *target = source ? find(status, to, 1u << FILE_STREAM | 1u << TCP_STREAM | 1u << PIPE_STREAM) : NULL;
    if (!source || !target) return 0;
    if (source->kind != FILE_STREAM || target->kind != FILE_STREAM || source->layer || target->layer) return UV_ENOSYS;
    if (source->waiting || source->closer || source->closing || target->waiting || target->closer || target->closing) return UV_EBUSY;
    FileCopy copy = {-1, -1, source->offset >= 0, target->offset >= 0, source->offset, target->offset, 0};
    int error = gizlang_services_file_descriptor(context->world_services, source->resource, GIZLANG_FS_READ, &copy.input);
    if (!error) error = gizlang_services_file_descriptor(context->world_services, target->resource, GIZLANG_FS_WRITE, &copy.output);
    if (error) return error;
    source->positional += 1; target->positional += 1;
    int64_t result = gizlang_native_work(status, context, file_copy, &copy);
    if (!*status && result == GIZLANG_SERVICES_UNBOUND) result = file_copy(&copy);
    source->positional -= 1; target->positional -= 1;
    if (copy.seek_in) source->offset = copy.in;
    if (copy.seek_out) target->offset = copy.out;
    if (source->closer) gizlang_task_wake(source->closer);
    if (target->closer && target->closer != source->closer) gizlang_task_wake(target->closer);
    if (*status) return 0;
    return result < 0 ? result : copy.total;
}
/* gizlang_native_work as a Gizlang_FSOffload: a cancelled task still waits for the work, and the clone is undone. */
typedef struct { int32_t *status; Gizlang_Context *context; } Offload;
static int32_t offloaded(void *state, Gizlang_NativeWork work, void *work_state) {
    Offload *offload = state;
    int64_t result = gizlang_native_work(offload->status, offload->context, work, work_state);
    if (*offload->status) return -ECANCELED;
    return result == GIZLANG_SERVICES_UNBOUND ? work(work_state) : (int32_t)result;
}
int64_t gizlang_system_clone_file(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t target,int64_t from,int64_t length,int64_t to,int64_t size,bool immutable){
    Stream *source=find(status,handle,1u<<DIRECTORY),*destination=find(status,target,1u<<DIRECTORY);
    if(!source||!destination){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(from,length)||length<=0||length>GIZLANG_FS_PATH_BYTES||!gizlang_span_ok(to,size)||size<=0||size>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    Offload offload = {status, context};
    return gizlang_services_fs_clone_file(context->world_services,source->resource,destination->resource,(const char *)(uintptr_t)from,(uint32_t)length,(const char *)(uintptr_t)to,(uint32_t)size,immutable,offloaded,&offload);
}
/* Dir.info of PATH by the process's authority (System), without a grant of its directory for one call. */
void gizlang_system_path_info(int32_t *status,Gizlang_Context *context,int64_t system,int64_t address,int64_t length,SystemFileInfo *out){
    (void)context;memset(out,0,sizeof(*out));
    if(!find(status,system,1u<<SYSTEM)){*status=0;out->error=UV_EBADF;return;}
    char path[GIZLANG_FS_PATH_BYTES];
    if(!gizlang_cstring(path,sizeof(path),address,length)||!path[0]){out->error=UV_EINVAL;return;}
    int64_t info[4]={0};out->error=gizlang_fs_stat_path(path,(size_t)length,info);
    out->size=info[0];out->modified=info[1];out->kind=info[2];out->mode=info[3];
}
void gizlang_system_info(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t address,int64_t length,bool file,SystemFileInfo *out){
    memset(out,0,sizeof(*out));
    Stream *stream=find(status,handle,1u<<(file?FILE_STREAM:DIRECTORY));
    if(!stream){*status=0;out->error=UV_EBADF;return;}
    int64_t info[4]={0};
    out->error=file?gizlang_services_fs_file_info(context->world_services,stream->resource,info)
        :!gizlang_span_ok(address,length)||length>GIZLANG_FS_PATH_BYTES?GIZLANG_FS_PATH:
            gizlang_services_fs_path_info(context->world_services,stream->resource,
            (const char *)(uintptr_t)address,(uint32_t)length,info);
    out->size=info[0];out->modified=info[1];out->kind=info[2];out->mode=info[3];
}
int64_t gizlang_system_rename(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t from,int64_t from_length,int64_t to,int64_t to_length){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(from,from_length)||from_length<=0||from_length>GIZLANG_FS_PATH_BYTES||!gizlang_span_ok(to,to_length)||to_length<=0||to_length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    return gizlang_services_fs_rename(context->world_services,dir->resource,(const char *)(uintptr_t)from,(uint32_t)from_length,(const char *)(uintptr_t)to,(uint32_t)to_length);
}
static int64_t rename_to(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t target,int64_t from,int64_t from_length,int64_t to,int64_t to_length,bool no_replace){
    Stream *source=find(status,handle,1u<<DIRECTORY),*destination=find(status,target,1u<<DIRECTORY);
    if(!source||!destination){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(from,from_length)||from_length<=0||from_length>GIZLANG_FS_PATH_BYTES||!gizlang_span_ok(to,to_length)||to_length<=0||to_length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    return gizlang_services_fs_rename_to(context->world_services,source->resource,destination->resource,(const char *)(uintptr_t)from,(uint32_t)from_length,(const char *)(uintptr_t)to,(uint32_t)to_length,no_replace);
}
int64_t gizlang_system_rename_to(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t target,int64_t from,int64_t from_length,int64_t to,int64_t to_length){
    return rename_to(status,context,handle,target,from,from_length,to,to_length,false);
}
int64_t gizlang_system_rename_to_no_replace(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t target,int64_t from,int64_t from_length,int64_t to,int64_t to_length){
    return rename_to(status,context,handle,target,from,from_length,to,to_length,true);
}
int64_t gizlang_system_file_mode(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t mode){
    Stream *file=find(status,handle,1u<<FILE_STREAM);if(!file){*status=0;return UV_EBADF;}
    if(mode<0||mode>GIZLANG_FS_MODE_MASK)return UV_EINVAL;return gizlang_services_fs_file_mode(context->world_services,file->resource,(uint32_t)mode);
}
int64_t gizlang_system_file_touch(int32_t *status,Gizlang_Context *context,int64_t handle){
    Stream *file=find(status,handle,1u<<FILE_STREAM);if(!file){*status=0;return UV_EBADF;}
    return gizlang_services_fs_file_touch(context->world_services,file->resource);
}
int64_t gizlang_system_set_mode(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t address,int64_t length,int64_t mode){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(address,length)||length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    if(mode<0||mode>GIZLANG_FS_MODE_MASK)return UV_EINVAL;
    return gizlang_services_fs_set_mode(context->world_services,dir->resource,(const char *)(uintptr_t)address,(uint32_t)length,(uint32_t)mode);
}
int64_t gizlang_system_sub(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t address,int64_t length){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(address,length)||length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    Gizlang_FSCap cap=0;int32_t error=gizlang_services_fs_sub(context->world_services,dir->resource,(const char *)(uintptr_t)address,(uint32_t)length,&cap);
    if(error)return error;
    Stream *child=create(context,status,DIRECTORY);if(!child){*status=0;gizlang_services_close(context->world_services,cap);return UV_ENOMEM;}
    child->resource=cap;return handle_of(child);
}
int64_t gizlang_system_temporary(int32_t *status,Gizlang_Context *context,int64_t system){
    if(!find(status,system,1u<<SYSTEM)){*status=0;return UV_EBADF;}
    Gizlang_FSCap cap=0;char path[GIZLANG_TEMPORARY_PATH];int32_t error=gizlang_services_fs_temporary(context->world_services,&cap,path);if(error)return error;
    Stream *dir=create(context,status,DIRECTORY);if(!dir){*status=0;gizlang_services_close(context->world_services,cap);return UV_ENOMEM;}
    dir->resource=cap;dir->temporary_path=strdup(path);
    if(!dir->temporary_path){close_stream(context,dir);return UV_ENOMEM;}return handle_of(dir);
}
int64_t gizlang_system_stage(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t address,int64_t length){
    Stream *dir=find(status,handle,1u<<DIRECTORY);if(!dir){*status=0;return UV_EBADF;}
    if(!gizlang_span_ok(address,length)||length<=0||length>GIZLANG_FS_PATH_BYTES)return GIZLANG_FS_PATH;
    const char *name=(const char *)(uintptr_t)address;Gizlang_File file=0;
    int32_t error=gizlang_services_fs_stage(context->world_services,dir->resource,name,(uint32_t)length,&file);if(error)return error;
    Stream *stream=create(context,status,FILE_STREAM);
    if(!stream){*status=0;gizlang_services_close(context->world_services,file);gizlang_services_fs_remove(context->world_services,dir->resource,name,(uint32_t)length);return UV_ENOMEM;}
    stream->resource=file;return handle_of(stream);
}
/* A file's or directory's control operation (fs.c): the calling task waits
 * for it, other tasks run. 0, or a negative code. */
static int64_t control(int32_t *status,Gizlang_Context *context,Stream *stream,uint32_t kind,int64_t length){
    stream=take_turn(status,context,handle_of(stream),1u<<FILE_STREAM|1u<<DIRECTORY,stream);
    if(!stream)return 0;
    if(stream->waiting||stream->closer)return UV_EBUSY;
    Wait wait={gizlang_task_current(context),0,{0}};Gizlang_IOOp *operation=NULL;
    int32_t error=gizlang_services_fs_control(context->world_services,stream->resource,stream->kind==DIRECTORY,kind,length,finished,&wait,&operation);
    if(!error){stream->controlling=1;*status=await_stream(context,stream,&wait,operation);}
    if(!error&&!*status)error=wait.result.status;
    return *status?0:error;
}
/* Written data made durable: a file's contents and size (fdatasync), or a
 * directory's entries (created, renamed, removed). */
int64_t gizlang_system_sync(int32_t *status,Gizlang_Context *context,int64_t handle){
    Stream *stream=find(status,handle,1u<<FILE_STREAM|1u<<DIRECTORY);if(!stream)return 0;
    return control(status,context,stream,11,0);
}
/* All data written to the file system that holds a directory made durable, in one call (syncfs). */
int64_t gizlang_system_sync_filesystem(int32_t *status,Gizlang_Context *context,int64_t handle){
    Stream *stream=find(status,handle,1u<<DIRECTORY);if(!stream)return 0;
    return control(status,context,stream,15,0);
}
/* A file cut or extended (with zeros) to `length` bytes. */
int64_t gizlang_system_truncate(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t length){
    Stream *file=find(status,handle,1u<<FILE_STREAM);if(!file)return 0;
    if(length<0)return GIZLANG_IO_ARGUMENT;
    return control(status,context,file,12,length);
}
/* Process exit bypasses main printing, but still invokes file/Dir resource
 * destructors, including temporary tree removal, before the OS closes fds. */
int64_t gizlang_system_exit(int32_t *status,Gizlang_Context *context,int64_t system,int64_t code){
    if(!find(status,system,1u<<SYSTEM)){*status=0;return UV_EBADF;}
    if(code<0||code>PROCESS_EXIT_MAX)return UV_EINVAL;
    for(uint32_t i=0;i<stream_count;i++)if(streams[i]->kind==DIRECTORY||streams[i]->kind==FILE_STREAM)close_stream(context,streams[i]);
    /* Children end with it, as when their owning task ends (child_close): an
     * exit skips those ends, and a failing suite's servers outlived it. */
    for(uint32_t i=0;i<stream_count;i++){
        Child *child=streams[i]->kind==CHILD?streams[i]->child:NULL;
        if(child&&!child->detached&&!child->exited&&child->process&&child->pid>0)gizlang_io_process_kill(child->process,SIGKILL);
    }
    exit((int)code);
}

typedef struct {Gizlang_OwnedSlice path;int64_t error;} SystemPath;
/* The operating system identifies this process's actual executable; argv[0]
 * and environment are caller-controlled spellings, not installation identity. */
void gizlang_system_executable_path(int32_t *status,Gizlang_Context *context,int64_t system,SystemPath *out){
    memset(out,0,sizeof(*out));if(!find(status,system,1u<<SYSTEM))return;
    char path[GIZLANG_FS_PATH_BYTES];size_t size=gizlang_executable_path(path,sizeof path);
    /* A path that does not fit is refused rather than cut: a partial installation identity. */
    if(!size){out->error=errno?-errno:UV_ENAMETOOLONG;return;}
#ifdef _WIN32
    for(size_t i=0;i<size;i++)if(path[i]=='\\')path[i]='/';  /* the SDK's paths separate with / (sdk/core/path.giz) */
#endif
    owned(context,status,path,(int64_t)size,&out->path);
    if(*status){*status=0;out->error=UV_ENOMEM;}
}
/* Capture errno with the OS operation, rather than exposing thread-local
 * errno as a separate language call. System owns the process namespace. */
void gizlang_system_real_path(int32_t *status,Gizlang_Context *context,int64_t system,int64_t address,int64_t length,SystemPath *out){
    memset(out,0,sizeof(*out));if(!find(status,system,1u<<SYSTEM))return;
    char path[GIZLANG_FS_PATH_BYTES];
    if(!length||!gizlang_cstring(path,sizeof(path),address,length)){out->error=UV_EINVAL;return;}
    char *resolved=realpath(path,NULL);
    if(!resolved){out->error=uv_translate_sys_error(errno);return;}
    const size_t size=strnlen(resolved,GIZLANG_FS_PATH_BYTES);
    if(!size||size>=GIZLANG_FS_PATH_BYTES){out->error=UV_ENAMETOOLONG;}else{
        owned(context,status,resolved,(int64_t)size,&out->path);
        if(*status){*status=0;out->error=UV_ENOMEM;}
    }
    free(resolved);
}
/* The numeric addresses that the resolver of the operating system gives for a name, with a space between them. */
void gizlang_system_resolve(int32_t *status,Gizlang_Context *context,int64_t system,int64_t address,int64_t length,SystemPath *out){
    memset(out,0,sizeof(*out));if(!find(status,system,1u<<SYSTEM))return;
    char numeric[GIZLANG_RESOLVE_MAX*64];int64_t count=0;
    const int32_t error=resolve(context,status,address,length,numeric,&count);
    if(*status)return;
    if(error){out->error=error;return;}
    char text[GIZLANG_RESOLVE_MAX*64];size_t size=0;
    for(int64_t i=0;i<count;i++){
        const size_t part=strnlen(numeric+i*64,63);
        if(i)text[size++]=' ';
        memcpy(text+size,numeric+i*64,part);size+=part;
    }
    owned(context,status,text,(int64_t)size,&out->path);
    if(*status){*status=0;out->error=UV_ENOMEM;}
}
void gizlang_system_temporary_path(int32_t *status,Gizlang_Context *context,int64_t handle,SystemPath *out){
    memset(out,0,sizeof(*out));Stream *dir=find(status,handle,1u<<DIRECTORY);
    if(!dir){*status=0;out->error=UV_EBADF;return;}
    if(!dir->temporary_path){out->error=GIZLANG_FS_DENIED;return;}
    owned(context,status,dir->temporary_path,strlen(dir->temporary_path),&out->path);
    if(*status){*status=0;out->error=UV_ENOMEM;}
}
/* Terminals, users and network interfaces for System. The C compiler lays out each OS's structures (termios, passwd,
 * sockaddr), which the SDK read at Linux's offsets before; libuv answers where it can, POSIX calls where it cannot, and
 * on Windows its console API, or UV_ENOSYS for what Windows does not have (user ids, groups). */
/* TEXT, LENGTH bytes, as OUT's data, or ERROR. */
static void system_text(int32_t *status, Gizlang_Context *context, const char *text, size_t length, int error, Gizlang_SystemText *out) {
    memset(out, 0, sizeof *out); out->error = error;
    if (!error) owned(context, status, text, (int64_t)length, &out->data);
}
int64_t gizlang_system_is_terminal(int32_t *status, Gizlang_Context *context, int64_t system, int64_t fd) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    return fd >= 0 && fd <= INT32_MAX && handle_kind((int)fd) == HANDLE_TTY;
}
typedef struct { int64_t columns, rows, error; } Gizlang_TerminalSize;
void gizlang_system_terminal_size(int32_t *status, Gizlang_Context *context, int64_t system, int64_t fd, Gizlang_TerminalSize *out) {
    (void)context; memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
    if (fd < 0 || fd > INT32_MAX) { out->error = UV_EBADF; return; }
#if defined(_WIN32)
    HANDLE handle = (HANDLE)_get_osfhandle((int)fd); CONSOLE_SCREEN_BUFFER_INFO info;
    if (handle == INVALID_HANDLE_VALUE || !GetConsoleScreenBufferInfo(handle, &info)) { out->error = UV_ENOTTY; return; }
    out->columns = info.srWindow.Right - info.srWindow.Left + 1; out->rows = info.srWindow.Bottom - info.srWindow.Top + 1;
#else
    struct winsize size; if (ioctl((int)fd, TIOCGWINSZ, &size) < 0) { out->error = -errno; return; }
    out->columns = size.ws_col; out->rows = size.ws_row;
#endif
}
/* A terminal's mode, which System keeps as opaque bytes: POSIX its termios, Windows its console mode. */
#if defined(_WIN32)
typedef DWORD Terminal;
static int terminal_get(int fd, Terminal *mode) {
    HANDLE handle = (HANDLE)_get_osfhandle(fd); return handle != INVALID_HANDLE_VALUE && GetConsoleMode(handle, mode) ? 0 : UV_ENOTTY;
}
static int terminal_set(int fd, const Terminal *mode) {
    HANDLE handle = (HANDLE)_get_osfhandle(fd); return handle != INVALID_HANDLE_VALUE && SetConsoleMode(handle, *mode) ? 0 : UV_ENOTTY;
}
#else
typedef struct termios Terminal;
static int terminal_get(int fd, Terminal *mode) { return tcgetattr(fd, mode) < 0 ? -errno : 0; }
static int terminal_set(int fd, const Terminal *mode) { return tcsetattr(fd, TCSADRAIN, mode) < 0 ? -errno : 0; }
#endif
void gizlang_system_terminal_state(int32_t *status, Gizlang_Context *context, int64_t system, int64_t fd, Gizlang_SystemText *out) {
    memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
    if (fd < 0 || fd > INT32_MAX) { out->error = UV_EBADF; return; }
    Terminal mode; int error = terminal_get((int)fd, &mode);
    system_text(status, context, (const char *)&mode, sizeof mode, error, out);
}
int64_t gizlang_system_terminal_restore(int32_t *status, Gizlang_Context *context, int64_t system, int64_t fd, int64_t address, int64_t length) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    if (fd < 0 || fd > INT32_MAX) return UV_EBADF;
    if (length != (int64_t)sizeof(Terminal) || !gizlang_span_ok(address, length)) return UV_EINVAL;
    Terminal mode; memcpy(&mode, (const void *)(uintptr_t)address, sizeof mode);
    return terminal_set((int)fd, &mode);
}
/* Descriptor 2 writes into the file at PATH (made or emptied) until a call with an empty PATH gives it back the
 * descriptor it had: a whole-screen program keeps what the runtime and its libraries write there off its screen. One
 * at a time: a second PATH while one holds it is UV_EBUSY. */
static pthread_mutex_t errors_lock = PTHREAD_MUTEX_INITIALIZER;
static int errors_kept = -1;
#if defined(_WIN32)
#define errors_dup _dup
#define errors_dup2 _dup2
#define errors_close _close
#else
#define errors_dup dup
#define errors_dup2 dup2
#define errors_close close
#endif
int64_t gizlang_system_errors_to(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    char path[4096]; if (!gizlang_cstring(path, sizeof path, address, length)) return UV_EINVAL;
    pthread_mutex_lock(&errors_lock);
    fflush(stderr);
    if (path[0] == 0) {
        if (errors_kept < 0) { pthread_mutex_unlock(&errors_lock); return 0; }
        int error = errors_dup2(errors_kept, 2) < 0 ? uv_translate_sys_error(errno) : 0;
        errors_close(errors_kept); errors_kept = -1;
        pthread_mutex_unlock(&errors_lock);
        return error;
    }
    if (errors_kept >= 0) { pthread_mutex_unlock(&errors_lock); return UV_EBUSY; }
#if defined(_WIN32)
    int file = _open(path, _O_WRONLY | _O_CREAT | _O_TRUNC | _O_BINARY, _S_IREAD | _S_IWRITE);
#else
    int file = open(path, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
#endif
    if (file < 0) { int error = uv_translate_sys_error(errno); pthread_mutex_unlock(&errors_lock); return error; }
    errors_kept = errors_dup(2);
    if (errors_kept < 0 || errors_dup2(file, 2) < 0) {
        int error = uv_translate_sys_error(errno); errors_close(file);
        if (errors_kept >= 0) { errors_close(errors_kept); errors_kept = -1; }
        pthread_mutex_unlock(&errors_lock);
        return error;
    }
    errors_close(file);
    pthread_mutex_unlock(&errors_lock);
    return 0;
}
/* Raw mode as libuv sets it (UV_TTY_MODE_RAW): no echo, no lines, no signals, no input translation; output cooked. */
int64_t gizlang_system_terminal_raw(int32_t *status, Gizlang_Context *context, int64_t system, int64_t fd) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    if (fd < 0 || fd > INT32_MAX) return UV_EBADF;
    Terminal mode; int error = terminal_get((int)fd, &mode); if (error) return error;
#if defined(_WIN32)
    mode &= ~(DWORD)(ENABLE_ECHO_INPUT | ENABLE_LINE_INPUT | ENABLE_PROCESSED_INPUT);
    mode |= ENABLE_WINDOW_INPUT | ENABLE_VIRTUAL_TERMINAL_INPUT;
#else
    mode.c_iflag &= ~(tcflag_t)(BRKINT | ICRNL | INPCK | ISTRIP | IXON);
    mode.c_oflag |= ONLCR; mode.c_cflag |= CS8;
    mode.c_lflag &= ~(tcflag_t)(ECHO | ICANON | IEXTEN | ISIG);
    mode.c_cc[VMIN] = 1; mode.c_cc[VTIME] = 0;
#endif
    return terminal_set((int)fd, &mode);
}
/* System.userInfo: user UID (-1: the effective user) as "UID\nGID\nNAME\nHOME\nSHELL" (on Windows only the current
 * user, with UID and GID -1 and no shell). */
void gizlang_system_user(int32_t *status, Gizlang_Context *context, int64_t system, int64_t uid, Gizlang_SystemText *out) {
    memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
#if defined(_WIN32)
    if (uid >= 0) { out->error = UV_ENOTSUP; return; }
    wchar_t wide[512]; DWORD size = 257; char name[1024], home[1024] = "";
    if (!GetUserNameW(wide, &size)) { out->error = uv_translate_sys_error((int)GetLastError()); return; }
    if (!utf8_of(wide, -1, name, sizeof name)) { out->error = UV_ENAMETOOLONG; return; }
    HANDLE token;
    if (OpenProcessToken(GetCurrentProcess(), TOKEN_READ, &token)) {
        size = 512; if (GetUserProfileDirectoryW(token, wide, &size) && !utf8_of(wide, -1, home, sizeof home)) home[0] = 0;
        CloseHandle(token);
    }
    for (char *c = home; *c; c++) if (*c == '\\') *c = '/';  /* the SDK's paths separate with / (sdk/core/path.giz) */
    char text[2200]; int n = snprintf(text, sizeof text, "-1\n-1\n%s\n%s\n", name, home);
    system_text(status, context, text, n > 0 ? (size_t)n : 0, 0, out);
#else
    struct passwd record, *found = NULL; size_t room = 4096; char *buffer = NULL; int error;
    for (;;) {
        char *grown = realloc(buffer, room); if (!grown) { free(buffer); *status = GIZLANG_FAULT_MEMORY; return; }
        buffer = grown;
        error = getpwuid_r(uid < 0 ? geteuid() : (uid_t)uid, &record, buffer, room, &found);
        if (error != ERANGE || room >= 1u << 20) break;
        room *= 4;
    }
    if (error || !found) { free(buffer); out->error = error ? -error : UV_ENOENT; return; }
    size_t size = 64 + strlen(record.pw_name) + (record.pw_dir ? strlen(record.pw_dir) : 0) + (record.pw_shell ? strlen(record.pw_shell) : 0);
    char *text = malloc(size);
    if (!text) { free(buffer); *status = GIZLANG_FAULT_MEMORY; return; }
    int n = snprintf(text, size, "%lld\n%lld\n%s\n%s\n%s", (long long)record.pw_uid, (long long)record.pw_gid, record.pw_name,
                     record.pw_dir ? record.pw_dir : "", record.pw_shell ? record.pw_shell : "");
    free(buffer);
    system_text(status, context, text, n > 0 ? (size_t)n : 0, 0, out); free(text);
#endif
}
/* System.credentials: "UID EUID GID EGID GROUP..." of this process; on Windows "-1 -1 -1 -1". */
void gizlang_system_credentials(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_SystemText *out) {
    memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
#if defined(_WIN32)
    system_text(status, context, "-1 -1 -1 -1", 11, 0, out);
#else
    gid_t groups[1024]; int count = getgroups(1024, groups); if (count < 0) count = 0;
    char text[64 + 1024 * 12]; int n = snprintf(text, sizeof text, "%lld %lld %lld %lld", (long long)getuid(),
        (long long)geteuid(), (long long)getgid(), (long long)getegid());
    for (int i = 0; i < count; i++) n += snprintf(text + n, sizeof text - (size_t)n, " %lld", (long long)groups[i]);
    system_text(status, context, text, (size_t)n, 0, out);
#endif
}
/* System.userId: the id of the user (GROUP 0) or group (GROUP 1) named NAME, or a negative code. */
int64_t gizlang_system_user_id(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t group) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    char name[256]; if (!gizlang_cstring(name, sizeof name, address, length)) return UV_EINVAL;
#if defined(_WIN32)
    (void)group; return UV_ENOSYS;
#else
    char buffer[16384]; int error;
    if (group) { struct group record, *found = NULL; error = getgrnam_r(name, &record, buffer, sizeof buffer, &found); if (!error && found) return found->gr_gid; }
    else { struct passwd record, *found = NULL; error = getpwnam_r(name, &record, buffer, sizeof buffer, &found); if (!error && found) return found->pw_uid; }
    return error ? -error : UV_ENOENT;
#endif
}
/* System.setCredential (WHICH 0 uid, 1 euid, 2 gid, 3 egid), setGroups (ADDRESS: LENGTH bytes of 32-bit ids) and
 * initGroups; UV_ENOSYS on Windows. */
int64_t gizlang_system_set_credential(int32_t *status, Gizlang_Context *context, int64_t system, int64_t which, int64_t id) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
#if defined(_WIN32)
    (void)which; (void)id; return UV_ENOSYS;
#else
    int done = which == 0 ? setuid((uid_t)id) : which == 1 ? seteuid((uid_t)id) : which == 2 ? setgid((gid_t)id) : setegid((gid_t)id);
    return done < 0 ? -errno : 0;
#endif
}
int64_t gizlang_system_set_groups(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
#if defined(_WIN32)
    (void)address; (void)length; return UV_ENOSYS;
#else
    if (!gizlang_span_ok(address, length) || length % 4 || length / 4 > 65536) return UV_EINVAL;
    size_t count = (size_t)length / 4; gid_t *ids = malloc((count ? count : 1) * sizeof *ids);
    if (!ids) return UV_ENOMEM;
    for (size_t i = 0; i < count; i++) { uint32_t id; memcpy(&id, (const char *)(uintptr_t)address + 4 * i, 4); ids[i] = (gid_t)id; }
    int done = setgroups(count, ids); int error = done < 0 ? -errno : 0; free(ids); return error;
#endif
}
int64_t gizlang_system_init_groups(int32_t *status, Gizlang_Context *context, int64_t system, int64_t address, int64_t length, int64_t group) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    char name[256]; if (!gizlang_cstring(name, sizeof name, address, length)) return UV_EINVAL;
#if defined(_WIN32)
    (void)group; return UV_ENOSYS;
#else
    return initgroups(name, (gid_t)group) < 0 ? -errno : 0;
#endif
}
/* System.interfaces: one line an address of each running interface, "NAME\tADDRESS\tNETMASK\tFAMILY\tMAC\tINTERNAL\tSCOPE"
 * (as Node's os.networkInterfaces; SCOPE -1 for IPv4). */
static size_t interface_line(char *text, size_t room, const char *name, const struct sockaddr *address, const struct sockaddr *mask,
                             const unsigned char *mac, int internal) {
    char host[64] = "", netmask[64] = "", hardware[18]; int six = address->sa_family == AF_INET6; long long scope = -1;
    if (six) {
        const struct sockaddr_in6 *at = (const struct sockaddr_in6 *)address;
        inet_ntop(AF_INET6, &at->sin6_addr, host, sizeof host); scope = (long long)at->sin6_scope_id;
        if (mask) inet_ntop(AF_INET6, &((const struct sockaddr_in6 *)mask)->sin6_addr, netmask, sizeof netmask);
    } else {
        inet_ntop(AF_INET, &((const struct sockaddr_in *)address)->sin_addr, host, sizeof host);
        if (mask) inet_ntop(AF_INET, &((const struct sockaddr_in *)mask)->sin_addr, netmask, sizeof netmask);
    }
    snprintf(hardware, sizeof hardware, "%02x:%02x:%02x:%02x:%02x:%02x", mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    int n = snprintf(text, room, "%s\t%s\t%s\t%s\t%s\t%d\t%lld\n", name, host, netmask, six ? "IPv6" : "IPv4", hardware, internal, scope);
    return n > 0 && (size_t)n < room ? (size_t)n : 0;
}
void gizlang_system_interfaces(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_SystemText *out) {
    memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
#if defined(_WIN32)
    ULONG size = 16384; IP_ADAPTER_ADDRESSES *list = NULL; ULONG error = ERROR_BUFFER_OVERFLOW;
    for (int tries = 0; error == ERROR_BUFFER_OVERFLOW && tries < 4; tries++) {
        free(list); list = malloc(size); if (!list) { *status = GIZLANG_FAULT_MEMORY; return; }
        error = GetAdaptersAddresses(AF_UNSPEC, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER, NULL, list, &size);
    }
    if (error != ERROR_SUCCESS) { free(list); out->error = uv_translate_sys_error((int)error); return; }
    size_t room = 1;
    for (IP_ADAPTER_ADDRESSES *a = list; a; a = a->Next) for (IP_ADAPTER_UNICAST_ADDRESS *u = a->FirstUnicastAddress; u; u = u->Next) room += 1200;
    char *text = malloc(room); size_t used = 0;
    for (IP_ADAPTER_ADDRESSES *a = list; text && a; a = a->Next) {
        if (a->OperStatus != IfOperStatusUp) continue;
        char name[1024]; if (!utf8_of(a->FriendlyName, -1, name, sizeof name)) continue;
        unsigned char mac[6] = {0}; memcpy(mac, a->PhysicalAddress, a->PhysicalAddressLength < 6 ? a->PhysicalAddressLength : 6);
        for (IP_ADAPTER_UNICAST_ADDRESS *u = a->FirstUnicastAddress; u; u = u->Next) {
            const struct sockaddr *address = u->Address.lpSockaddr;
            if (address->sa_family != AF_INET && address->sa_family != AF_INET6) continue;
            struct sockaddr_storage mask; memset(&mask, 0, sizeof mask); mask.ss_family = address->sa_family;
            unsigned char *bits = address->sa_family == AF_INET6 ? (unsigned char *)&((struct sockaddr_in6 *)&mask)->sin6_addr
                                                                 : (unsigned char *)&((struct sockaddr_in *)&mask)->sin_addr;
            unsigned max_bits = address->sa_family == AF_INET6 ? 128 : 32;
            for (unsigned i = 0; i < u->OnLinkPrefixLength && i < max_bits; i++) bits[i / 8] |= (unsigned char)(0x80 >> (i % 8));
            used += interface_line(text + used, room - used, name, address, (struct sockaddr *)&mask, mac,
                                   a->IfType == IF_TYPE_SOFTWARE_LOOPBACK);
        }
    }
    free(list);
#else
    struct ifaddrs *list;
    if (getifaddrs(&list)) { out->error = -errno; return; }
    size_t room = 1;
    for (struct ifaddrs *a = list; a; a = a->ifa_next) room += strlen(a->ifa_name) + 200;
    char *text = malloc(room); size_t used = 0;
    for (struct ifaddrs *a = list; text && a; a = a->ifa_next) {
        if (!a->ifa_addr || !(a->ifa_flags & IFF_UP) || !(a->ifa_flags & IFF_RUNNING)) continue;
        if (a->ifa_addr->sa_family != AF_INET && a->ifa_addr->sa_family != AF_INET6) continue;
        /* The hardware address is a separate entry of the same name: AF_PACKET on Linux, AF_LINK on macOS. */
        unsigned char mac[6] = {0};
        for (struct ifaddrs *b = list; b; b = b->ifa_next) {
            if (!b->ifa_addr || strcmp(b->ifa_name, a->ifa_name)) continue;
#if defined(__linux__)
            if (b->ifa_addr->sa_family == AF_PACKET) { memcpy(mac, ((struct sockaddr_ll *)b->ifa_addr)->sll_addr, 6); break; }
#elif defined(__APPLE__)
            if (b->ifa_addr->sa_family == AF_LINK) { memcpy(mac, LLADDR((struct sockaddr_dl *)b->ifa_addr), 6); break; }
#endif
        }
        used += interface_line(text + used, room - used, a->ifa_name, a->ifa_addr, a->ifa_netmask, mac, (a->ifa_flags & IFF_LOOPBACK) != 0);
    }
    freeifaddrs(list);
#endif
    if (!text) { *status = GIZLANG_FAULT_MEMORY; return; }
    system_text(status, context, text, used, 0, out); free(text);
}
/* System.hostname and osInfo: "HOSTNAME\nSYSNAME\nRELEASE\nVERSION\nMACHINE" (uname; on Windows "Windows_NT", the
 * build as MAJOR.MINOR.BUILD and the product name). */
void gizlang_system_host(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_SystemText *out) {
    memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
    char text[2048];
#if defined(_WIN32)
    wchar_t wide[256]; DWORD size = 256; char host[1024], release[64], version[256];
    if (!GetComputerNameExW(ComputerNameDnsHostname, wide, &size)) { out->error = uv_translate_sys_error((int)GetLastError()); return; }
    utf8_of(wide, -1, host, sizeof host);
    /* RtlGetVersion tells the true build; GetVersionEx answers what the manifest claims. */
    RTL_OSVERSIONINFOW info = {.dwOSVersionInfoSize = sizeof info};
    LONG (WINAPI *get_version)(RTL_OSVERSIONINFOW *) =
        (LONG (WINAPI *)(RTL_OSVERSIONINFOW *))(void *)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion");
    if (!get_version || get_version(&info)) memset(&info, 0, sizeof info);
    snprintf(release, sizeof release, "%lu.%lu.%lu", info.dwMajorVersion, info.dwMinorVersion, info.dwBuildNumber);
    machine_registry_text(L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion", L"ProductName", version, sizeof version);
    SYSTEM_INFO machine; GetNativeSystemInfo(&machine);
    const char *architecture = machine.wProcessorArchitecture == PROCESSOR_ARCHITECTURE_AMD64 ? "x86_64"
        : machine.wProcessorArchitecture == PROCESSOR_ARCHITECTURE_ARM64 ? "arm64"
        : machine.wProcessorArchitecture == PROCESSOR_ARCHITECTURE_INTEL ? "i686" : "unknown";
    int n = snprintf(text, sizeof text, "%s\nWindows_NT\n%s\n%s\n%s", host, release, version, architecture);
#else
    char host[256]; struct utsname name;
    if (gethostname(host, sizeof host)) { out->error = -errno; return; }
    host[sizeof host - 1] = 0;
    if (uname(&name)) { out->error = -errno; return; }
    int n = snprintf(text, sizeof text, "%s\n%s\n%s\n%s\n%s", host, name.sysname, name.release, name.version, name.machine);
#endif
    system_text(status, context, text, n > 0 && (size_t)n < sizeof text ? (size_t)n : 0, 0, out);
}
/* System.loadAverage, uptime and memoryInfo: "ONE FIVE FIFTEEN UPTIME TOTAL AVAILABLE", the load averages (0 on
 * Windows, which has none), seconds since boot and bytes of physical memory (Linux MemAvailable, macOS free and inactive
 * pages, Windows available physical memory). */
void gizlang_system_load(int32_t *status, Gizlang_Context *context, int64_t system, Gizlang_OwnedSlice *out) {
    *out = (Gizlang_OwnedSlice){0}; if (!find(status, system, 1u << SYSTEM)) return;
    double load[3] = {0, 0, 0}, uptime = 0; uint64_t total = 0, available = 0;
#if defined(_WIN32)
    uptime = (double)GetTickCount64() / 1000;
    MEMORYSTATUSEX memory = {.dwLength = sizeof memory};
    if (GlobalMemoryStatusEx(&memory)) { total = memory.ullTotalPhys; available = memory.ullAvailPhys; }
#else
    if (getloadavg(load, 3) < 0) load[0] = load[1] = load[2] = 0;
#if defined(__linux__)
    struct timespec boot; if (!clock_gettime(CLOCK_BOOTTIME, &boot)) uptime = (double)boot.tv_sec + (double)boot.tv_nsec / 1e9;
    FILE *file = fopen("/proc/meminfo", "r"); char line[256];
    while (file && fgets(line, sizeof line, file)) {
        unsigned long long kib;
        if (sscanf(line, "MemTotal: %llu kB", &kib) == 1) total = kib * 1024;
        else if (sscanf(line, "MemAvailable: %llu kB", &kib) == 1) available = kib * 1024;
    }
    if (file) fclose(file);
    /* No more than the room of the process's cgroups (memory.giz hostRoom): MemAvailable is the host's, and ThinLTO
     * took 16 jobs from it in an 8 GiB scope, and the kernel killed the link (2026-11-18). */
    { int64_t room = gizlang_memory_room(); if (room >= 0 && (uint64_t)room < available) available = (uint64_t)room; }
    struct sysinfo info;
    if ((!total || !available) && !sysinfo(&info)) {
        if (!total) total = (uint64_t)info.totalram * info.mem_unit;
        if (!available) available = (uint64_t)info.freeram * info.mem_unit;
    }
#elif defined(__APPLE__)
    struct timeval boot; size_t size = sizeof boot; int boot_name[2] = {CTL_KERN, KERN_BOOTTIME};
    if (!sysctl(boot_name, 2, &boot, &size, NULL, 0)) uptime = difftime(time(NULL), boot.tv_sec);
    uint64_t memory; size = sizeof memory; if (!sysctlbyname("hw.memsize", &memory, &size, NULL, 0)) total = memory;
    vm_statistics64_data_t pages; mach_msg_type_number_t count = HOST_VM_INFO64_COUNT;
    if (host_statistics64(mach_host_self(), HOST_VM_INFO64, (host_info64_t)&pages, &count) == KERN_SUCCESS)
        available = ((uint64_t)pages.free_count + pages.inactive_count) * (uint64_t)sysconf(_SC_PAGESIZE);
#endif
#endif
    char text[256];
    int n = snprintf(text, sizeof text, "%.17g %.17g %.17g %.17g %llu %llu", load[0], load[1], load[2], uptime,
                     (unsigned long long)total, (unsigned long long)available);
    owned(context, status, text, n, out);
}
typedef struct { int64_t value, error; } Gizlang_SystemValue;
#if defined(_WIN32)
/* The process PID (0: this one), opened for ACCESS, or NULL with the error in *ERROR. */
static HANDLE process_open(int64_t pid, DWORD access, int64_t *error) {
    HANDLE process = pid == 0 ? GetCurrentProcess() : OpenProcess(access, FALSE, (DWORD)pid);
    if (!process) *error = uv_translate_sys_error((int)GetLastError());
    return process;
}
#endif
/* System.priority: the nice value of PID (0: this process), -20 to 19; Windows' priority classes map onto it. */
void gizlang_system_priority(int32_t *status, Gizlang_Context *context, int64_t system, int64_t pid, Gizlang_SystemValue *out) {
    (void)context; memset(out, 0, sizeof *out); if (!find(status, system, 1u << SYSTEM)) return;
#if defined(_WIN32)
    HANDLE process = process_open(pid, PROCESS_QUERY_LIMITED_INFORMATION, &out->error); if (!process) return;
    DWORD class = GetPriorityClass(process);
    if (!class) out->error = uv_translate_sys_error((int)GetLastError());
    if (pid != 0) CloseHandle(process);
    out->value = class == REALTIME_PRIORITY_CLASS ? -20 : class == HIGH_PRIORITY_CLASS ? -14
        : class == ABOVE_NORMAL_PRIORITY_CLASS ? -7 : class == BELOW_NORMAL_PRIORITY_CLASS ? 10
        : class == IDLE_PRIORITY_CLASS ? 19 : 0;
#else
    /* -1 is a valid priority: only errno tells a failure. */
    errno = 0; int value = getpriority(PRIO_PROCESS, (id_t)pid);
    if (value == -1 && errno) out->error = -errno; else out->value = value;
#endif
}
/* System.setPriority: sets the nice value of PID (0: this process) to PRIORITY, -20 to 19; on Windows the nearest
 * priority class. */
int64_t gizlang_system_set_priority(int32_t *status, Gizlang_Context *context, int64_t system, int64_t pid, int64_t priority) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    if (priority < -20 || priority > 19) return UV_EINVAL;
#if defined(_WIN32)
    int64_t error = 0; HANDLE process = process_open(pid, PROCESS_SET_INFORMATION, &error); if (!process) return error;
    DWORD class = priority < -14 ? REALTIME_PRIORITY_CLASS : priority < -7 ? HIGH_PRIORITY_CLASS
        : priority < 0 ? ABOVE_NORMAL_PRIORITY_CLASS : priority < 10 ? NORMAL_PRIORITY_CLASS
        : priority < 19 ? BELOW_NORMAL_PRIORITY_CLASS : IDLE_PRIORITY_CLASS;
    if (!SetPriorityClass(process, class)) error = uv_translate_sys_error((int)GetLastError());
    if (pid != 0) CloseHandle(process);
    return error;
#else
    return setpriority(PRIO_PROCESS, (id_t)pid, (int)priority) ? -errno : 0;
#endif
}
/* System.parentProcessId: the id of the process that started this one; 0 when Windows no longer knows it. */
int64_t gizlang_system_parent(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
#if defined(_WIN32)
    HANDLE snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0); if (snapshot == INVALID_HANDLE_VALUE) return 0;
    PROCESSENTRY32W entry = {.dwSize = sizeof entry}; DWORD self = GetCurrentProcessId(); int64_t parent = 0;
    for (BOOL more = Process32FirstW(snapshot, &entry); more; more = Process32NextW(snapshot, &entry))
        if (entry.th32ProcessID == self) { parent = entry.th32ParentProcessID; break; }
    CloseHandle(snapshot); return parent;
#else
    return getppid();
#endif
}
/* System.availableParallelism: the CPUs this process may run on, lowered by the cgroup quota (parallel.c). */
int64_t gizlang_system_parallelism(int32_t *status, Gizlang_Context *context, int64_t system) {
    (void)context; if (!find(status, system, 1u << SYSTEM)) return 0;
    return gizlang_cpus_allowed();
}
