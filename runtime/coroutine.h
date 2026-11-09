// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Shared coroutine stack management and context-switch function types for
 * native language bridges (runtime/cpython.c and runtime/napi.c). */
#ifndef GIZLANG_COROUTINE_H
#define GIZLANG_COROUTINE_H

#include <stddef.h>
#include <sys/mman.h>

enum { STACK_BYTES = 8 << 20, STACK_GUARD_BYTES = 4096 };

typedef void (*SwitchFn)(void **from, void *to);
typedef void (*PrepareFn)(void **sp, void *stack, size_t size, void (*entry)(void));

static inline void *coroutine_stack_alloc(void (*on_exhausted)(void)) {
    void *stack = mmap(NULL, STACK_BYTES, PROT_READ | PROT_WRITE,
                       MAP_PRIVATE | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0);
    if (stack == MAP_FAILED) on_exhausted();
    mprotect(stack, STACK_GUARD_BYTES, PROT_NONE);
    return stack;
}

#endif
