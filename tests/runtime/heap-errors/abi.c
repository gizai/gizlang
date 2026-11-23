// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#include "../../../runtime/heap.h"
#include <stdint.h>
#include <string.h>

/* Taking the C addresses checks the header ABI and keeps the tested entries in the link. */
uintptr_t heap_api(const char *name) {
#define ENTRY(symbol) if (!strcmp(name, #symbol)) return (uintptr_t)&symbol;
    ENTRY(gizlang_heap_create)
    ENTRY(gizlang_heap_put)
    ENTRY(gizlang_heap_read)
    ENTRY(gizlang_heap_swap)
    ENTRY(gizlang_heap_replace)
    ENTRY(gizlang_heap_lend)
    ENTRY(gizlang_heap_return)
    ENTRY(gizlang_heap_payload)
    ENTRY(gizlang_heap_destroy)
    ENTRY(gizlang_heap_hold)
    ENTRY(gizlang_heap_release_hold)
#undef ENTRY
    return 0;
}
