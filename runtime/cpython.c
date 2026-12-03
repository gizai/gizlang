// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* CPython itself beside the VM: binary extension modules (a wheel's .so, such as pydantic-core) and CPython's C
 * standard modules (array, _decimal, unicodedata, ...) run in CPython's own object model, built from CPython's source
 * into libgizpython (tools/cli/python.giz pythonRuntime). The VM loads it on the first message (vm/pycapi.giz).
 *
 * The two object worlds meet by one rule. A value (None, bool, int, float, complex, slice, str, bytes, bytearray, and tuple,
 * list, dict, set and frozenset of values) is copied. Every other object stands for itself by a handle: a gizlang
 * object is here an instance of the mirror type of its class (a heap type of metatype GizType whose slots ask gizlang),
 * and a CPython object is there an instance of the mirror class of its type (vm/pycapi.giz capiClass, whose methods ask
 * here). Classes named alike in builtins and types are one class on both sides. Within one exchange a copied container
 * is marked, so the same object crossing twice is one copy there; an instance's __dict__ (a view on the gizlang side)
 * crosses as such a marked dict. A handle C releases goes back in the next reply, after the reply's values: C forgets
 * the marks before it writes a reply, and gizlang takes the values before it applies the releases.
 *
 * C runs on its own stacks (coroutines), so a request it makes (an attribute, a call, an import) switches back to the
 * gizlang side, which serves it and switches back in. Both directions speak one message shape (op, values, ints) with
 * one op set (OP_*), and values cross in one encoding (put / take; vm/pycapi.giz capiPut / capiTake are the other side). */
#define PY_SSIZE_T_CLEAN
#include <Python.h>
#include <stdint.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>

/* The bridge runs inside CPython, which has no fault to take from it: an allocation the host refuses ends the process
 * with this line, not with a bare abort. */
static void exhausted(void) { fputs("gizlang: cpython: the host has no memory left\n", stderr); abort(); }
static void *must(void *p) { if (!p) exhausted(); return p; }

/* ---- the gizlang runtime's stack switch, given by the VM (vm/pycapi.giz gizpython_bind) */
#include "coroutine.h"
static SwitchFn switch_to; static PrepareFn stack_prepare;

/* ---- messages: a growing buffer out, a cursor in */
typedef struct { uint8_t *data; size_t length, capacity; } Out;
typedef struct { const uint8_t *data; size_t length, at; } In;
static void out_bytes(Out *o, const void *p, size_t n) {
    if (o->length + n > o->capacity) {
        size_t c = o->capacity ? o->capacity * 2 : 256; while (c < o->length + n) c *= 2;
        o->data = must(realloc(o->data, c)); o->capacity = c;
    }
    memcpy(o->data + o->length, p, n); o->length += n;
}
static void out_u8(Out *o, uint8_t v) { out_bytes(o, &v, 1); }
static void out_u32(Out *o, uint32_t v) { out_bytes(o, &v, 4); }
static void out_i64(Out *o, int64_t v) { out_bytes(o, &v, 8); }
static void out_text(Out *o, const char *s, size_t n) { out_u32(o, (uint32_t)n); out_bytes(o, s, n); }
static uint8_t in_u8(In *i) { return i->at < i->length ? i->data[i->at++] : 0; }
static uint32_t in_u32(In *i) { uint32_t v = 0; if (i->at + 4 <= i->length) memcpy(&v, i->data + i->at, 4); i->at += 4; return v; }
static int64_t in_i64(In *i) { int64_t v = 0; if (i->at + 8 <= i->length) memcpy(&v, i->data + i->at, 8); i->at += 8; return v; }
static double in_f64(In *i) { double v = 0; if (i->at + 8 <= i->length) memcpy(&v, i->data + i->at, 8); i->at += 8; return v; }
static const char *in_text(In *i, size_t *n) {
    *n = in_u32(i);
    if (i->at > i->length || *n > i->length - i->at) { *n = 0; i->at = i->length; return ""; }
    const char *p = (const char *)i->data + i->at; i->at += *n; return p;
}

/* ---- the ops of both directions (vm/pycapi.giz capiServe serves them there, serve() here) */
enum { OP_GETATTR = 1, OP_SETATTR, OP_CALL, OP_REPR, OP_STR, OP_HASH, OP_TRUE, OP_LEN, OP_ITER, OP_NEXT, OP_GETITEM,
       OP_SETITEM, OP_DELITEM, OP_CONTAINS, OP_COMPARE, OP_ISINSTANCE, OP_ISSUBCLASS, OP_INDEX, OP_INT, OP_FLOAT,
       OP_BINARY, OP_IMPORT, OP_GET, OP_NEW, OP_CALLMETHOD, OP_INIT, OP_CALLTYPEMETHOD };
/* The binary operators of OP_BINARY, in vm/pycapi.giz's OP_ADD.. order, then divmod. */
static PyObject *(*const binaries[])(PyObject *, PyObject *) = { PyNumber_Add, PyNumber_Subtract, PyNumber_Multiply,
    PyNumber_TrueDivide, PyNumber_FloorDivide, PyNumber_Remainder, NULL, PyNumber_MatrixMultiply, PyNumber_Lshift,
    PyNumber_Rshift, PyNumber_And, PyNumber_Or, PyNumber_Xor, PyNumber_Divmod };
/* What a class supports beyond attributes, repr, str, hash and comparison: vm/pycapi.giz capiFlags sends them for a gizlang
 * class, flags_of() for a CPython type. */
enum { F_CALL = 1, F_ITER = 2, F_NEXT = 4, F_LEN = 8, F_GETITEM = 16, F_SETITEM = 32, F_CONTAINS = 64, F_GET = 128,
       F_BOOL = 256, F_NUMBER = 512, F_INDEX = 1024, F_INT = 2048, F_FLOAT = 4096, F_UNHASHABLE = 8192, F_FSPATH = 16384 };

/* ---- coroutines: each entry runs on its own stack, so a request can switch back to the gizlang side */
typedef struct Co {
    void *sp, *caller_sp, *stack;
    uint32_t id;
    In in;            /* the message that started it, then each answer */
    Out out;          /* its request, or its result */
    int done;
    struct Co *next_free;
} Co;
static Co **coroutines; static uint32_t co_count;
static Co *co_free, *co_current;
static int64_t *releases; static size_t release_count, release_capacity;  /* handles C no longer holds */
static Out reply;
static void co_main(void);
static Co *co_new(void) {
    Co *c = co_free;
    if (c) co_free = c->next_free;
    else {
        c = must(calloc(1, sizeof(Co)));
        c->stack = coroutine_stack_alloc(exhausted);
        coroutines = must(realloc(coroutines, (co_count + 1) * sizeof(Co *))); c->id = co_count; coroutines[co_count++] = c;
    }
    c->done = 0; c->out.length = 0;
    stack_prepare(&c->sp, c->stack, STACK_BYTES, co_main);
    return c;
}
static void co_yield(void) { Co *c = co_current; switch_to(&c->sp, c->caller_sp); }

