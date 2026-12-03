// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Node-API beside the VM: libgiznapi exports the napi_* functions a native addon (a .node file) calls. The VM
 * (vm/node/napi.giz) loads it before the first addon, with RTLD_GLOBAL, so the addon's references bind to it; giz
 * builds it into the cache (tools/cli/build.giz napiRuntime) and passes its path as GIZNAPI.
 *
 * An addon runs on stacks of its own (coroutines), as runtime/cpython.c's C does: the VM enters a C function (a
 * module's init, a function's callback, a finalizer, an async work's completion) on a coroutine, and each napi_* call
 * that needs the VM is a request: it fills the coroutine's Request and switches back; the VM serves it (and may enter
 * other functions meanwhile) and resumes. A napi_value is a handle, an index from 1 in the VM's table of the values of
 * the calls in progress; a napi_ref, a napi_deferred and a cbinfo are indexes in its other tables. What needs no value
 * (versions, error info, scopes, instance data) is answered here. */
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>

#define NAPI_EXPORT __attribute__((visibility("default")))
/* The bridge runs inside a program that has no fault to take from it: an allocation the host refuses ends the process
 * with this line, not with a bare abort or a write through NULL. */
static void exhausted(void) { fputs("gizlang: napi: the host has no memory left\n", stderr); abort(); }
static void *must(void *p) { if (!p) exhausted(); return p; }

typedef enum {
    napi_ok, napi_invalid_arg, napi_object_expected, napi_string_expected, napi_name_expected, napi_function_expected,
    napi_number_expected, napi_boolean_expected, napi_array_expected, napi_generic_failure, napi_pending_exception,
    napi_cancelled, napi_escape_called_twice, napi_handle_scope_mismatch, napi_callback_scope_mismatch,
    napi_queue_full, napi_closing, napi_bigint_expected, napi_date_expected, napi_arraybuffer_expected,
    napi_detachable_arraybuffer_expected, napi_would_deadlock, napi_no_external_buffers_allowed, napi_cannot_run_js
} napi_status;
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_ref__ *napi_ref;
typedef struct napi_handle_scope__ *napi_handle_scope;
typedef struct napi_escapable_handle_scope__ *napi_escapable_handle_scope;
typedef struct napi_callback_info__ *napi_callback_info;
typedef struct napi_deferred__ *napi_deferred;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
typedef void (*napi_finalize)(napi_env, void *data, void *hint);
typedef void (*napi_async_execute_callback)(napi_env, void *data);
typedef void (*napi_async_complete_callback)(napi_env, napi_status, void *data);
typedef int napi_valuetype;
typedef int napi_property_attributes;
typedef struct {
    const char *utf8name;
    napi_value name;
    napi_callback method, getter, setter;
    napi_value value;
    napi_property_attributes attributes;
    void *data;
} napi_property_descriptor;
typedef struct {
    const char *error_message;
    void *engine_reserved;
    uint32_t engine_error_code;
    napi_status error_code;
} napi_extended_error_info;
typedef struct { uint32_t major, minor, patch; const char *release; } napi_node_version;
typedef struct {
    int nm_version;
    unsigned int nm_flags;
    const char *nm_filename;
    napi_value (*nm_register_func)(napi_env, napi_value);
    const char *nm_modname;
    void *nm_priv;
    void *reserved[4];
} napi_module;
typedef struct napi_async_work__ {
    napi_async_execute_callback execute;
    napi_async_complete_callback complete;
    void *data;
} *napi_async_work;
#define NAPI_AUTO_LENGTH SIZE_MAX

/* ---- the gizlang runtime's stack switch, given by the VM (giznapi_bind) */
#include "coroutine.h"
static SwitchFn switch_to; static PrepareFn stack_prepare;

/* ---- requests: vm/node/napi.giz reads them at these offsets: op 0, a[i] 8 + 8i, status 72, r[i] 80 + 8i. A done
 * coroutine has op 0 and its function's result in r[0]. */
typedef struct { int64_t op; int64_t a[8]; int64_t status; int64_t r[2]; } Request;
/* The ops, in vm/node/napi.giz's order. */
enum {
    OP_DONE, OP_UNDEFINED, OP_NULL, OP_GLOBAL, OP_BOOLEAN, OP_OBJECT, OP_ARRAY, OP_NUMBER, OP_STRING, OP_SYMBOL,
    OP_FUNCTION, OP_ERROR, OP_TYPEOF, OP_GET_NUMBER, OP_GET_BOOL, OP_GET_STRING, OP_COERCE, OP_PROTOTYPE, OP_GET,
    OP_SET, OP_HAS, OP_DELETE, OP_HAS_OWN, OP_KEYS, OP_IS_ARRAY, OP_LENGTH, OP_EQUALS, OP_CALL, OP_NEW, OP_INSTANCEOF,
    OP_CB_INFO, OP_NEW_TARGET, OP_DEFINE, OP_CLASS, OP_WRAP, OP_UNWRAP, OP_EXTERNAL, OP_EXTERNAL_VALUE, OP_REFERENCE,
    OP_REFERENCE_ADJUST, OP_REFERENCE_VALUE, OP_THROW, OP_PENDING, OP_TAKE_EXCEPTION, OP_IS_ERROR, OP_PROMISE,
    OP_SETTLE, OP_IS_PROMISE, OP_QUEUE_WORK, OP_FREEZE, OP_ARRAY_LENGTH
};
/* How a coroutine calls its function: (env, x) giving a value, (env, a, b) finalizing, (env, status, data) completing. */
enum { CALL_VALUE, CALL_FINALIZE, CALL_COMPLETE };

