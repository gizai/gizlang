// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* A byte layer over a TCP stream of gizlang/system (runtime/system.c), such
 * as TLS (runtime/tls.c). Once installed, the stream's reads and writes go
 * through the layer, an explicit close first lets it finish, and the stream's
 * end releases it. The layer reaches the connection itself through
 * gizlang_stream_receive and gizlang_stream_transmit. Reads return a count, 0
 * at the end or a negative code; a fault is set in *status. */
#ifndef GIZLANG_STREAM_H
#define GIZLANG_STREAM_H
#include "task.h"
#include <stdint.h>

typedef struct {
    int64_t (*read)(int32_t *status, Gizlang_Context *, void *state, int64_t handle, void *into, int64_t limit);
    int64_t (*write)(int32_t *status, Gizlang_Context *, void *state, int64_t handle, const void *data, int64_t length);
    void (*finish)(int32_t *status, Gizlang_Context *, void *state, int64_t handle);
    void (*release)(void *state);
    /* Text for a failure code in [last, first], or NULL. */
    const char *(*describe)(int64_t code);
    int64_t first, last;
    /* Whether the layer holds bytes that a read returns without the connection: a Ready set reports such a stream at
     * once. A TLS handshake's last read can take the peer's first request with it (TCP_NODELAY sends the two at once),
     * and the set then waited for bytes that had come already (tests/sdk/http/pool hung, 2026-10-14). */
    int (*pending)(void *state);
} Gizlang_StreamLayer;
/* Install a layer on a TCP stream without one; 0, or UV_EINVAL. */
int64_t gizlang_stream_layer(int32_t *status, int64_t handle, const Gizlang_StreamLayer *, void *state);
/* The state of LAYER on a TCP stream, or NULL when the stream has another layer or none. */
void *gizlang_stream_layer_state(int32_t *status, int64_t handle, const Gizlang_StreamLayer *layer);
/* LAYER gives the text of its codes (gizlang_system_layer_describe), from its module's start. */
void gizlang_stream_describes(const Gizlang_StreamLayer *layer);
int64_t gizlang_stream_receive(int32_t *status, Gizlang_Context *, int64_t handle, void *into, int64_t limit);
int64_t gizlang_stream_transmit(int32_t *status, Gizlang_Context *, int64_t handle, const void *data, int64_t length);
/* A deadline on the monotonic clock (gizlang_clock_ms) that no read or write of a TCP stream passes; 0 removes it. */
void gizlang_stream_until(int32_t *status, int64_t handle, int64_t until);
/* General trusted native work, on the existing Services I/O owner. Suspends the
 * caller, then settles cancellation before its retained state can be released. */
int64_t gizlang_native_work(int32_t *status,Gizlang_Context *,Gizlang_NativeWork,void *state);
#endif