/* ---- handles: what stands for a gizlang object here, and the CPython objects with a mirror there */
typedef struct { int64_t key; int64_t value; } Slot;
typedef struct { Slot *slots; size_t used, live, mask; } Table;
static void table_put(Table *t, int64_t key, int64_t value);
static int64_t table_get(Table *t, int64_t key) {
    if (!t->slots) return 0;
    for (size_t i = (size_t)((uint64_t)key * 0x9E3779B97F4A7C15ULL) & t->mask;; i = (i + 1) & t->mask) {
        if (t->slots[i].key == key) return t->slots[i].value;
        if (!t->slots[i].key) return 0;
    }
}
static void table_grow(Table *t) {
    size_t current = t->slots ? (t->mask + 1) : 0;
    size_t size = !current ? 64 : (t->live + 1) * 2 > current ? current * 2 : current;
    Table n = { must(calloc(size, sizeof(Slot))), 0, 0, size - 1 };
    if (t->slots) { for (size_t i = 0; i <= t->mask; i++) if (t->slots[i].key && t->slots[i].value) table_put(&n, t->slots[i].key, t->slots[i].value); free(t->slots); }
    *t = n;
}
/* A 0 value deletes (the slot stays as a tombstone, keeping probe chains; table_grow purges tombstones). */
static void table_put(Table *t, int64_t key, int64_t value) {
    if (!t->slots || (t->used + 1) * 4 > (t->mask + 1) * 3) table_grow(t);
    for (size_t i = (size_t)((uint64_t)key * 0x9E3779B97F4A7C15ULL) & t->mask;; i = (i + 1) & t->mask) {
        if (t->slots[i].key == key) {
            if (!t->slots[i].value && value) t->live++;
            else if (t->slots[i].value && !value) t->live--;
            t->slots[i].value = value;
            return;
        }
        if (!t->slots[i].key) { if (!value) return; t->slots[i].key = key; t->slots[i].value = value; t->used++; t->live++; return; }
    }
}
static Table proxies;    /* handle -> the object standing for it here (borrowed; a type is held) */
static Table handles;    /* address of an object standing for a gizlang object -> its handle */
static Table mirrored;   /* address of a CPython object with a mirror there (held) -> 1 */
#define ADDR(o) ((int64_t)(intptr_t)(o))
static int64_t handle_of(PyObject *o) { return table_get(&handles, ADDR(o)); }
static void bind_handle(int64_t h, PyObject *o) { table_put(&proxies, h, ADDR(o)); table_put(&handles, ADDR(o), h); }
static void release_handle(int64_t h) {
    if (release_count == release_capacity) { release_capacity = release_capacity ? release_capacity * 2 : 64; releases = must(realloc(releases, release_capacity * 8)); }
    releases[release_count++] = h;
}
static PyObject *ABSENT;   /* 'X': no value (iteration ended, a deletion) */
/* A list, dict or set gizlang sent ('m', its index) is a copy; while the exchange that sent it lasts (entries live), C
 * giving it back gives gizlang's own object back ('r'): pydantic-core's schema gather returns dicts of the schema it
 * was given, which pydantic then edits in place. Each copy is held so its address stays its own. */
static Table taken; static PyObject **held; static size_t held_count, held_capacity; static uint32_t live;
static void take_mark(PyObject *v, uint32_t index) {
    if (held_count == held_capacity) { held_capacity = held_capacity ? held_capacity * 2 : 64; held = must(realloc(held, held_capacity * sizeof *held)); }
    held[held_count++] = Py_NewRef(v); table_put(&taken, ADDR(v), (int64_t)index + 1);
}
static void forget_marks(void) {
    free(taken.slots); taken = (Table){ 0 };
    size_t n = held_count; held_count = 0;
    for (size_t k = 0; k < n; k++) Py_DECREF(held[k]);
}

/* ---- requests: C asks the gizlang side, on that side's stack */
static void put(Out *o, PyObject *v);
static PyObject *take(In *i);
static PyObject *request(int op, int n, PyObject **args, const int64_t *ints, int nints) {
    Co *c = co_current; Out *o = &c->out; o->length = 0;
    out_u8(o, 'R'); out_u8(o, (uint8_t)op); out_u8(o, (uint8_t)n);
    for (int k = 0; k < n; k++) put(o, args[k]);
    out_u8(o, (uint8_t)nints); for (int k = 0; k < nints; k++) out_i64(o, ints[k]);
    co_yield();
    In *in = &c->in; uint8_t ok = in_u8(in); PyObject *v = take(in);
    if (PyErr_Occurred()) { Py_XDECREF(v); return NULL; }
    if (ok) return v;
    if (PyExceptionInstance_Check(v)) PyErr_SetRaisedException(v);
    else { Py_DECREF(v); PyErr_SetString(PyExc_SystemError, "a gizlang exception crossed as no exception"); }
    return NULL;
}
static PyObject *ask1(int op, PyObject *a) { return request(op, 1, &a, NULL, 0); }
static PyObject *ask2(int op, PyObject *a, PyObject *b) { PyObject *v[2] = { a, b }; return request(op, 2, v, NULL, 0); }
static PyObject *ask3(int op, PyObject *a, PyObject *b, PyObject *c) { PyObject *v[3] = { a, b, c }; return request(op, 3, v, NULL, 0); }
static Py_ssize_t ask_size(int op, PyObject *a) { PyObject *r = ask1(op, a); if (!r) return -1; Py_ssize_t n = PyLong_AsSsize_t(r); Py_DECREF(r); return n; }
static int ask_truth(int op, PyObject *a, PyObject *b) { PyObject *r = b ? ask2(op, a, b) : ask1(op, a); if (!r) return -1; int t = r == Py_True; Py_DECREF(r); return t; }
static PyObject *absent_or(PyObject *v) { if (v == ABSENT) { Py_DECREF(v); return NULL; } return v; }

/* ---- the slots of a mirror type: each asks gizlang */
static PyObject *m_getattro(PyObject *s, PyObject *n) { return ask2(OP_GETATTR, s, n); }
static int m_setattro(PyObject *s, PyObject *n, PyObject *v) { PyObject *r = ask3(OP_SETATTR, s, n, v ? v : ABSENT); if (!r) return -1; Py_DECREF(r); return 0; }
static PyObject *m_call(PyObject *s, PyObject *a, PyObject *k) { return ask3(OP_CALL, s, a, k ? k : Py_None); }
static PyObject *m_repr(PyObject *s) { return ask1(OP_REPR, s); }
/* os.fspath looks __fspath__ up on the type, which getattro does not reach: a method that asks gizlang's. */
static PyObject *m_fspath(PyObject *s, PyObject *unused) {
    PyObject *n = PyUnicode_InternFromString("__fspath__"); if (!n) return NULL;
    PyObject *f = m_getattro(s, n); Py_DECREF(n); if (!f) return NULL;
    PyObject *r = PyObject_CallNoArgs(f); Py_DECREF(f); return r;
}
static PyMethodDef fspath_methods[] = { { "__fspath__", m_fspath, METH_NOARGS, NULL }, { NULL, NULL, 0, NULL } };
static PyObject *m_str(PyObject *s) { return ask1(OP_STR, s); }
static Py_hash_t m_hash(PyObject *s) { Py_ssize_t h = ask_size(OP_HASH, s); if (h == -1 && !PyErr_Occurred()) h = -2; return h; }
static PyObject *m_compare(PyObject *a, PyObject *b, int op) { int64_t i = op; PyObject *v[2] = { a, b }; return request(OP_COMPARE, 2, v, &i, 1); }
static PyObject *m_iter(PyObject *s) { return ask1(OP_ITER, s); }
static PyObject *m_next(PyObject *s) { PyObject *r = ask1(OP_NEXT, s); return r ? absent_or(r) : NULL; }
static Py_ssize_t m_len(PyObject *s) { return ask_size(OP_LEN, s); }
static PyObject *m_getitem(PyObject *s, PyObject *k) { return ask2(OP_GETITEM, s, k); }
static int m_setitem(PyObject *s, PyObject *k, PyObject *v) { PyObject *r = v ? ask3(OP_SETITEM, s, k, v) : ask2(OP_DELITEM, s, k); if (!r) return -1; Py_DECREF(r); return 0; }
static int m_contains(PyObject *s, PyObject *k) { return ask_truth(OP_CONTAINS, s, k); }
static PyObject *m_get(PyObject *s, PyObject *o, PyObject *t) { return ask3(OP_GET, s, o ? o : Py_None, t ? t : Py_None); }
static int m_bool(PyObject *s) { return ask_truth(OP_TRUE, s, NULL); }
static PyObject *m_index(PyObject *s) { return ask1(OP_INDEX, s); }
static PyObject *m_int(PyObject *s) { return ask1(OP_INT, s); }
static PyObject *m_float(PyObject *s) { return ask1(OP_FLOAT, s); }
static PyObject *m_new(PyTypeObject *t, PyObject *a, PyObject *k) { return ask3(OP_NEW, (PyObject *)t, a, k ? k : Py_None); }
static PyObject *m_binary(int op, PyObject *a, PyObject *b) { int64_t i = op; PyObject *v[2] = { a, b }; return request(OP_BINARY, 2, v, &i, 1); }
#define BINARY(name, op) static PyObject *name(PyObject *a, PyObject *b) { return m_binary(op, a, b); }
BINARY(m_add, 0) BINARY(m_sub, 1) BINARY(m_mul, 2) BINARY(m_truediv, 3) BINARY(m_floordiv, 4) BINARY(m_mod, 5)
BINARY(m_matmul, 7) BINARY(m_lshift, 8) BINARY(m_rshift, 9) BINARY(m_and, 10) BINARY(m_or, 11) BINARY(m_xor, 12) BINARY(m_divmod, 13)
static PyObject *m_pow(PyObject *a, PyObject *b, PyObject *c) {
    if (c && c != Py_None) { int64_t i = 6; PyObject *v[3] = { a, b, c }; return request(OP_BINARY, 3, v, &i, 1); }
    return m_binary(6, a, b);
}