/* ---- coroutines */
typedef struct Co {
    void *sp, *caller_sp, *stack;
    Request request;
    int64_t fn, kind, a, b;
    struct Co *next_free;
} Co;
static Co *co_free, *co_current;
static struct napi_env__ { int unused; } the_env;
static napi_env env_of(void) { return &the_env; }

static void co_main(void) {
    Co *c = co_current;
    napi_value r = NULL;
    if (c->kind == CALL_VALUE) r = ((napi_callback)c->fn)(env_of(), (napi_callback_info)c->a);
    else if (c->kind == CALL_FINALIZE) ((napi_finalize)c->fn)(env_of(), (void *)c->a, (void *)c->b);
    else ((napi_async_complete_callback)c->fn)(env_of(), (napi_status)c->a, (void *)c->b);
    c->request.op = OP_DONE;
    c->request.r[0] = (int64_t)r;
    c->next_free = co_free; co_free = c;
    switch_to(&c->sp, c->caller_sp);
}
/* The coroutine's turn until its next request or its end; the request it stopped at. */
static Request *run(Co *c) {
    Co *before = co_current;
    co_current = c;
    switch_to(&c->caller_sp, c->sp);
    co_current = before;
    return &c->request;
}
/* The VM's: the runtime's stack switch and stack preparation. */
NAPI_EXPORT void giznapi_bind(SwitchFn s, PrepareFn p) { switch_to = s; stack_prepare = p; }
/* The VM's: runs FN as KIND with A and B on a new coroutine; the request it stops at (op 0: it ended). */
NAPI_EXPORT Request *giznapi_enter(int64_t fn, int64_t kind, int64_t a, int64_t b) {
    Co *c = co_free;
    if (c) co_free = c->next_free;
    else {
        c = must(calloc(1, sizeof(Co)));
        c->stack = coroutine_stack_alloc(exhausted);
    }
    c->fn = fn; c->kind = kind; c->a = a; c->b = b;
    stack_prepare(&c->sp, c->stack, STACK_BYTES, co_main);
    return run(c);
}
/* The VM's: resumes the coroutine of REQUEST once it was served. */
NAPI_EXPORT Request *giznapi_resume(Request *request) {
    return run((Co *)((char *)request - offsetof(Co, request)));
}
/* The VM's: an async work's execute, on the task that runs it. */
NAPI_EXPORT int64_t giznapi_execute(napi_async_work work) { work->execute(env_of(), work->data); return 0; }

/* ---- the last error (napi_get_last_error_info) */
static napi_extended_error_info last_error;
static const char *const messages[] = {
    NULL, "Invalid argument", "An object was expected", "A string was expected",
    "A string or symbol was expected", "A function was expected", "A number was expected", "A boolean was expected",
    "An array was expected", "Unknown failure", "An exception is pending", "The async work item was cancelled",
    "napi_escape_handle already called on scope", "Invalid handle scope usage", "Invalid callback scope usage",
    "Thread-safe function queue is full", "Thread-safe function handle is closing", "A bigint was expected",
    "A date was expected", "An arraybuffer was expected", "A detachable arraybuffer was expected",
    "Main thread would deadlock", "External buffers are not allowed", "Cannot run JavaScript"
};
static napi_status done(napi_status s) {
    last_error.error_code = s;
    last_error.error_message = s < (int)(sizeof messages / sizeof *messages) ? messages[s] : NULL;
    return s;
}

/* ---- a request of the running coroutine: OP with up to eight words; its status, and its answer in R */
static napi_status ask(int64_t op, int64_t a0, int64_t a1, int64_t a2, int64_t a3, int64_t a4, int64_t a5, int64_t *r) {
    Co *c = co_current;
    if (!c) return done(napi_cannot_run_js);
    Request *q = &c->request;
    q->op = op; q->a[0] = a0; q->a[1] = a1; q->a[2] = a2; q->a[3] = a3; q->a[4] = a4; q->a[5] = a5;
    q->status = napi_ok; q->r[0] = 0; q->r[1] = 0;
    switch_to(&c->sp, c->caller_sp);
    if (r) *r = q->r[0];
    return done((napi_status)q->status);
}
#define V(x) ((int64_t)(x))
static napi_status ask_value(int64_t op, int64_t a0, int64_t a1, int64_t a2, napi_value *result) {
    if (!result) return done(napi_invalid_arg);
    int64_t r = 0;
    napi_status s = ask(op, a0, a1, a2, 0, 0, 0, &r);
    *result = (napi_value)r;
    return s;
}
static size_t text_length(const char *s, size_t n) { return n == NAPI_AUTO_LENGTH ? strlen(s) : n; }

