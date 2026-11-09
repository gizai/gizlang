// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The bridge's lifecycle contract with a synchronous VM request peer. */
#include "../../../runtime/napi.c"
#include <assert.h>

static int64_t wraps[3];
static int finalized, cleaned, instance_calls;
static void peer(void **from, void *to) {
    Request *q = &co_current->request;
    q->status = napi_ok;
    if (q->op == OP_WRAP) {
        if (wraps[q->a[0]]) q->status = napi_invalid_arg;
        else wraps[q->a[0]] = q->a[1];
    } else if (q->op == OP_UNWRAP) {
        q->r[0] = wraps[q->a[0]];
        if (q->a[1]) wraps[q->a[0]] = 0;
    } else if (q->op == OP_EXTERNAL) q->r[0] = 3;
    else abort();
}
static void finalized_data(napi_env env, void *data, void *hint) { finalized |= (int)(intptr_t)hint; }
static void finalized_instance(napi_env env, void *data, void *hint) { instance_calls++; }
static void cleanup(void *data) { cleaned = cleaned * 10 + (int)(intptr_t)data; }

int main(void) {
    Co co = {0}; co_current = &co; switch_to = peer;
    napi_env env = env_of();
    int shared;
    void *out = NULL;
    assert(napi_wrap(env, (napi_value)1, &shared, finalized_data, (void *)1, NULL) == napi_ok);
    assert(napi_wrap(env, (napi_value)2, &shared, finalized_data, (void *)2, NULL) == napi_ok);
    napi_value external;
    assert(napi_create_external(env, &shared, finalized_data, (void *)4, &external) == napi_ok);
    assert(napi_unwrap(env, (napi_value)2, &out) == napi_ok && out == &shared);
    assert(napi_remove_wrap(env, (napi_value)1, &out) == napi_ok && out == &shared);
    assert(napi_unwrap(env, (napi_value)1, &out) == napi_invalid_arg);
    assert(napi_wrap(env, (napi_value)2, &shared, finalized_data, (void *)8, NULL) == napi_invalid_arg);
    assert(napi_set_instance_data(env, &shared, finalized_instance, NULL) == napi_ok);
    assert(napi_set_instance_data(env, NULL, finalized_instance, NULL) == napi_ok);
    assert(instance_calls == 0);
    assert(napi_add_env_cleanup_hook(env, cleanup, (void *)1) == napi_ok);
    assert(napi_add_env_cleanup_hook(env, cleanup, (void *)2) == napi_ok);
    assert(napi_add_env_cleanup_hook(env, cleanup, (void *)3) == napi_ok);
    assert(napi_remove_env_cleanup_hook(env, cleanup, (void *)2) == napi_ok);
    giznapi_teardown();
    assert(finalized == 6 && cleaned == 31 && instance_calls == 1);
    giznapi_teardown();
    assert(finalized == 6 && cleaned == 31 && instance_calls == 1);
    puts("Node-API lifecycle passed");
    return 0;
}