/* ---- GizType: the metatype of mirror types; a mirror type's attributes, calls and checks are its gizlang class's */
typedef struct { PyTypeObject *solid; int forwarding; } Extra;   /* the builtin type laying out its instances */
static PyTypeObject *GizType;
static Extra *extra_of(PyObject *t) { return (Extra *)PyObject_GetTypeData(t, GizType); }
static int is_mirror(PyObject *t) { return PyObject_TypeCheck(t, GizType); }
static PyObject *g_getattro(PyObject *t, PyObject *n) { return handle_of(t) ? ask2(OP_GETATTR, t, n) : PyType_Type.tp_getattro(t, n); }
static int g_setattro(PyObject *t, PyObject *n, PyObject *v) { return handle_of(t) ? m_setattro(t, n, v) : PyType_Type.tp_setattro(t, n, v); }
static PyObject *g_call(PyObject *t, PyObject *a, PyObject *k) { return handle_of(t) ? m_call(t, a, k) : PyType_Type.tp_call(t, a, k); }
static PyObject *g_repr(PyObject *t) { return handle_of(t) ? ask1(OP_REPR, t) : PyType_Type.tp_repr(t); }
static PyObject *g_instancecheck(PyObject *t, PyObject *o) { return ask2(OP_ISINSTANCE, o, t); }
static PyObject *g_subclasscheck(PyObject *t, PyObject *o) { return ask2(OP_ISSUBCLASS, o, t); }
static PyMethodDef g_methods[] = {
    { "__instancecheck__", g_instancecheck, METH_O, NULL }, { "__subclasscheck__", g_subclasscheck, METH_O, NULL }, { NULL } };
static int gizlang_types(void) {
    PyType_Slot slots[] = { { Py_tp_getattro, g_getattro }, { Py_tp_setattro, g_setattro }, { Py_tp_call, g_call },
        { Py_tp_repr, g_repr }, { Py_tp_methods, g_methods }, { 0, NULL } };
    PyType_Spec spec = { "gizlang.type", -(int)sizeof(Extra), 0, Py_TPFLAGS_DEFAULT | Py_TPFLAGS_BASETYPE, slots };
    GizType = (PyTypeObject *)PyType_FromSpecWithBases(&spec, (PyObject *)&PyType_Type);
    return GizType ? 0 : -1;
}

/* A forwarding mirror type's `__dict__` and its class's `__slots__` names are GizSlot descriptors asking gizlang: C that
 * sets an attribute past tp_setattro (PyObject_GenericSetAttr, as pydantic-core sets a model's __dict__ and
 * __pydantic_fields_set__) finds them in the type and reaches the gizlang object. */
typedef struct { PyObject_HEAD PyObject *name; } GizSlot;
static PyTypeObject *GizSlotType;
static PyObject *s_get(PyObject *d, PyObject *o, PyObject *t) { (void)t; return o ? ask2(OP_GETATTR, o, ((GizSlot *)d)->name) : Py_NewRef(d); }
static int s_set(PyObject *d, PyObject *o, PyObject *v) {   /* object.__setattr__, as the generic path means */
    int64_t plain = 1; PyObject *a[3] = { o, ((GizSlot *)d)->name, v ? v : ABSENT };
    PyObject *r = request(OP_SETATTR, 3, a, &plain, 1); if (!r) return -1; Py_DECREF(r); return 0;
}
static void s_dealloc(PyObject *d) { PyTypeObject *t = Py_TYPE(d); Py_XDECREF(((GizSlot *)d)->name); t->tp_free(d); Py_DECREF(t); }
static int slot_types(void) {
    PyType_Slot slots[] = { { Py_tp_descr_get, s_get }, { Py_tp_descr_set, s_set }, { Py_tp_dealloc, s_dealloc }, { 0, NULL } };
    PyType_Spec spec = { "gizlang.slot", sizeof(GizSlot), 0, Py_TPFLAGS_DEFAULT, slots };
    GizSlotType = (PyTypeObject *)PyType_FromSpec(&spec);
    return GizSlotType ? 0 : -1;
}
static int add_slot(PyObject *t, const char *name, size_t n) {
    GizSlot *d = PyObject_New(GizSlot, GizSlotType); if (!d) return -1;
    d->name = PyUnicode_DecodeUTF8(name, (Py_ssize_t)n, NULL);
    if (!d->name) { Py_DECREF(d); return -1; }
    PyObject *dict = PyType_GetDict((PyTypeObject *)t);
    int r = dict ? PyDict_SetItem(dict, d->name, (PyObject *)d) : -1;
    Py_XDECREF(dict); Py_DECREF(d); PyType_Modified((PyTypeObject *)t);
    return r;
}
/* NAME of a gizlang class over a CPython base: a GizSlot set as an attribute of its type T, so a special method also
 * becomes T's slot (a __repr__ the class defines is T's tp_repr). */
static int add_method(PyObject *t, const char *name, size_t n) {
    GizSlot *d = PyObject_New(GizSlot, GizSlotType); if (!d) return -1;
    d->name = PyUnicode_DecodeUTF8(name, (Py_ssize_t)n, NULL);
    int r = d->name ? PyObject_SetAttr(t, d->name, (PyObject *)d) : -1;
    Py_DECREF(d);
    return r;
}
/* An instance of a mirror type gives its handle back, then is freed as its base frees it. */
static void m_dealloc(PyObject *o) {
    PyTypeObject *t = Py_TYPE(o);
    int64_t h = handle_of(o);
    if (h) { table_put(&proxies, h, 0); table_put(&handles, ADDR(o), 0); release_handle(h); }
    PyTypeObject *solid = extra_of((PyObject *)t)->solid;
    solid->tp_dealloc(o);
    /* A heap base's dealloc lets go of the instance's type itself (CPython's subtype_dealloc does the same). */
    if (!(solid->tp_flags & Py_TPFLAGS_HEAPTYPE)) Py_DECREF(t);
}
/* The mirror type NAME of a gizlang class with BASES. It forwards to gizlang when its instances are laid out by a
 * builtin type (object, int, Exception, ...); a subclass of a CPython type (an extension's) keeps that type's slots. */