/* ---- values */
NAPI_EXPORT napi_status napi_get_undefined(napi_env env, napi_value *r) { return ask_value(OP_UNDEFINED, 0, 0, 0, r); }
NAPI_EXPORT napi_status napi_get_null(napi_env env, napi_value *r) { return ask_value(OP_NULL, 0, 0, 0, r); }
NAPI_EXPORT napi_status napi_get_global(napi_env env, napi_value *r) { return ask_value(OP_GLOBAL, 0, 0, 0, r); }
NAPI_EXPORT napi_status napi_get_boolean(napi_env env, bool value, napi_value *r) {
    return ask_value(OP_BOOLEAN, value, 0, 0, r);
}
NAPI_EXPORT napi_status napi_create_object(napi_env env, napi_value *r) { return ask_value(OP_OBJECT, 0, 0, 0, r); }
NAPI_EXPORT napi_status napi_create_array(napi_env env, napi_value *r) { return ask_value(OP_ARRAY, 0, 0, 0, r); }
NAPI_EXPORT napi_status napi_create_array_with_length(napi_env env, size_t n, napi_value *r) {
    return ask_value(OP_ARRAY_LENGTH, V(n), 0, 0, r);
}
static napi_status number(double d, napi_value *r) { int64_t bits; memcpy(&bits, &d, 8); return ask_value(OP_NUMBER, bits, 0, 0, r); }
NAPI_EXPORT napi_status napi_create_double(napi_env env, double v, napi_value *r) { return number(v, r); }
NAPI_EXPORT napi_status napi_create_int32(napi_env env, int32_t v, napi_value *r) { return number(v, r); }
NAPI_EXPORT napi_status napi_create_uint32(napi_env env, uint32_t v, napi_value *r) { return number(v, r); }
NAPI_EXPORT napi_status napi_create_int64(napi_env env, int64_t v, napi_value *r) { return number((double)v, r); }
NAPI_EXPORT napi_status napi_create_string_utf8(napi_env env, const char *s, size_t n, napi_value *r) {
    if (!s && n) return done(napi_invalid_arg);
    return ask_value(OP_STRING, V(s), V(s ? text_length(s, n) : 0), 0, r);
}
NAPI_EXPORT napi_status napi_create_string_latin1(napi_env env, const char *s, size_t n, napi_value *r) {
    if (!s && n) return done(napi_invalid_arg);
    n = s ? text_length(s, n) : 0;
    char *u = must(malloc(n * 2 + 1)); size_t k = 0;
    for (size_t i = 0; i < n; i++) {
        unsigned char c = (unsigned char)s[i];
        if (c < 0x80) u[k++] = (char)c; else { u[k++] = (char)(0xC0 | (c >> 6)); u[k++] = (char)(0x80 | (c & 0x3F)); }
    }
    napi_status st = ask_value(OP_STRING, V(u), V(k), 0, r);
    free(u);
    return st;
}
NAPI_EXPORT napi_status napi_create_string_utf16(napi_env env, const uint16_t *s, size_t n, napi_value *r) {
    if (!s && n) return done(napi_invalid_arg);
    if (s && n == NAPI_AUTO_LENGTH) { n = 0; while (s[n]) n++; }
    if (!s) n = 0;
    char *u = must(malloc(n * 3 + 1)); size_t k = 0;
    for (size_t i = 0; i < n; i++) {
        uint32_t c = s[i];
        if (c >= 0xD800 && c < 0xDC00 && i + 1 < n && s[i + 1] >= 0xDC00 && s[i + 1] < 0xE000) {
            c = 0x10000 + ((c - 0xD800) << 10) + (s[++i] - 0xDC00);
        } else if (c >= 0xD800 && c < 0xE000) c = 0xFFFD;
        if (c < 0x80) u[k++] = (char)c;
        else if (c < 0x800) { u[k++] = (char)(0xC0 | (c >> 6)); u[k++] = (char)(0x80 | (c & 0x3F)); }
        else if (c < 0x10000) {
            u[k++] = (char)(0xE0 | (c >> 12)); u[k++] = (char)(0x80 | ((c >> 6) & 0x3F)); u[k++] = (char)(0x80 | (c & 0x3F));
        } else {
            u[k++] = (char)(0xF0 | (c >> 18)); u[k++] = (char)(0x80 | ((c >> 12) & 0x3F));
            u[k++] = (char)(0x80 | ((c >> 6) & 0x3F)); u[k++] = (char)(0x80 | (c & 0x3F));
        }
    }
    napi_status st = ask_value(OP_STRING, V(u), V(k), 0, r);
    free(u);
    return st;
}
NAPI_EXPORT napi_status napi_create_symbol(napi_env env, napi_value description, napi_value *r) {
    return ask_value(OP_SYMBOL, V(description), 0, 0, r);
}
NAPI_EXPORT napi_status napi_create_function(
    napi_env env, const char *name, size_t n, napi_callback cb, void *data, napi_value *r
) {
    if (!cb || !r) return done(napi_invalid_arg);
    int64_t out = 0;
    napi_status s = ask(OP_FUNCTION, V(name), V(name ? text_length(name, n) : 0), V(cb), V(data), 0, 0, &out);
    *r = (napi_value)out;
    return s;
}
/* Errors by kind: 0 Error, 1 TypeError, 2 RangeError, 3 SyntaxError. */
static napi_status error(int kind, napi_value code, napi_value msg, napi_value *r) {
    return ask_value(OP_ERROR, kind, V(code), V(msg), r);
}
NAPI_EXPORT napi_status napi_create_error(napi_env env, napi_value code, napi_value msg, napi_value *r) {
    return error(0, code, msg, r);
}
NAPI_EXPORT napi_status napi_create_type_error(napi_env env, napi_value code, napi_value msg, napi_value *r) {
    return error(1, code, msg, r);
}
NAPI_EXPORT napi_status napi_create_range_error(napi_env env, napi_value code, napi_value msg, napi_value *r) {
    return error(2, code, msg, r);
}
NAPI_EXPORT napi_status node_api_create_syntax_error(napi_env env, napi_value code, napi_value msg, napi_value *r) {
    return error(3, code, msg, r);
}
static napi_status throw_new(int kind, const char *code, const char *msg) {
    napi_value c = NULL, m = NULL, e = NULL;
    napi_status s;
    if (code && (s = napi_create_string_utf8(env_of(), code, NAPI_AUTO_LENGTH, &c)) != napi_ok) return s;
    if ((s = napi_create_string_utf8(env_of(), msg ? msg : "", NAPI_AUTO_LENGTH, &m)) != napi_ok) return s;
    if ((s = error(kind, c, m, &e)) != napi_ok) return s;
    return ask(OP_THROW, V(e), 0, 0, 0, 0, 0, NULL);
}
NAPI_EXPORT napi_status napi_throw(napi_env env, napi_value e) { return ask(OP_THROW, V(e), 0, 0, 0, 0, 0, NULL); }
NAPI_EXPORT napi_status napi_throw_error(napi_env env, const char *code, const char *msg) { return throw_new(0, code, msg); }
NAPI_EXPORT napi_status napi_throw_type_error(napi_env env, const char *code, const char *msg) {
    return throw_new(1, code, msg);
}
NAPI_EXPORT napi_status napi_throw_range_error(napi_env env, const char *code, const char *msg) {
    return throw_new(2, code, msg);
}
NAPI_EXPORT napi_status node_api_throw_syntax_error(napi_env env, const char *code, const char *msg) {
    return throw_new(3, code, msg);
}
NAPI_EXPORT napi_status napi_is_error(napi_env env, napi_value v, bool *r) {
    int64_t out = 0; napi_status s = ask(OP_IS_ERROR, V(v), 0, 0, 0, 0, 0, &out); if (r) *r = out != 0; return s;
}
NAPI_EXPORT napi_status napi_is_exception_pending(napi_env env, bool *r) {
    int64_t out = 0; napi_status s = ask(OP_PENDING, 0, 0, 0, 0, 0, 0, &out); if (r) *r = out != 0; return s;
}
NAPI_EXPORT napi_status napi_get_and_clear_last_exception(napi_env env, napi_value *r) {
    return ask_value(OP_TAKE_EXCEPTION, 0, 0, 0, r);
}
NAPI_EXPORT napi_status napi_typeof(napi_env env, napi_value v, napi_valuetype *r) {
    int64_t out = 0; napi_status s = ask(OP_TYPEOF, V(v), 0, 0, 0, 0, 0, &out); if (r) *r = (napi_valuetype)out; return s;
}

