// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* A small Node-API addon for tests/vm (napi/addon.js): functions, strings, callbacks, a class that wraps its state,
 * errors and a promise settled by async work. It declares the Node-API it uses itself, so the same build loads in Node. */
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef int napi_status;
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_ref__ *napi_ref;
typedef struct napi_callback_info__ *napi_callback_info;
typedef struct napi_deferred__ *napi_deferred;
typedef struct napi_async_work__ *napi_async_work;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
typedef void (*napi_finalize)(napi_env, void *, void *);
napi_status napi_set_instance_data(napi_env, void *, napi_finalize, void *);
napi_status napi_get_instance_data(napi_env, void **);
typedef struct {
    const char *utf8name; napi_value name; napi_callback method, getter, setter; napi_value value; int attributes; void *data;
} napi_property_descriptor;
enum { napi_default = 0, napi_writable = 1, napi_enumerable = 2, napi_configurable = 4 };
napi_status napi_create_function(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
napi_status napi_get_cb_info(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
napi_status napi_get_value_double(napi_env, napi_value, double *);
napi_status napi_create_double(napi_env, double, napi_value *);
napi_status napi_get_value_string_utf8(napi_env, napi_value, char *, size_t, size_t *);
napi_status napi_create_string_utf8(napi_env, const char *, size_t, napi_value *);
napi_status napi_call_function(napi_env, napi_value, napi_value, size_t, const napi_value *, napi_value *);
napi_status napi_get_undefined(napi_env, napi_value *);
napi_status napi_create_object(napi_env, napi_value *);
napi_status napi_set_named_property(napi_env, napi_value, const char *, napi_value);
napi_status napi_get_named_property(napi_env, napi_value, const char *, napi_value *);
napi_status napi_define_properties(napi_env, napi_value, size_t, const napi_property_descriptor *);
napi_status napi_define_class(napi_env, const char *, size_t, napi_callback, void *, size_t, const napi_property_descriptor *, napi_value *);
napi_status napi_wrap(napi_env, napi_value, void *, napi_finalize, void *, napi_ref *);
napi_status napi_unwrap(napi_env, napi_value, void **);
napi_status napi_throw_error(napi_env, const char *, const char *);
napi_status napi_typeof(napi_env, napi_value, int *);
napi_status napi_get_array_length(napi_env, napi_value, uint32_t *);
napi_status napi_get_element(napi_env, napi_value, uint32_t, napi_value *);
napi_status napi_create_array(napi_env, napi_value *);
napi_status napi_set_element(napi_env, napi_value, uint32_t, napi_value);
napi_status napi_get_property_names(napi_env, napi_value, napi_value *);
napi_status napi_create_promise(napi_env, napi_deferred *, napi_value *);
napi_status napi_resolve_deferred(napi_env, napi_deferred, napi_value);
napi_status napi_create_async_work(napi_env, napi_value, napi_value, void (*)(napi_env, void *), void (*)(napi_env, napi_status, void *), void *, napi_async_work *);
napi_status napi_queue_async_work(napi_env, napi_async_work);
napi_status napi_delete_async_work(napi_env, napi_async_work);
napi_status napi_is_exception_pending(napi_env, bool *);
napi_status napi_get_and_clear_last_exception(napi_env, napi_value *);

static napi_value arg(napi_env env, napi_callback_info info, size_t i, napi_value *self) {
    napi_value argv[4]; size_t argc = 4;
    napi_get_cb_info(env, info, &argc, argv, self, NULL);
    if (i < argc) return argv[i];
    napi_value u; napi_get_undefined(env, &u); return u;
}
static napi_value number(napi_env env, double d) { napi_value v; napi_create_double(env, d, &v); return v; }
static napi_value text(napi_env env, const char *s) { napi_value v; napi_create_string_utf8(env, s, strlen(s), &v); return v; }

/* add(a, b): a + b. */
static napi_value add(napi_env env, napi_callback_info info) {
    double a = 0, b = 0;
    napi_get_value_double(env, arg(env, info, 0, NULL), &a);
    napi_get_value_double(env, arg(env, info, 1, NULL), &b);
    return number(env, a + b);
}
/* greet(name): "hello, NAME" (a name over 15 bytes is cut, as the 16-byte buffer holds). */
static napi_value greet(napi_env env, napi_callback_info info) {
    char name[16]; size_t n = 0, whole = 0;
    napi_value given = arg(env, info, 0, NULL);
    napi_get_value_string_utf8(env, given, NULL, 0, &whole);
    napi_get_value_string_utf8(env, given, name, sizeof name, &n);
    char out[64]; snprintf(out, sizeof out, "hello, %s (%zu of %zu bytes)", name, n, whole);
    return text(env, out);
}
/* each(list, fn): [fn(x, i) for each x], or the first exception fn throws, left pending. */
static napi_value each(napi_env env, napi_callback_info info) {
    napi_value list = arg(env, info, 0, NULL), fn = arg(env, info, 1, NULL), out, u;
    uint32_t n = 0;
    napi_get_array_length(env, list, &n);
    napi_create_array(env, &out);
    napi_get_undefined(env, &u);
    for (uint32_t i = 0; i < n; i++) {
        napi_value args[2], r;
        napi_get_element(env, list, i, &args[0]);
        args[1] = number(env, i);
        if (napi_call_function(env, u, fn, 2, args, &r) != 0) return NULL;
        napi_set_element(env, out, i, r);
    }
    return out;
}
/* describe(value): its napi_typeof and, for an object, its keys joined. */
static napi_value describe(napi_env env, napi_callback_info info) {
    static const char *const kinds[] = { "undefined", "null", "boolean", "number", "string", "symbol", "object",
        "function", "external", "bigint" };
    napi_value v = arg(env, info, 0, NULL);
    int t = 0; napi_typeof(env, v, &t);
    char out[256]; snprintf(out, sizeof out, "%s", kinds[t]);
    if (t == 6) {
        napi_value keys; uint32_t n = 0;
        napi_get_property_names(env, v, &keys);
        napi_get_array_length(env, keys, &n);
        for (uint32_t i = 0; i < n; i++) {
            napi_value k; char key[32]; size_t kn;
            napi_get_element(env, keys, i, &k);
            napi_get_value_string_utf8(env, k, key, sizeof key, &kn);
            strncat(out, i ? "," : " ", sizeof out - strlen(out) - 1);
            strncat(out, key, sizeof out - strlen(out) - 1);
        }
    }
    return text(env, out);
}
/* fail(message): throws an Error with code E_ADDON. */
static napi_value fail(napi_env env, napi_callback_info info) {
    char message[64]; size_t n;
    napi_get_value_string_utf8(env, arg(env, info, 0, NULL), message, sizeof message, &n);
    napi_throw_error(env, "E_ADDON", message);
    return NULL;
}
/* tryCall(fn): what fn threw, caught here and given back, or "no exception". */
static napi_value try_call(napi_env env, napi_callback_info info) {
    napi_value fn = arg(env, info, 0, NULL), u, r;
    napi_get_undefined(env, &u);
    napi_call_function(env, u, fn, 0, NULL, &r);
    bool pending = false;
    napi_is_exception_pending(env, &pending);
    if (!pending) return text(env, "no exception");
    napi_value e; napi_get_and_clear_last_exception(env, &e);
    return e;
}

/* Counter(start): increment(by) and value, its count in C. */
typedef struct { double count; } Counter;
static napi_value counter_new(napi_env env, napi_callback_info info) {
    napi_value self;
    napi_value start = arg(env, info, 0, &self);
    Counter *c = malloc(sizeof *c);
    c->count = 0;
    napi_get_value_double(env, start, &c->count);
    napi_wrap(env, self, c, NULL, NULL, NULL);
    return self;
}
static napi_value counter_increment(napi_env env, napi_callback_info info) {
    napi_value self; Counter *c;
    double by = 1;
    napi_value given = arg(env, info, 0, &self);
    int t = 0; napi_typeof(env, given, &t);
    if (t == 3) napi_get_value_double(env, given, &by);
    napi_unwrap(env, self, (void **)&c);
    c->count += by;
    return self;
}
static napi_value counter_value(napi_env env, napi_callback_info info) {
    napi_value self; Counter *c;
    arg(env, info, 0, &self);
    napi_unwrap(env, self, (void **)&c);
    return number(env, c->count);
}

/* sum(n): a promise of 0 + 1 + ... + n - 1, counted by async work off the loop. */
typedef struct { napi_async_work work; napi_deferred deferred; double n, sum; } Sum;
static void sum_execute(napi_env env, void *data) {
    Sum *s = data;
    for (double i = 0; i < s->n; i++) s->sum += i;
}
static void sum_complete(napi_env env, napi_status status, void *data) {
    Sum *s = data;
    napi_resolve_deferred(env, s->deferred, number(env, s->sum));
    napi_delete_async_work(env, s->work);
    free(s);
}
static napi_value sum(napi_env env, napi_callback_info info) {
    Sum *s = calloc(1, sizeof *s);
    napi_get_value_double(env, arg(env, info, 0, NULL), &s->n);
    napi_value promise;
    napi_create_promise(env, &s->deferred, &promise);
    napi_create_async_work(env, NULL, text(env, "sum"), sum_execute, sum_complete, s, &s->work);
    napi_queue_async_work(env, s->work);
    return promise;
}

static int instance_finalized;
static void instance_finalizer(napi_env env, void *data, void *hint) { instance_finalized++; }

napi_value napi_register_module_v1(napi_env env, napi_value exports) {
    /* Node replaces instance data without invoking the old finalizer. */
    void *instance = NULL;
    napi_set_instance_data(env, &instance_finalized, instance_finalizer, NULL);
    napi_set_instance_data(env, exports, NULL, NULL);
    napi_get_instance_data(env, &instance);
    if (instance_finalized || instance != exports) {
        napi_throw_error(env, "E_INSTANCE", "instance data was finalized during replacement");
        return NULL;
    }
    napi_property_descriptor props[] = {
        { "add", NULL, add, NULL, NULL, NULL, napi_enumerable, NULL },
        { "greet", NULL, greet, NULL, NULL, NULL, napi_enumerable, NULL },
        { "each", NULL, each, NULL, NULL, NULL, napi_enumerable, NULL },
        { "describe", NULL, describe, NULL, NULL, NULL, napi_enumerable, NULL },
        { "fail", NULL, fail, NULL, NULL, NULL, napi_enumerable, NULL },
        { "tryCall", NULL, try_call, NULL, NULL, NULL, napi_enumerable, NULL },
        { "sum", NULL, sum, NULL, NULL, NULL, napi_enumerable, NULL },
        { "version", NULL, NULL, NULL, NULL, NULL, napi_enumerable, NULL },
    };
    props[7].value = text(env, "1.0");
    napi_define_properties(env, exports, sizeof props / sizeof *props, props);
    napi_property_descriptor methods[] = {
        { "increment", NULL, counter_increment, NULL, NULL, NULL, napi_default, NULL },
        { "value", NULL, NULL, counter_value, NULL, NULL, napi_default, NULL },
    };
    napi_value cls;
    napi_define_class(env, "Counter", 7, counter_new, NULL, 2, methods, &cls);
    napi_set_named_property(env, exports, "Counter", cls);
    return exports;
}