static PyObject *mirror_type(const char *name, uint32_t flags, PyObject *bases) {
    Py_ssize_t n = PyTuple_GET_SIZE(bases);
    PyObject *fixed = PyTuple_New(n);
    if (!fixed) return NULL;
    for (Py_ssize_t i = 0; i < n; i++) {   /* a metaclass: its mirror is a GizType */
        PyObject *b = PyTuple_GET_ITEM(bases, i); if (b == (PyObject *)&PyType_Type) b = (PyObject *)GizType;
        PyTuple_SET_ITEM(fixed, i, Py_NewRef(b));
    }
    PyTypeObject *solid = &PyBaseObject_Type; int forwarding = 1;
    for (Py_ssize_t i = 0; i < n; i++) {
        PyObject *b = PyTuple_GET_ITEM(fixed, i);
        if (!PyType_Check(b)) { Py_DECREF(fixed); PyErr_SetString(PyExc_TypeError, "a base of a class is not a class"); return NULL; }
        PyTypeObject *s; int f;
        if (is_mirror(b) && b != (PyObject *)GizType) { s = extra_of(b)->solid; f = extra_of(b)->forwarding; }
        else { s = (PyTypeObject *)b; f = handle_of(b) != 0; }
        if (s != &PyBaseObject_Type || !f) { solid = s; forwarding = f; }
        if (!f) break;
    }
    PyType_Slot slots[48]; int k = 0;
#define SLOT(id, fn) (slots[k].slot = (id), slots[k].pfunc = (void *)(fn), k++)
    if (forwarding) {
        SLOT(Py_tp_getattro, m_getattro); SLOT(Py_tp_setattro, m_setattro); SLOT(Py_tp_repr, m_repr); SLOT(Py_tp_str, m_str);
        SLOT(Py_tp_hash, flags & F_UNHASHABLE ? (void *)PyObject_HashNotImplemented : (void *)m_hash);
        SLOT(Py_tp_richcompare, m_compare); SLOT(Py_tp_new, m_new); SLOT(Py_tp_dealloc, m_dealloc);
        if (flags & F_CALL) SLOT(Py_tp_call, m_call);
        if (flags & F_FSPATH) SLOT(Py_tp_methods, fspath_methods);
        if (flags & F_ITER) SLOT(Py_tp_iter, m_iter);
        if (flags & F_NEXT) SLOT(Py_tp_iternext, m_next);
        if (flags & F_LEN) { SLOT(Py_mp_length, m_len); SLOT(Py_sq_length, m_len); }
        if (flags & F_GETITEM) SLOT(Py_mp_subscript, m_getitem);
        if (flags & F_SETITEM) SLOT(Py_mp_ass_subscript, m_setitem);
        if (flags & F_CONTAINS) SLOT(Py_sq_contains, m_contains);
        if (flags & F_GET) SLOT(Py_tp_descr_get, m_get);
        if (flags & F_BOOL) SLOT(Py_nb_bool, m_bool);
        if (flags & F_INDEX) SLOT(Py_nb_index, m_index);
        if (flags & F_INT) SLOT(Py_nb_int, m_int);
        if (flags & F_FLOAT) SLOT(Py_nb_float, m_float);
        if (flags & F_NUMBER) {
            SLOT(Py_nb_add, m_add); SLOT(Py_nb_subtract, m_sub); SLOT(Py_nb_multiply, m_mul); SLOT(Py_nb_true_divide, m_truediv);
            SLOT(Py_nb_floor_divide, m_floordiv); SLOT(Py_nb_remainder, m_mod); SLOT(Py_nb_power, m_pow);
            SLOT(Py_nb_matrix_multiply, m_matmul); SLOT(Py_nb_lshift, m_lshift); SLOT(Py_nb_rshift, m_rshift);
            SLOT(Py_nb_and, m_and); SLOT(Py_nb_or, m_or); SLOT(Py_nb_xor, m_xor); SLOT(Py_nb_divmod, m_divmod);
        }
    }
    /* Over a CPython base, an instance freed gives its handle back too: a stale one would name the next object made
     * at that address. */
    else SLOT(Py_tp_dealloc, m_dealloc);
#undef SLOT
    slots[k].slot = 0; slots[k].pfunc = NULL;
    char *dup = must(strdup(name));
    PyType_Spec spec = { dup, 0, 0, Py_TPFLAGS_DEFAULT | Py_TPFLAGS_BASETYPE, slots };
    PyObject *t = PyType_FromMetaclass(GizType, NULL, &spec, fixed);
    Py_DECREF(fixed);
    if (!t) { free(dup); return NULL; }
    Extra *x = extra_of(t); x->solid = solid; x->forwarding = forwarding;
    return t;
}
/* The type of a gizlang object whose class has no forwarding mirror (object itself, a function, a module): one per
 * FLAGS. */
static PyObject *proxy_types[1 << 15];
static PyObject *proxy_type(uint32_t flags) {
    flags &= (1 << 15) - 1;
    if (!proxy_types[flags]) {
        PyObject *bases = PyTuple_Pack(1, (PyObject *)&PyBaseObject_Type);
        proxy_types[flags] = mirror_type("gizlang.object", flags, bases); Py_DECREF(bases);
    }
    return proxy_types[flags];
}
/* The object standing for gizlang object H, of class T: an instance of its mirror type, holding PAYLOAD (its builtin
 * base's value, or an exception's args) when SOLID. Made by the builtin base, never by T's own __new__ (that asks
 * gizlang). */
static PyObject *stand_in(int64_t h, uint32_t flags, PyObject *t, int solid, PyObject *payload) {
    PyObject *o = NULL;
    if (solid == 2 && PyType_Check(t) && PyType_IsSubtype((PyTypeObject *)t, (PyTypeObject *)PyExc_BaseException)) {
        PyTypeObject *b = is_mirror(t) ? extra_of(t)->solid : (PyTypeObject *)t;
        o = b->tp_new((PyTypeObject *)t, payload, NULL);
        if (o && b->tp_init(o, payload, NULL) < 0) Py_CLEAR(o);
        /* An exception of a builtin type has no dealloc that would give its handle back: it stands alone. */
        if (o && !is_mirror(t)) { release_handle(h); return o; }
    } else if (solid == 1 && is_mirror(t) && extra_of(t)->forwarding) {
        PyTypeObject *b = Py_TYPE(payload); PyObject *args = PyTuple_Pack(1, payload);
        o = b->tp_new((PyTypeObject *)t, args, NULL);
        if (o && (b == &PyList_Type || b == &PyDict_Type || b == &PySet_Type || b == &PyByteArray_Type) && b->tp_init(o, args, NULL) < 0) Py_CLEAR(o);
        Py_DECREF(args);
    } else {
        /* A callable object of a class whose instances are not (a gizlang function's class has no __call__): a proxy. */
        int fits = is_mirror(t) && extra_of(t)->forwarding && (((PyTypeObject *)t)->tp_call || !(flags & F_CALL));
        PyTypeObject *m = fits ? (PyTypeObject *)t : (PyTypeObject *)proxy_type(flags);
        if (m) o = m->tp_alloc(m, 0);
    }
    if (o) bind_handle(h, o);
    return o;
}

/* ---- the encoding of a value (vm/pycapi.giz capiPut / capiTake are the other side) */
static uint32_t flags_of(PyTypeObject *t) {
    PyNumberMethods *nb = t->tp_as_number; PyMappingMethods *mp = t->tp_as_mapping; PySequenceMethods *sq = t->tp_as_sequence;
    uint32_t f = 0;
    if (t->tp_call) f |= F_CALL;
    if (t->tp_iter) f |= F_ITER;
    if (t->tp_iternext) f |= F_NEXT;
    if ((mp && mp->mp_length) || (sq && sq->sq_length)) f |= F_LEN;
    if ((mp && mp->mp_subscript) || (sq && sq->sq_item)) f |= F_GETITEM;
    if ((mp && mp->mp_ass_subscript) || (sq && sq->sq_ass_item)) f |= F_SETITEM;
    if (sq && sq->sq_contains) f |= F_CONTAINS;
    if (t->tp_descr_get) f |= F_GET;
    if (nb && nb->nb_bool) f |= F_BOOL;
    if (nb && nb->nb_add) f |= F_NUMBER;
    if (nb && nb->nb_index) f |= F_INDEX;
    if (nb && nb->nb_int) f |= F_INT;
    if (nb && nb->nb_float) f |= F_FLOAT;
    if (t->tp_hash == PyObject_HashNotImplemented) f |= F_UNHASHABLE;
    return f;
}
static void put_text(Out *o, char tag, PyObject *s) {
    Py_ssize_t n; const char *p = PyUnicode_AsUTF8AndSize(s, &n);
    if (p) { out_u8(o, (uint8_t)tag); out_text(o, p, (size_t)n); return; }
    PyErr_Clear();   /* lone surrogates: kept as surrogateescape keeps them */
    PyObject *b = PyUnicode_AsEncodedString(s, "utf-8", "surrogatepass");
    out_u8(o, (uint8_t)tag); out_text(o, b ? PyBytes_AS_STRING(b) : "", b ? (size_t)PyBytes_GET_SIZE(b) : 0);
    if (b) Py_DECREF(b); else PyErr_Clear();
}
static void put_items(Out *o, char tag, PyObject *seq) {
    Py_ssize_t n = PySequence_Fast_GET_SIZE(seq); PyObject **items = PySequence_Fast_ITEMS(seq);
    out_u8(o, (uint8_t)tag); out_u32(o, (uint32_t)n); for (Py_ssize_t i = 0; i < n; i++) put(o, items[i]);
}
/* A CPython type gizlang has no class for: its name, flags, bases, then the methods its mirror class calls by name
 * (KIND 1 for a classmethod or staticmethod), from the types up to the first builtin one. */
