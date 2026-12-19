// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#include "../../../runtime/heap.h"
#include <stdint.h>
#include <string.h>

/* Taking the C addresses checks the header ABI and keeps the tested entries in the link. */
uintptr_t heap_api(const char *name) {
#define ENTRY(symbol) if (!strcmp(name, #symbol)) return (uintptr_t)&symbol;
    ENTRY(vok_heap_create)
    ENTRY(vok_heap_put)
    ENTRY(vok_heap_read)
    ENTRY(vok_heap_swap)
    ENTRY(vok_heap_replace)
    ENTRY(vok_heap_lend)
    ENTRY(vok_heap_return)
    ENTRY(vok_heap_payload)
    ENTRY(vok_heap_destroy)
    ENTRY(vok_heap_hold)
    ENTRY(vok_heap_release_hold)
#undef ENTRY
    return 0;
}