/* ---- reading values */
static napi_status get_double(napi_value v, double *d) {
    int64_t bits = 0;
    napi_status s = ask(OP_GET_NUMBER, V(v), 0, 0, 0, 0, 0, &bits);
    memcpy(d, &bits, 8);
    return s;
}
NAPI_EXPORT napi_status napi_get_value_double(napi_env env, napi_value v, double *r) {
    double d = 0; napi_status s = get_double(v, &d); if (r) *r = d; return s;
}
/* ToInt32 of a double, as V8's Int32Value: NaN and the infinities give 0, the rest wraps modulo 2^32. */
static uint32_t wrapped(double d) {
    if (!__builtin_isfinite(d)) return 0;
    double m = __builtin_fmod(__builtin_trunc(d), 4294967296.0);
    if (m < 0) m += 4294967296.0;
    return (uint32_t)m;
}
NAPI_EXPORT napi_status napi_get_value_int32(napi_env env, napi_value v, int32_t *r) {
    double d = 0; napi_status s = get_double(v, &d); if (r) *r = (int32_t)wrapped(d); return s;
}
NAPI_EXPORT napi_status napi_get_value_uint32(napi_env env, napi_value v, uint32_t *r) {
    double d = 0; napi_status s = get_double(v, &d); if (r) *r = wrapped(d); return s;
}
NAPI_EXPORT napi_status napi_get_value_int64(napi_env env, napi_value v, int64_t *r) {
    double d = 0; napi_status s = get_double(v, &d);
    if (r) *r = !__builtin_isfinite(d) ? 0 : d >= 9.2233720368547758e18 ? INT64_MAX
        : d <= -9.2233720368547758e18 ? INT64_MIN : (int64_t)d;
    return s;
}
NAPI_EXPORT napi_status napi_get_value_bool(napi_env env, napi_value v, bool *r) {
    int64_t out = 0; napi_status s = ask(OP_GET_BOOL, V(v), 0, 0, 0, 0, 0, &out); if (r) *r = out != 0; return s;
}
/* The string V as UTF-8 into BUF of SIZE bytes (cut at a whole character, then a NUL), or its length when BUF is NULL. */
NAPI_EXPORT napi_status napi_get_value_string_utf8(napi_env env, napi_value v, char *buf, size_t size, size_t *r) {
    if (!buf && !r) return done(napi_invalid_arg);
    int64_t out = 0;
    napi_status s = ask(OP_GET_STRING, V(v), V(buf), buf ? V(size) : 0, 0, 0, 0, &out);
    if (r) *r = (size_t)out;
    return s;
}
/* The string V as UTF-8 in a new buffer, for the latin1 and utf16 readers. */
static napi_status utf8_of(napi_value v, char **text, size_t *n) {
    size_t length = 0;
    napi_status s = napi_get_value_string_utf8(env_of(), v, NULL, 0, &length);
    if (s != napi_ok) return s;
    *text = must(malloc(length + 1));
    s = napi_get_value_string_utf8(env_of(), v, *text, length + 1, n);
    if (s != napi_ok) free(*text);
    return s;
}
/* The code point at TEXT[*I], moving *I past it. */
static uint32_t decoded(const unsigned char *t, size_t n, size_t *i) {
    uint32_t c = t[(*i)++];
    if (c >= 0xF8) return 0xFFFD;
    int more = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : c >= 0xC0 ? 1 : 0;
    c &= more == 3 ? 0x07 : more == 2 ? 0x0F : more == 1 ? 0x1F : 0x7F;
    while (more-- > 0 && *i < n) c = (c << 6) | (t[(*i)++] & 0x3F);
    return c > 0x10FFFF || (c >= 0xD800 && c < 0xE000) ? 0xFFFD : c;
}
NAPI_EXPORT napi_status napi_get_value_string_latin1(napi_env env, napi_value v, char *buf, size_t size, size_t *r) {
    char *text; size_t n;
    napi_status s = utf8_of(v, &text, &n);
    if (s != napi_ok) return s;
    size_t k = 0, i = 0;
    while (i < n && (!buf || k + 1 < size)) {
        uint32_t c = decoded((const unsigned char *)text, n, &i);
        if (buf) buf[k] = (char)c;
        k++;
    }
    if (buf && size) buf[k] = 0;
    free(text);
    if (r) *r = k;
    return done(napi_ok);
}
NAPI_EXPORT napi_status napi_get_value_string_utf16(napi_env env, napi_value v, uint16_t *buf, size_t size, size_t *r) {
    char *text; size_t n;
    napi_status s = utf8_of(v, &text, &n);
    if (s != napi_ok) return s;
    size_t k = 0, i = 0;
    while (i < n) {
        uint32_t c = decoded((const unsigned char *)text, n, &i);
        size_t units = c >= 0x10000 ? 2 : 1;
        if (buf && k + units + 1 > size) break;
        if (buf) {
            if (units == 2) { buf[k] = (uint16_t)(0xD800 + ((c - 0x10000) >> 10)); buf[k + 1] = (uint16_t)(0xDC00 + (c & 0x3FF)); }
            else buf[k] = (uint16_t)c;
        }
        k += units;
    }
    if (buf && size) buf[k] = 0;
    free(text);
    if (r) *r = k;
    return done(napi_ok);
}
/* Coercions by kind: 0 boolean, 1 number, 2 object, 3 string. */
NAPI_EXPORT napi_status napi_coerce_to_bool(napi_env env, napi_value v, napi_value *r) { return ask_value(OP_COERCE, V(v), 0, 0, r); }
NAPI_EXPORT napi_status napi_coerce_to_number(napi_env env, napi_value v, napi_value *r) { return ask_value(OP_COERCE, V(v), 1, 0, r); }
NAPI_EXPORT napi_status napi_coerce_to_object(napi_env env, napi_value v, napi_value *r) { return ask_value(OP_COERCE, V(v), 2, 0, r); }
NAPI_EXPORT napi_status napi_coerce_to_string(napi_env env, napi_value v, napi_value *r) { return ask_value(OP_COERCE, V(v), 3, 0, r); }