/* A CPython type for gizlang: its mirror class. A type gizlang has a class of its own for (builtins, types) is that class
 * there, which cannot hold a CPython object; such an object's type crosses as MAPPED, a mirror class under that class,
 * at the type's address + 1 (take 'p' clears the bit). */
static void put_type(Out *o, PyTypeObject *t, int mapped) {
    /* module.qualname (a heap type's tp_name has no module: _ast's classes are "Tuple", of module "ast") */
    PyObject *full = PyType_GetFullyQualifiedName(t); Py_ssize_t ln = 0; const char *name = full ? PyUnicode_AsUTF8AndSize(full, &ln) : NULL;
    if (!name) { PyErr_Clear(); name = t->tp_name; ln = (Py_ssize_t)strlen(name); }
    out_u8(o, 'q'); out_i64(o, ADDR(t) + (mapped ? 1 : 0)); out_text(o, name, (size_t)ln); Py_XDECREF(full);
    out_u32(o, flags_of(t));
    if (mapped) { out_u32(o, 1); put(o, (PyObject *)t); }
    else {
        PyObject *bases = t->tp_bases; Py_ssize_t n = bases ? PyTuple_GET_SIZE(bases) : 0;
        out_u32(o, (uint32_t)n); for (Py_ssize_t i = 0; i < n; i++) put(o, PyTuple_GET_ITEM(bases, i));
    }
    Out names = { 0 }; uint32_t count = 0;
    PyObject *mro = t->tp_mro; Py_ssize_t m = mro ? PyTuple_GET_SIZE(mro) : 0;
    for (Py_ssize_t i = 0; i < m; i++) {
        PyTypeObject *c = (PyTypeObject *)PyTuple_GET_ITEM(mro, i);
        if (handle_of((PyObject *)c) && !(mapped && c == t)) break;
        PyObject *d = c->tp_dict; if (!d) continue;
        Py_ssize_t pos = 0; PyObject *key, *value;
        while (PyDict_Next(d, &pos, &key, &value)) {
            int kind;
            if (Py_IS_TYPE(value, &PyMethodDescr_Type) || PyFunction_Check(value)) kind = 0;
            else if (Py_IS_TYPE(value, &PyClassMethodDescr_Type) || PyObject_TypeCheck(value, &PyClassMethod_Type) || PyObject_TypeCheck(value, &PyStaticMethod_Type)) kind = 1;
            else if (!PyUnicode_Check(key) || PyUnicode_READ_CHAR(key, 0) == '_' && PyUnicode_GET_LENGTH(key) > 1 && PyUnicode_READ_CHAR(key, 1) == '_') continue;
            else kind = 2;   /* a constant, a nested class, a descriptor: read when used */
            Py_ssize_t ln; const char *s = PyUnicode_AsUTF8AndSize(key, &ln); if (!s) { PyErr_Clear(); continue; }
            out_text(&names, s, (size_t)ln); out_u8(&names, (uint8_t)kind); count++;
        }
    }
    out_u32(o, count); out_bytes(o, names.data, names.length); free(names.data);
}
static void put(Out *o, PyObject *v) {
    if (!v || v == ABSENT) { out_u8(o, 'X'); return; }
    if (v == Py_None) { out_u8(o, 'N'); return; }
    if (v == Py_True) { out_u8(o, 'T'); return; }
    if (v == Py_False) { out_u8(o, 'F'); return; }
    if (v == Py_Ellipsis) { out_u8(o, 'E'); return; }
    if (v == Py_NotImplemented) { out_u8(o, 'I'); return; }
    PyTypeObject *t = Py_TYPE(v);
    if (t == &PyLong_Type) {
        int overflow; long long x = PyLong_AsLongLongAndOverflow(v, &overflow);
        if (!overflow) { out_u8(o, 'i'); out_i64(o, x); return; }
        PyObject *s = PyObject_Str(v); put_text(o, 'L', s); Py_DECREF(s); return;
    }
    if (t == &PyFloat_Type) { double d = PyFloat_AS_DOUBLE(v); out_u8(o, 'f'); out_bytes(o, &d, 8); return; }
    if (t == &PySlice_Type) { PySliceObject *s = (PySliceObject *)v; out_u8(o, 'v'); put(o, s->start); put(o, s->stop); put(o, s->step); return; }
    if (t == &PyComplex_Type) { Py_complex c = PyComplex_AsCComplex(v); out_u8(o, 'x'); out_bytes(o, &c.real, 8); out_bytes(o, &c.imag, 8); return; }
    if (t == &PyUnicode_Type) { put_text(o, 's', v); return; }
    if (t == &PyBytes_Type) { out_u8(o, 'b'); out_text(o, PyBytes_AS_STRING(v), (size_t)PyBytes_GET_SIZE(v)); return; }
    if (t == &PyByteArray_Type) { out_u8(o, 'y'); out_text(o, PyByteArray_AS_STRING(v), (size_t)PyByteArray_GET_SIZE(v)); return; }
    if (taken.used && (t == &PyList_Type || t == &PyDict_Type || t == &PySet_Type)) {
        int64_t k = table_get(&taken, ADDR(v)); if (k) { out_u8(o, 'r'); out_u32(o, (uint32_t)(k - 1)); return; }
    }
    if (t == &PyTuple_Type) { put_items(o, 't', v); return; }
    if (t == &PyList_Type) { put_items(o, 'l', v); return; }
    if (t == &PyDict_Type) {
        out_u8(o, 'd'); out_u32(o, (uint32_t)PyDict_GET_SIZE(v));
        Py_ssize_t pos = 0; PyObject *a, *b; while (PyDict_Next(v, &pos, &a, &b)) { put(o, a); put(o, b); }
        return;
    }
    if (t == &PySet_Type || t == &PyFrozenSet_Type) {
        out_u8(o, t == &PySet_Type ? 'S' : 'Z'); out_u32(o, (uint32_t)PySet_GET_SIZE(v));
        PyObject *it = PyObject_GetIter(v), *a; while (it && (a = PyIter_Next(it))) { put(o, a); Py_DECREF(a); } Py_XDECREF(it);
        return;
    }
    int64_t h = handle_of(v);
    if (h) { out_u8(o, 'k'); out_i64(o, h); return; }
    if (table_get(&mirrored, ADDR(v))) { out_u8(o, 'p'); out_i64(o, ADDR(v)); return; }
    table_put(&mirrored, ADDR(v), 1); Py_INCREF(v);   /* its mirror holds it */
    if (PyType_Check(v)) { put_type(o, (PyTypeObject *)v, 0); return; }
    if (PyExceptionInstance_Check(v)) {
        out_u8(o, 'O'); out_i64(o, ADDR(v)); put(o, (PyObject *)t);
        PyObject *args = PyException_GetArgs(v);
        if (args && PyTuple_GET_SIZE(args) == 2 && PyObject_TypeCheck(v, (PyTypeObject *)PyExc_OSError)) {
            /* An OSError's filenames are not in its args: sent as the arguments that set them (errno, strerror,
             * filename, winerror, filename2), which setOsErrorFields reads. */
            PyOSErrorObject *e = (PyOSErrorObject *)v;
            PyObject *full = !e->filename ? NULL : !e->filename2
                ? PyTuple_Pack(3, PyTuple_GET_ITEM(args, 0), PyTuple_GET_ITEM(args, 1), e->filename)
                : PyTuple_Pack(5, PyTuple_GET_ITEM(args, 0), PyTuple_GET_ITEM(args, 1), e->filename, Py_None, e->filename2);
            if (full) { Py_DECREF(args); args = full; }
        }
        put(o, args ? args : Py_None); Py_XDECREF(args);
        return;
    }
    out_u8(o, 'o'); out_i64(o, ADDR(v));
    if (t == &PyBaseObject_Type || !handle_of((PyObject *)t)) { put(o, (PyObject *)t); return; }
    if (table_get(&mirrored, ADDR(t) + 1)) { out_u8(o, 'p'); out_i64(o, ADDR(t) + 1); return; }
    table_put(&mirrored, ADDR(t) + 1, 1); put_type(o, t, 1);
}
static PyObject *take_seq(In *i, int list) {
    size_t n = in_u32(i); PyObject *s = list ? PyList_New((Py_ssize_t)n) : PyTuple_New((Py_ssize_t)n);
    if (!s) { for (size_t k = 0; k < n; k++) Py_DECREF(take(i)); return Py_None; }
    for (size_t k = 0; k < n; k++) { PyObject *x = take(i); if (list) PyList_SET_ITEM(s, (Py_ssize_t)k, x); else PyTuple_SET_ITEM(s, (Py_ssize_t)k, x); }
    return s;
}
/* A new reference to the value at I; on a failure the error is set and the value is None (callers check). */
static PyObject *take(In *i) {
    uint8_t tag = in_u8(i); size_t n; const char *s;
    switch (tag) {
    case 'N': return Py_None;
    case 'T': return Py_True;
    case 'F': return Py_False;
    case 'E': return Py_Ellipsis;
    case 'I': return Py_NotImplemented;
    case 'X': return Py_NewRef(ABSENT);
    case 'i': return PyLong_FromLongLong(in_i64(i));
    case 'L': { s = in_text(i, &n); char *z = strndup(s, n); PyObject *v = PyLong_FromString(z, NULL, 10); free(z); return v ? v : Py_None; }
    case 'f': return PyFloat_FromDouble(in_f64(i));
    case 'x': { double re = in_f64(i), im = in_f64(i); return PyComplex_FromDoubles(re, im); }
    case 'v': { PyObject *a = take(i), *b = take(i), *c = take(i); PyObject *s = PySlice_New(a, b, c); Py_DECREF(a); Py_DECREF(b); Py_DECREF(c); return s ? s : Py_None; }
    case 's': { s = in_text(i, &n); PyObject *v = PyUnicode_DecodeUTF8(s, (Py_ssize_t)n, "surrogatepass"); return v ? v : Py_None; }
    case 'b': s = in_text(i, &n); return PyBytes_FromStringAndSize(s, (Py_ssize_t)n);
    case 'y': s = in_text(i, &n); return PyByteArray_FromStringAndSize(s, (Py_ssize_t)n);
    case 't': return take_seq(i, 0);
    case 'l': return take_seq(i, 1);
    case 'd': {
        n = in_u32(i); PyObject *d = PyDict_New();
        if (!d) { for (size_t k = 0; k < n; k++) { Py_DECREF(take(i)); Py_DECREF(take(i)); } return Py_None; }
        for (size_t k = 0; k < n; k++) { PyObject *a = take(i), *b = take(i); if (PyDict_SetItem(d, a, b) < 0) PyErr_Clear(); Py_DECREF(a); Py_DECREF(b); }
        return d;
    }
    case 'S': case 'Z': {
        n = in_u32(i); PyObject *d = tag == 'S' ? PySet_New(NULL) : PyFrozenSet_New(NULL);
        if (!d) { for (size_t k = 0; k < n; k++) Py_DECREF(take(i)); return Py_None; }
        for (size_t k = 0; k < n; k++) { PyObject *a = take(i); if (PySet_Add(d, a) < 0) PyErr_Clear(); Py_DECREF(a); }
        return d;
    }
    case 'm': { uint32_t index = in_u32(i); PyObject *v = take(i); take_mark(v, index); return v; }
    case 'k': { PyObject *v = (PyObject *)(intptr_t)table_get(&proxies, in_i64(i)); return Py_NewRef(v ? v : Py_None); }
    case 'p': return Py_NewRef((PyObject *)(intptr_t)(in_i64(i) & ~(int64_t)1));
    case 'c': {   /* a gizlang class: its handle, name, flags, bases, its own __slots__ names, then the names it defines */
        int64_t h = in_i64(i); s = in_text(i, &n); char *name = strndup(s, n); uint32_t flags = in_u32(i);
        PyObject *bases = take_seq(i, 0);
        PyObject *t = PyErr_Occurred() ? NULL : mirror_type(name, flags, bases);
        free(name); Py_DECREF(bases);
        int forwarding = t && extra_of(t)->forwarding;
        if (forwarding && add_slot(t, "__dict__", 8) < 0) Py_CLEAR(t);
        for (uint32_t k = 0, ns = in_u32(i); k < ns; k++) { s = in_text(i, &n); if (t && forwarding && add_slot(t, s, n) < 0) Py_CLEAR(t); }
        /* Over a CPython base (no forwarding getattro), C finds the gizlang methods on the type. */
        for (uint32_t k = 0, ns = in_u32(i); k < ns; k++) { s = in_text(i, &n); if (t && !forwarding && add_method(t, s, n) < 0) Py_CLEAR(t); }
        if (!t) return Py_None;
        bind_handle(h, t);   /* the table holds the type */
        return Py_NewRef(t);
    }
    case 'h': {   /* a gizlang object: its handle, its class's flags, its class, then whether a payload follows */
        int64_t h = in_i64(i); uint32_t flags = in_u32(i); PyObject *t = take(i); uint8_t solid = in_u8(i);
        PyObject *payload = solid ? take(i) : NULL;
        PyObject *o = PyErr_Occurred() ? NULL : stand_in(h, flags, t, solid, payload);
        Py_DECREF(t); Py_XDECREF(payload);
        return o ? o : Py_None;
    }
    }
    PyErr_Format(PyExc_SystemError, "bad gizlang message tag %d", tag);
    return Py_None;
}