/* ---- objects */
NAPI_EXPORT napi_status napi_get_prototype(napi_env env, napi_value o, napi_value *r) { return ask_value(OP_PROTOTYPE, V(o), 0, 0, r); }
NAPI_EXPORT napi_status napi_get_property(napi_env env, napi_value o, napi_value k, napi_value *r) {
    return ask_value(OP_GET, V(o), V(k), 0, r);
}
NAPI_EXPORT napi_status napi_set_property(napi_env env, napi_value o, napi_value k, napi_value v) {
    return ask(OP_SET, V(o), V(k), V(v), 0, 0, 0, NULL);
}
static napi_status ask_bool(int64_t op, napi_value o, napi_value k, bool *r) {
    int64_t out = 0; napi_status s = ask(op, V(o), V(k), 0, 0, 0, 0, &out); if (r) *r = out != 0; return s;
}
NAPI_EXPORT napi_status napi_has_property(napi_env env, napi_value o, napi_value k, bool *r) { return ask_bool(OP_HAS, o, k, r); }
NAPI_EXPORT napi_status napi_has_own_property(napi_env env, napi_value o, napi_value k, bool *r) { return ask_bool(OP_HAS_OWN, o, k, r); }
NAPI_EXPORT napi_status napi_delete_property(napi_env env, napi_value o, napi_value k, bool *r) { return ask_bool(OP_DELETE, o, k, r); }
static napi_status name(const char *utf8name, napi_value *k) {
    if (!utf8name) return done(napi_invalid_arg);
    return napi_create_string_utf8(env_of(), utf8name, NAPI_AUTO_LENGTH, k);
}
NAPI_EXPORT napi_status napi_get_named_property(napi_env env, napi_value o, const char *n, napi_value *r) {
    napi_value k; napi_status s = name(n, &k); return s != napi_ok ? s : napi_get_property(env, o, k, r);
}
NAPI_EXPORT napi_status napi_set_named_property(napi_env env, napi_value o, const char *n, napi_value v) {
    napi_value k; napi_status s = name(n, &k); return s != napi_ok ? s : napi_set_property(env, o, k, v);
}
NAPI_EXPORT napi_status napi_has_named_property(napi_env env, napi_value o, const char *n, bool *r) {
    napi_value k; napi_status s = name(n, &k); return s != napi_ok ? s : napi_has_property(env, o, k, r);
}
static napi_status index_key(uint32_t i, napi_value *k) { return number(i, k); }
NAPI_EXPORT napi_status napi_get_element(napi_env env, napi_value o, uint32_t i, napi_value *r) {
    napi_value k; napi_status s = index_key(i, &k); return s != napi_ok ? s : napi_get_property(env, o, k, r);
}
NAPI_EXPORT napi_status napi_set_element(napi_env env, napi_value o, uint32_t i, napi_value v) {
    napi_value k; napi_status s = index_key(i, &k); return s != napi_ok ? s : napi_set_property(env, o, k, v);
}
NAPI_EXPORT napi_status napi_has_element(napi_env env, napi_value o, uint32_t i, bool *r) {
    napi_value k; napi_status s = index_key(i, &k); return s != napi_ok ? s : napi_has_property(env, o, k, r);
}
NAPI_EXPORT napi_status napi_delete_element(napi_env env, napi_value o, uint32_t i, bool *r) {
    napi_value k; napi_status s = index_key(i, &k); return s != napi_ok ? s : napi_delete_property(env, o, k, r);
}
/* The enumerable string keys of O and its prototypes, as for-in gives them (napi_get_property_names); OWN: its own. */
NAPI_EXPORT napi_status napi_get_property_names(napi_env env, napi_value o, napi_value *r) { return ask_value(OP_KEYS, V(o), 0, 0, r); }
NAPI_EXPORT napi_status napi_get_all_property_names(
    napi_env env, napi_value o, int mode, int filter, int conversion, napi_value *r
) {
    return ask_value(OP_KEYS, V(o), mode == 1 ? 1 : 0, 0, r);
}
NAPI_EXPORT napi_status napi_is_array(napi_env env, napi_value v, bool *r) { return ask_bool(OP_IS_ARRAY, v, NULL, r); }
NAPI_EXPORT napi_status napi_get_array_length(napi_env env, napi_value v, uint32_t *r) {
    int64_t out = 0; napi_status s = ask(OP_LENGTH, V(v), 0, 0, 0, 0, 0, &out); if (r) *r = (uint32_t)out; return s;
}
NAPI_EXPORT napi_status napi_strict_equals(napi_env env, napi_value a, napi_value b, bool *r) { return ask_bool(OP_EQUALS, a, b, r); }
NAPI_EXPORT napi_status napi_instanceof(napi_env env, napi_value o, napi_value c, bool *r) { return ask_bool(OP_INSTANCEOF, o, c, r); }
NAPI_EXPORT napi_status napi_object_freeze(napi_env env, napi_value o) { return ask(OP_FREEZE, V(o), 1, 0, 0, 0, 0, NULL); }
NAPI_EXPORT napi_status napi_object_seal(napi_env env, napi_value o) { return ask(OP_FREEZE, V(o), 0, 0, 0, 0, 0, NULL); }

/* ---- functions and classes */
NAPI_EXPORT napi_status napi_call_function(
    napi_env env, napi_value recv, napi_value fn, size_t argc, const napi_value *argv, napi_value *r
) {
    if (argc && !argv) return done(napi_invalid_arg);
    int64_t out = 0;
    napi_status s = ask(OP_CALL, V(recv), V(fn), V(argc), V(argv), 0, 0, &out);
    if (r) *r = (napi_value)out;
    return s;
}
NAPI_EXPORT napi_status napi_new_instance(napi_env env, napi_value c, size_t argc, const napi_value *argv, napi_value *r) {
    if (argc && !argv) return done(napi_invalid_arg);
    return ask_value(OP_NEW, V(c), V(argc), V(argv), r);
}
/* The call INFO's arguments (into ARGV, at most *ARGC, the rest undefined; *ARGC becomes their count), `this` and data. */
NAPI_EXPORT napi_status napi_get_cb_info(
    napi_env env, napi_callback_info info, size_t *argc, napi_value *argv, napi_value *self, void **data
) {
    return ask(OP_CB_INFO, V(info), V(argc), V(argv), V(self), V(data), 0, NULL);
}
NAPI_EXPORT napi_status napi_get_new_target(napi_env env, napi_callback_info info, napi_value *r) {
    return ask_value(OP_NEW_TARGET, V(info), 0, 0, r);
}
/* Descriptors cross as they lie: vm/node/napi.giz reads napi_property_descriptor's 64 bytes. */
_Static_assert(sizeof(napi_property_descriptor) == 64, "napi_property_descriptor is 64 bytes");
NAPI_EXPORT napi_status napi_define_properties(
    napi_env env, napi_value o, size_t n, const napi_property_descriptor *props
) {
    if (n && !props) return done(napi_invalid_arg);
    return ask(OP_DEFINE, V(o), V(n), V(props), 0, 0, 0, NULL);
}
NAPI_EXPORT napi_status napi_define_class(
    napi_env env, const char *name, size_t length, napi_callback ctor, void *data, size_t n,
    const napi_property_descriptor *props, napi_value *r
) {
    if (!ctor || !r || (n && !props)) return done(napi_invalid_arg);
    int64_t out = 0;
    napi_status s = ask(OP_CLASS, V(name), V(name ? text_length(name, length) : 0), V(ctor), V(data), V(n), V(props), &out);
    *r = (napi_value)out;
    return s;
}
/* Registered finalizers for wrapped objects and externals: removed by napi_remove_wrap or run at teardown. */
typedef struct Finalizer { struct Finalizer *next; void *data; napi_finalize fin; void *hint; int active; } Finalizer;
static Finalizer *finalizers;
static Finalizer *add_finalizer(void *data, napi_finalize fin, void *hint) {
    Finalizer *f = must(calloc(1, sizeof(Finalizer)));
    f->data = data; f->fin = fin; f->hint = hint; f->active = 1;
    f->next = finalizers; finalizers = f;
    return f;
}
NAPI_EXPORT napi_status napi_wrap(napi_env env, napi_value o, void *native, napi_finalize fin, void *hint, napi_ref *r) {
    /* The wrap owns its registration: native data may be shared by other wraps or externals. */
    Finalizer *f = must(calloc(1, sizeof(Finalizer)));
    f->data = native; f->fin = fin; f->hint = hint; f->active = 1;
    napi_status s = ask(OP_WRAP, V(o), V(f), 0, 0, 0, 0, NULL);
    if (s != napi_ok) { free(f); return s; }
    f->next = finalizers; finalizers = f;
    if (!r) return s;
    int64_t ref = 0;
    s = ask(OP_REFERENCE, V(o), 0, 0, 0, 0, 0, &ref);
    *r = (napi_ref)ref;
    return s;
}
NAPI_EXPORT napi_status napi_unwrap(napi_env env, napi_value o, void **r) {
    int64_t out = 0;
    napi_status s = ask(OP_UNWRAP, V(o), 0, 0, 0, 0, 0, &out);
    if (s == napi_ok && !out) return done(napi_invalid_arg);
    if (r) *r = out ? ((Finalizer *)out)->data : NULL;
    return s;
}
NAPI_EXPORT napi_status napi_remove_wrap(napi_env env, napi_value o, void **r) {
    int64_t out = 0;
    napi_status s = ask(OP_UNWRAP, V(o), 1, 0, 0, 0, 0, &out);
    if (s == napi_ok && !out) return done(napi_invalid_arg);
    if (s == napi_ok) ((Finalizer *)out)->active = 0;
    if (r) *r = out ? ((Finalizer *)out)->data : NULL;
    return s;
}
NAPI_EXPORT napi_status napi_create_external(napi_env env, void *data, napi_finalize fin, void *hint, napi_value *r) {
    napi_status s = ask_value(OP_EXTERNAL, V(data), 0, 0, r);
    if (s == napi_ok && fin) add_finalizer(data, fin, hint);
    return s;
}
NAPI_EXPORT napi_status napi_get_value_external(napi_env env, napi_value v, void **r) {
    int64_t out = 0; napi_status s = ask(OP_EXTERNAL_VALUE, V(v), 0, 0, 0, 0, 0, &out); if (r) *r = (void *)out; return s;
}