/* ---- serving gizlang: the ops on CPython objects */
static PyObject *serve(int op, PyObject **a, int n, const int64_t *ints) {
    (void)n;
    switch (op) {
    case OP_GETATTR: return PyObject_GetAttr(a[0], a[1]);
    case OP_SETATTR: if ((a[2] == ABSENT ? PyObject_DelAttr(a[0], a[1]) : PyObject_SetAttr(a[0], a[1], a[2])) < 0) return NULL; return Py_None;
    case OP_CALL: return PyObject_Call(a[0], a[1], a[2] == Py_None ? NULL : a[2]);
    case OP_REPR: return PyObject_Repr(a[0]);
    case OP_STR: return PyObject_Str(a[0]);
    case OP_HASH: { Py_hash_t h = PyObject_Hash(a[0]); return h == -1 && PyErr_Occurred() ? NULL : PyLong_FromSsize_t(h); }
    case OP_TRUE: { int t = PyObject_IsTrue(a[0]); return t < 0 ? NULL : PyBool_FromLong(t); }
    case OP_LEN: { Py_ssize_t l = PyObject_Length(a[0]); return l < 0 ? NULL : PyLong_FromSsize_t(l); }
    case OP_ITER: return PyObject_GetIter(a[0]);
    case OP_NEXT: { PyObject *r = PyIter_Next(a[0]); return r ? r : PyErr_Occurred() ? NULL : Py_NewRef(ABSENT); }
    case OP_GETITEM: return PyObject_GetItem(a[0], a[1]);
    case OP_SETITEM: return PyObject_SetItem(a[0], a[1], a[2]) < 0 ? NULL : Py_None;
    case OP_DELITEM: return PyObject_DelItem(a[0], a[1]) < 0 ? NULL : Py_None;
    case OP_CONTAINS: { int t = PySequence_Contains(a[0], a[1]); return t < 0 ? NULL : PyBool_FromLong(t); }
    case OP_COMPARE: return PyObject_RichCompare(a[0], a[1], (int)ints[0]);
    case OP_ISINSTANCE: { int t = PyObject_IsInstance(a[0], a[1]); return t < 0 ? NULL : PyBool_FromLong(t); }
    case OP_ISSUBCLASS: { int t = PyObject_IsSubclass(a[0], a[1]); return t < 0 ? NULL : PyBool_FromLong(t); }
    case OP_INDEX: return PyNumber_Index(a[0]);
    case OP_INT: return PyNumber_Long(a[0]);
    case OP_FLOAT: return PyNumber_Float(a[0]);
    case OP_BINARY: {
        int64_t k = ints[0];
        if (k == 6) return PyNumber_Power(a[0], a[1], n >= 3 && a[2] ? a[2] : Py_None);
        if (k < 0 || k > 13 || !binaries[k]) { PyErr_SetString(PyExc_SystemError, "bad binary operator"); return NULL; }
        return binaries[k](a[0], a[1]);
    }
    case OP_GET: {
        descrgetfunc g = Py_TYPE(a[0])->tp_descr_get;
        if (!g) return Py_NewRef(a[0]);
        return g(a[0], a[1] == Py_None ? NULL : a[1], a[2]);
    }
    case OP_NEW: {   /* a gizlang subclass of a CPython type: made by tp_new; its __init__ reaches OP_INIT, as in type() */
        PyTypeObject *t = (PyTypeObject *)a[0]; PyObject *k = a[2] == Py_None ? NULL : a[2];
        if (!PyType_Check(a[0]) || !t->tp_new) { PyErr_SetString(PyExc_TypeError, "cannot create instances"); return NULL; }
        /* object.__new__ refuses arguments unless the class overrides __init__, which the gizlang subclass does
         * (CPython checks the subclass; T is its C base). */
        if (t->tp_new == PyBaseObject_Type.tp_new) {
            PyObject *none = PyTuple_New(0); PyObject *o = none ? t->tp_new(t, none, NULL) : NULL; Py_XDECREF(none); return o;
        }
        return t->tp_new(t, a[1], k);
    }
    case OP_INIT: {   /* the tp_init of the CPython type at ints[0], on a gizlang subclass's instance */
        PyTypeObject *t = (PyTypeObject *)(intptr_t)ints[0]; PyObject *k = a[2] == Py_None ? NULL : a[2];
        if (!t->tp_init) return Py_None;
        return t->tp_init(a[0], a[1], k) < 0 ? NULL : Py_None;
    }
    case OP_CALLTYPEMETHOD: {   /* the method NAME of the type at ints[0], called with the object first */
        PyObject *f = PyObject_GetAttr((PyObject *)(intptr_t)ints[0], a[1]); if (!f) return NULL;
        Py_ssize_t m = PyTuple_GET_SIZE(a[2]); PyObject *args = PyTuple_New(m + 1);
        if (!args) { Py_DECREF(f); return NULL; }
        PyTuple_SET_ITEM(args, 0, Py_NewRef(a[0]));
        for (Py_ssize_t j = 0; j < m; j++) PyTuple_SET_ITEM(args, j + 1, Py_NewRef(PyTuple_GET_ITEM(a[2], j)));
        PyObject *r = PyObject_Call(f, args, a[3] == Py_None ? NULL : a[3]); Py_DECREF(f); Py_DECREF(args); return r;
    }
    case OP_CALLMETHOD: {
        PyObject *f = PyObject_GetAttr(a[0], a[1]); if (!f) return NULL;
        PyObject *r = PyObject_Call(f, a[2], a[3] == Py_None ? NULL : a[3]); Py_DECREF(f); return r;
    }
    }
    PyErr_Format(PyExc_SystemError, "unknown gizlang op %d", op);
    return NULL;
}

/* ---- compile(..., PyCF_ONLY_AST): CPython's parser; its tree's classes are _ast's, which gizlang takes from CPython. */
static PyObject *parse(PyObject *source, const char *file, const char *mode, int flags) {
    const char *text = PyUnicode_Check(source) ? PyUnicode_AsUTF8(source) : NULL; PyObject *name = PyUnicode_FromString(file);
    if (!text || !name) { Py_XDECREF(name); if (!PyErr_Occurred()) PyErr_SetString(PyExc_TypeError, "compile() arg 1 must be a string"); return NULL; }
    PyObject *code = Py_CompileStringObject(text, name, !strcmp(mode, "eval") ? Py_eval_input : !strcmp(mode, "single") ? Py_single_input : !strcmp(mode, "func_type") ? Py_func_type_input : Py_file_input, &(PyCompilerFlags){ .cf_flags = flags | PyCF_ONLY_AST, .cf_feature_version = PY_MINOR_VERSION }, -1);
    Py_DECREF(name);
    return code;
}
/* ---- imports: CPython keeps its own modules (builtin ones, and those it loaded); every other module is gizlang's, filed
 * in sys.modules as it is there (PyImport_Import reads it back). */
static PyObject *cpython_import;   /* CPython's builtins.__import__ */
static int cpython_only;            /* while CPython's own modules load (setup): every import is CPython's */
static PyObject *g_import(PyObject *self, PyObject *args, PyObject *kwargs) {
    (void)self;
    static char *words[] = { "name", "globals", "locals", "fromlist", "level", NULL };
    PyObject *name, *globals = NULL, *locals = NULL, *fromlist = NULL; int level = 0;
    if (!PyArg_ParseTupleAndKeywords(args, kwargs, "U|OOOi:__import__", words, &name, &globals, &locals, &fromlist, &level)) return NULL;
    PyObject *modules = PySys_GetObject("modules");
    Py_ssize_t dot = PyUnicode_FindChar(name, (Py_UCS4)'.', 0, PyUnicode_GET_LENGTH(name), 1);
    PyObject *head = dot >= 0 ? PyUnicode_Substring(name, 0, dot) : Py_NewRef(name);
    PyObject *have = modules ? PyDict_GetItemWithError(modules, head) : NULL;
    /* datetime is CPython's too: an extension imports its C API (PyDateTime_IMPORT), which only CPython's module holds. */
    int own = level > 0 || (have && !handle_of(have)) || PySequence_Contains(PySys_GetObject("builtin_module_names"), head) == 1
        || PyUnicode_EqualToUTF8(head, "datetime");
    if (own || !co_current || cpython_only) { Py_DECREF(head); return PyObject_Call(cpython_import, args, kwargs); }
    PyObject *some = PyTuple_Pack(1, head);   /* a fromlist: the module itself, not its top package */
    PyObject *leaf = some ? ask2(OP_IMPORT, name, some) : NULL;
    PyObject *top = leaf && dot >= 0 ? ask2(OP_IMPORT, head, some) : Py_XNewRef(leaf);
    Py_XDECREF(some);
    if (leaf && top && modules && (PyDict_SetItem(modules, name, leaf) < 0 || PyDict_SetItem(modules, head, top) < 0)) Py_CLEAR(top);
    Py_DECREF(head);
    int wants_leaf = fromlist && PyObject_IsTrue(fromlist) == 1;
    if (wants_leaf && top) { Py_DECREF(top); return leaf; }
    Py_XDECREF(leaf); return top;
}
static PyMethodDef import_def = { "__import__", (PyCFunction)(void (*)(void))g_import, METH_VARARGS | METH_KEYWORDS, NULL };

/* Module NAME: the extension in the shared object PATH, or CPython's builtin module NAME when PATH is empty. Its
 * namespace crosses as a dict. */