/* ---- references: the VM keeps each value while its reference lives, whatever its count */
NAPI_EXPORT napi_status napi_create_reference(napi_env env, napi_value v, uint32_t count, napi_ref *r) {
    int64_t out = 0; napi_status s = ask(OP_REFERENCE, V(v), V(count), 0, 0, 0, 0, &out); if (r) *r = (napi_ref)out; return s;
}
NAPI_EXPORT napi_status napi_delete_reference(napi_env env, napi_ref ref) {
    return ask(OP_REFERENCE_ADJUST, V(ref), 0, 1, 0, 0, 0, NULL);
}
static napi_status adjust(napi_ref ref, int64_t delta, uint32_t *r) {
    int64_t out = 0; napi_status s = ask(OP_REFERENCE_ADJUST, V(ref), delta, 0, 0, 0, 0, &out); if (r) *r = (uint32_t)out; return s;
}
NAPI_EXPORT napi_status napi_reference_ref(napi_env env, napi_ref ref, uint32_t *r) { return adjust(ref, 1, r); }
NAPI_EXPORT napi_status napi_reference_unref(napi_env env, napi_ref ref, uint32_t *r) { return adjust(ref, -1, r); }
NAPI_EXPORT napi_status napi_get_reference_value(napi_env env, napi_ref ref, napi_value *r) {
    return ask_value(OP_REFERENCE_VALUE, V(ref), 0, 0, r);
}

/* ---- scopes: a call's handles live until it returns, so a scope holds nothing */
NAPI_EXPORT napi_status napi_open_handle_scope(napi_env env, napi_handle_scope *r) { if (r) *r = (napi_handle_scope)1; return done(napi_ok); }
NAPI_EXPORT napi_status napi_close_handle_scope(napi_env env, napi_handle_scope s) { return done(napi_ok); }
NAPI_EXPORT napi_status napi_open_escapable_handle_scope(napi_env env, napi_escapable_handle_scope *r) {
    if (r) *r = (napi_escapable_handle_scope)1;
    return done(napi_ok);
}
NAPI_EXPORT napi_status napi_close_escapable_handle_scope(napi_env env, napi_escapable_handle_scope s) { return done(napi_ok); }
NAPI_EXPORT napi_status napi_escape_handle(napi_env env, napi_escapable_handle_scope s, napi_value v, napi_value *r) {
    if (r) *r = v;
    return done(napi_ok);
}

/* ---- promises and async work */
NAPI_EXPORT napi_status napi_create_promise(napi_env env, napi_deferred *deferred, napi_value *promise) {
    if (!deferred || !promise) return done(napi_invalid_arg);
    Co *c = co_current;
    if (!c) return done(napi_cannot_run_js);
    int64_t id = 0;
    napi_status s = ask(OP_PROMISE, 0, 0, 0, 0, 0, 0, &id);
    *deferred = (napi_deferred)id;
    *promise = (napi_value)c->request.r[1];
    return s;
}
NAPI_EXPORT napi_status napi_resolve_deferred(napi_env env, napi_deferred d, napi_value v) {
    return ask(OP_SETTLE, V(d), V(v), 0, 0, 0, 0, NULL);
}
NAPI_EXPORT napi_status napi_reject_deferred(napi_env env, napi_deferred d, napi_value v) {
    return ask(OP_SETTLE, V(d), V(v), 1, 0, 0, 0, NULL);
}
NAPI_EXPORT napi_status napi_is_promise(napi_env env, napi_value v, bool *r) { return ask_bool(OP_IS_PROMISE, v, NULL, r); }
NAPI_EXPORT napi_status napi_create_async_work(
    napi_env env, napi_value resource, napi_value name, napi_async_execute_callback execute,
    napi_async_complete_callback complete, void *data, napi_async_work *r
) {
    if (!execute || !r) return done(napi_invalid_arg);
    napi_async_work w = must(malloc(sizeof *w));
    w->execute = execute; w->complete = complete; w->data = data;
    *r = w;
    return done(napi_ok);
}
NAPI_EXPORT napi_status napi_delete_async_work(napi_env env, napi_async_work w) { free(w); return done(napi_ok); }
/* The VM runs execute on a task, then complete on the loop (CALL_COMPLETE with complete and data). */
NAPI_EXPORT napi_status napi_queue_async_work(napi_env env, napi_async_work w) {
    if (!w) return done(napi_invalid_arg);
    return ask(OP_QUEUE_WORK, V(w), V(w->complete), V(w->data), 0, 0, 0, NULL);
}
NAPI_EXPORT napi_status napi_cancel_async_work(napi_env env, napi_async_work w) { return done(napi_generic_failure); }

/* ---- answered here */
NAPI_EXPORT napi_status napi_get_last_error_info(napi_env env, const napi_extended_error_info **r) {
    if (r) *r = &last_error;
    return napi_ok;
}
NAPI_EXPORT napi_status napi_get_version(napi_env env, uint32_t *r) { if (r) *r = 9; return done(napi_ok); }
static const napi_node_version node_version = { 24, 14, 0, "node" };
NAPI_EXPORT napi_status napi_get_node_version(napi_env env, const napi_node_version **r) {
    if (r) *r = &node_version;
    return done(napi_ok);
}
static void *instance_data;
static napi_finalize instance_fin;
static void *instance_hint;
NAPI_EXPORT napi_status napi_set_instance_data(napi_env env, void *data, napi_finalize fin, void *hint) {
    /* Replacing instance data transfers the old value back to the addon without finalizing it. */
    instance_data = data; instance_fin = fin; instance_hint = hint;
    return done(napi_ok);
}
NAPI_EXPORT napi_status napi_get_instance_data(napi_env env, void **r) { if (r) *r = instance_data; return done(napi_ok); }
NAPI_EXPORT napi_status napi_adjust_external_memory(napi_env env, int64_t change, int64_t *r) {
    static int64_t total;
    total += change;
    if (r) *r = total;
    return done(napi_ok);
}
typedef struct CleanupHook { struct CleanupHook *next; void (*fn)(void *); void *arg; } CleanupHook;
static CleanupHook *cleanup_hooks;
NAPI_EXPORT napi_status napi_add_env_cleanup_hook(napi_env env, void (*fn)(void *), void *arg) {
    if (!fn) return done(napi_invalid_arg);
    for (CleanupHook *h = cleanup_hooks; h; h = h->next) {
        if (h->fn == fn && h->arg == arg) return done(napi_invalid_arg);
    }
    CleanupHook *h = must(calloc(1, sizeof(CleanupHook)));
    h->fn = fn; h->arg = arg; h->next = cleanup_hooks; cleanup_hooks = h;
    return done(napi_ok);
}
NAPI_EXPORT napi_status napi_remove_env_cleanup_hook(napi_env env, void (*fn)(void *), void *arg) {
    CleanupHook **at = &cleanup_hooks;
    while (*at) {
        if ((*at)->fn == fn && (*at)->arg == arg) {
            CleanupHook * victim = *at; *at = victim->next; free(victim);
            return done(napi_ok);
        }
        at = &(*at)->next;
    }
    return done(napi_invalid_arg);
}
__attribute__((destructor)) static void giznapi_teardown(void) {
    while (cleanup_hooks) {
        CleanupHook *h = cleanup_hooks; cleanup_hooks = h->next;
        h->fn(h->arg); free(h);
    }
    while (finalizers) {
        Finalizer *f = finalizers; finalizers = f->next;
        if (f->active && f->fin) f->fin(env_of(), f->data, f->hint);
        free(f);
    }
    if (instance_fin) {
        napi_finalize fin = instance_fin; void *data = instance_data; void *hint = instance_hint;
        instance_fin = NULL; instance_data = NULL; instance_hint = NULL;
        fin(env_of(), data, hint);
    }
}
NAPI_EXPORT void napi_fatal_error(const char *where, size_t wn, const char *message, size_t mn) {
    fprintf(stderr, "FATAL ERROR: %.*s %.*s\n", (int)text_length(where ? where : "", wn), where ? where : "",
            (int)text_length(message ? message : "", mn), message ? message : "");
    abort();
}
/* An addon of the older form registers its module from a constructor while it is loaded. */
static napi_value (*registered)(napi_env, napi_value);
NAPI_EXPORT void napi_module_register(napi_module *m) { registered = m->nm_register_func; }
/* The VM's: the init function an addon just loaded registered (and forgets it), or NULL. */
NAPI_EXPORT int64_t giznapi_registered(void) { int64_t r = (int64_t)registered; registered = NULL; return r; }