static PyObject *load(const char *path, const char *name) {
    PyObject *m;
    if (!*path) {
        PyObject *n = PyUnicode_FromString(name);
        int builtin = PySequence_Contains(PySys_GetObject("builtin_module_names"), n); Py_DECREF(n);
        if (builtin != 1) { PyErr_Format(PyExc_ModuleNotFoundError, "No module named '%s'", name); return NULL; }
        m = PyImport_ImportModuleLevel(name, NULL, NULL, NULL, 0);
    } else {
        PyObject *external = PyImport_ImportModuleLevel("_frozen_importlib_external", NULL, NULL, NULL, 0);
        PyObject *bootstrap = PyImport_ImportModuleLevel("_frozen_importlib", NULL, NULL, NULL, 0);
        if (!external || !bootstrap) { Py_XDECREF(external); Py_XDECREF(bootstrap); return NULL; }
        PyObject *loader = PyObject_CallMethod(external, "ExtensionFileLoader", "ss", name, path);
        PyObject *spec = loader ? PyObject_CallMethod(bootstrap, "spec_from_loader", "sO", name, loader) : NULL;
        m = spec ? PyObject_CallMethod(bootstrap, "_load", "O", spec) : NULL;
        Py_XDECREF(spec); Py_XDECREF(loader); Py_DECREF(external); Py_DECREF(bootstrap);
    }
    if (!m) return NULL;
    PyObject *d = PyDict_Copy(PyModule_GetDict(m)); Py_DECREF(m);
    if (!d) return NULL;
    for (const char *const *k = (const char *const[]){ "__spec__", "__loader__", "__builtins__", "__name__", "__package__", NULL }; *k; k++)
        if (PyDict_DelItemString(d, *k) < 0) PyErr_Clear();
    return d;
}

/* The first message: each gizlang class of builtins and types by handle and name; the reply is the handles of those
 * CPython has no class for. */
static PyObject *setup(In *in) {
    PyObject *builtins = PyEval_GetBuiltins();
    cpython_only = 1; PyObject *types = PyImport_ImportModuleLevel("types", NULL, NULL, NULL, 0); cpython_only = 0;
    if (!types) return NULL;
    uint32_t n = in_u32(in); PyObject *unknown = PyList_New(0);
    if (!unknown) { Py_DECREF(types); return NULL; }
    for (uint32_t k = 0; k < n; k++) {
        int64_t h = in_i64(in); size_t ln; const char *s = in_text(in, &ln); char *name = strndup(s, ln);
        PyObject *t = strncmp(name, "types.", 6) == 0 ? PyObject_GetAttrString(types, name + 6) : Py_XNewRef(PyDict_GetItemString(builtins, name));
        if (!t) PyErr_Clear();
        if (t && PyType_Check(t) && !handle_of(t)) bind_handle(h, t);   /* builtin types are immortal */
        else { PyObject *hv = PyLong_FromLongLong(h); if (hv) { PyList_Append(unknown, hv); Py_DECREF(hv); } }
        Py_XDECREF(t); free(name);
    }
    Py_DECREF(types);
    return unknown;
}

/* ---- entries */
static void co_main(void) {
    Co *c = co_current; In *in = &c->in; PyObject *r = NULL;
    uint8_t kind = in_u8(in);
    if (kind == 'S') { size_t n; in_text(in, &n); r = setup(in); }
    else if (kind == 'I') {
        size_t n1, n2; const char *p = in_text(in, &n1); const char *nm = in_text(in, &n2);
        char *path = strndup(p, n1), *name = strndup(nm, n2);
        r = load(path, name); free(path); free(name);
    } else if (kind == 'O') {
        int op = in_u8(in), n = in_u8(in); PyObject *a[8] = { 0 }; int64_t ints[4] = { 0 };
        for (int k = 0; k < n; k++) { PyObject *x = take(in); if (k < 8) a[k] = x; else Py_DECREF(x); }
        int ni = in_u8(in); for (int k = 0; k < ni; k++) { int64_t x = in_i64(in); if (k < 4) ints[k] = x; }
        if (!PyErr_Occurred()) { r = serve(op, a, n, ints); }
        for (int k = 0; k < n && k < 8; k++) Py_DECREF(a[k]);
    } else if (kind == 'A') {   /* source, file name, mode, flags */
        PyObject *source = take(in); size_t n1, n2; const char *fl = in_text(in, &n1); const char *md = in_text(in, &n2);
        char *file = strndup(fl, n1), *mode = strndup(md, n2); int flags = (int)in_u32(in);
        if (!PyErr_Occurred()) r = parse(source, file, mode, flags);
        free(file); free(mode); Py_DECREF(source);
    } else PyErr_SetString(PyExc_SystemError, "bad gizlang entry");
    Out *o = &c->out; o->length = 0;
    if (r) { out_u8(o, 'D'); put(o, r); Py_DECREF(r); }
    else {
        PyObject *e = PyErr_GetRaisedException();
        if (!e) { PyErr_SetString(PyExc_SystemError, "error return without exception set"); e = PyErr_GetRaisedException(); }
        out_u8(o, 'E'); put(o, e); Py_DECREF(e);
    }
    c->done = 1;
    for (;;) co_yield();
}
static void co_input(Co *c, const uint8_t *data, size_t length) {
    uint8_t *copy = must(malloc(length ? length : 1)); if (length) memcpy(copy, data, length);
    free((void *)c->in.data); c->in.data = copy; c->in.length = length; c->in.at = 0;
}
/* Runs C until it finishes or asks; the reply is its id, the handles it let go, then its result or request. */
static void co_run(Co *c, const uint8_t **out, size_t *out_length) {
    Co *outer = co_current; co_current = c;
    PyUnstable_ThreadState_SetStackProtection(PyThreadState_Get(), c->stack, STACK_BYTES);
    switch_to(&c->caller_sp, c->sp);
    co_current = outer;
    /* Forgetting the copies first: the mirrors only they held die now, and their handles go back in this reply. Sent
     * later, gizlang would name a handle C no longer holds and 'k' would find nothing. */
    if (c->done && --live == 0) forget_marks();
    reply.length = 0;
    uint32_t id = c->id, count = (uint32_t)release_count;
    out_bytes(&reply, &id, 4); out_bytes(&reply, &count, 4); out_bytes(&reply, releases, release_count * 8);
    out_bytes(&reply, c->out.data, c->out.length);
    release_count = 0;
    if (c->done) { c->next_free = co_free; co_free = c; }
    *out = reply.data; *out_length = reply.length;
}
static int initialize(void) {
    if (Py_IsInitialized()) return 0;
    PyConfig config; PyConfig_InitIsolatedConfig(&config);
    config.install_signal_handlers = 0; config.site_import = 0; config.write_bytecode = 0; config.int_max_str_digits = 0;
    config.module_search_paths_set = 1;
    /* An installed toolchain's library has no build path: the CLI passes its standard library (tools/cli/build.giz). */
    const char *given = getenv("GIZPYTHONLIB");
    wchar_t *lib = Py_DecodeLocale(given && *given ? given : GIZPYTHON_LIB, NULL);
    PyStatus st = PyWideStringList_Append(&config.module_search_paths, lib);
    if (!PyStatus_Exception(st)) st = Py_InitializeFromConfig(&config);
    PyConfig_Clear(&config); PyMem_RawFree(lib);
    if (PyStatus_Exception(st)) return -1;
    ABSENT = PyBaseObject_Type.tp_new(&PyBaseObject_Type, PyTuple_New(0), NULL);
    if (gizlang_types() < 0 || slot_types() < 0) return -1;
    PyObject *builtins = PyEval_GetBuiltins();
    cpython_import = Py_NewRef(PyDict_GetItemString(builtins, "__import__"));
    PyObject *f = PyCFunction_New(&import_def, NULL);
    return f && PyDict_SetItemString(builtins, "__import__", f) == 0 ? 0 : -1;
}

/* ---- the library's entries (vm/pycapi.giz calls them) */
__attribute__((visibility("default"))) void gizpython_bind(SwitchFn sw, PrepareFn prepare) { switch_to = sw; stack_prepare = prepare; }
__attribute__((visibility("default"))) int gizpython_enter(const uint8_t *message, size_t length, const uint8_t **out, size_t *out_length) {
    if (initialize() < 0) return -1;
    Co *c = co_new(); live++; co_input(c, message, length); co_run(c, out, out_length);
    return 0;
}
__attribute__((visibility("default"))) int gizpython_resume(const uint8_t *message, size_t length, const uint8_t **out, size_t *out_length) {
    if (!message || length < 4) return -1;
    uint32_t id; memcpy(&id, message, 4);
    if (id >= co_count) return -1;
    Co *c = coroutines[id];
    if (!c || c->done) return -1;
    co_input(c, message + 4, length - 4); co_run(c, out, out_length);
    return 0;
}
