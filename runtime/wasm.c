// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The Wasm host of the bare runtime (bare.c): wasm64 without a C library. The host grants writing bytes to its
 * standard output or error (`gizlang.write`), the clock (`gizlang.clock`), random bytes (`gizlang.random`) and the
 * end of the run (`gizlang.quit`); a program reaches no file or socket. Memory grows by memory.grow. Besides a process
 * main, the host calls the entry module's exports between runs. */
#include "bare.h"
#include "process.h"
#include "services.h"
#include <string.h>

__attribute__((import_module("gizlang"), import_name("write")))
void gizlang_host_write(int32_t stream, const void *bytes, uint64_t length);
int64_t gizlang_entry_write(int64_t stream, int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return -1;
    gizlang_host_write((int32_t)stream, (const void *)(uintptr_t)address, (uint64_t)length); return length;
}
/* The linear memory past the program's data, grown by whole pages; each region starts where the last one ended. */
static unsigned char *next, *end;
int64_t gizlang_entry_memory(int64_t size) {
    uint64_t *bytes = (uint64_t *)(uintptr_t)size;
    if (!next) { extern unsigned char __heap_base; next = &__heap_base; end = (unsigned char *)(__builtin_wasm_memory_size(0) * 65536); }
    uint64_t avail = (uint64_t)(end - next);
    if (avail < *bytes) {
        uint64_t need = *bytes - avail;
        if (need > UINT64_MAX - 65535) return 0;
        uint64_t pages = (need + 65535) / 65536;
        if (pages > (UINT64_MAX - (uintptr_t)end) / 65536) return 0;
        if (__builtin_wasm_memory_grow(0, pages) == (size_t)-1) return 0;
        end += pages * 65536;
    }
    unsigned char *region = next;
    *bytes = (uint64_t)(end - next); next = end; return (int64_t)(uintptr_t)region;
}
/* A module is handed no arguments. */
int64_t gizlang_entry_arguments(void) { return 0; }
int64_t gizlang_entry_argument(int64_t index) { (void)index; return 0; }
__attribute__((import_module("gizlang"), import_name("clock"))) int64_t gizlang_host_clock(void);
int64_t gizlang_entry_clock(void) { return gizlang_host_clock(); }
__attribute__((import_module("gizlang"), import_name("nanos"))) int64_t gizlang_host_nanos(void);
int64_t gizlang_entry_nanos(void) { return gizlang_host_nanos(); }
__attribute__((import_module("gizlang"), import_name("random"))) int64_t gizlang_host_random(uint64_t address, uint64_t length);
int64_t gizlang_entry_random(int64_t address, int64_t length) {
    if (!gizlang_span_ok(address, length)) return -1;
    return gizlang_host_random((uint64_t)address, (uint64_t)length);
}
__attribute__((import_module("gizlang"), import_name("quit"))) void gizlang_host_quit(int32_t code);
void gizlang_entry_quit(int64_t code) { gizlang_host_quit((int32_t)code); }
/* A module is handed no environment. */
int64_t gizlang_entry_environment(int64_t index) { (void)index; return 0; }

/* Host calls: the entry module's `export function NAME(input: bytes): bytes` and `@Export("NAME")` ones
 * (compiler/entry.giz emitExports). The host writes the input into a buffer
 * from gizlang_input, which the call frees after the export ran, and reads the result at
 * gizlang_output until the next call frees it. */
typedef void (*Gizlang_Export)(int32_t *status, Gizlang_Context *context, uint64_t address, int64_t length, Gizlang_OwnedSlice *out);
typedef struct { const char *name; int64_t length; Gizlang_Export run; } Gizlang_ExportEntry;
extern const Gizlang_ExportEntry gizlang_exports[] __attribute__((weak));
extern const int64_t gizlang_export_count __attribute__((weak));
static Gizlang_OwnedSlice output;
static void release(Gizlang_OwnedSlice *slice) {
    if (slice->address) {
        Gizlang_BufferHeader *header = (Gizlang_BufferHeader *)(uintptr_t)slice->address - 1;
        if (header->count > 1) header->count--; else if (header->count == 1) gizlang_buffer_free(&gizlang_bare_context, (void *)(uintptr_t)slice->address);
    }
    slice->address = 0; slice->length = 0;
}
/* A buffer of LENGTH bytes for the next call's input, or 0 (also for 0 bytes,
 * the empty value). */
__attribute__((export_name("gizlang_input"))) uint64_t gizlang_input(uint64_t length) {
    if (!length || gizlang_bare_open()) return 0;
    return (uint64_t)(uintptr_t)gizlang_buffer_allocate(&gizlang_bare_context, length);
}
/* Runs the export NAME on the input: 0, a fault status (the host reads where it came from: gizlang_traced_frame), or
 * GIZLANG_SERVICES_ARGUMENT for a name the program does not export. */
__attribute__((export_name("gizlang_call"))) int32_t gizlang_call(uint64_t name, uint64_t name_length, uint64_t input, uint64_t length) {
    int32_t status = gizlang_bare_open();
    if (status) { Gizlang_OwnedSlice taken = { input, (int64_t)length }; release(&taken); return status; }
    if (!name || !name_length) { Gizlang_OwnedSlice taken = { input, (int64_t)length }; release(&taken); return GIZLANG_SERVICES_ARGUMENT; }
    release(&output);
    /* Each call's fault is its own: the last one's trace and thrown text end here. */
    gizlang_bare_context.traced = 0; gizlang_thrown_length = -1; gizlang_thrown_kind = 0;
    /* The nameless entry first, once: it makes the entry module's exported values (compiler/parser.giz hostStart). */
    static int started;
    for (int64_t i = 0; !started && &gizlang_export_count && i < gizlang_export_count; i++) {
        if (gizlang_exports[i].length) continue;
        Gizlang_OwnedSlice made = { 0, 0 };
        gizlang_bare_running = &gizlang_bare_context;
        gizlang_exports[i].run(&status, &gizlang_bare_context, 0, 0, &made);
        gizlang_bare_running = 0;
        release(&made);
        if (status) { Gizlang_OwnedSlice taken = { input, (int64_t)length }; release(&taken); return status; }
    }
    started = 1;
    const Gizlang_ExportEntry *found = 0;
    for (int64_t i = 0; &gizlang_export_count && i < gizlang_export_count; i++)
        if ((uint64_t)gizlang_exports[i].length == name_length && !memcmp(gizlang_exports[i].name, (const void *)(uintptr_t)name, name_length)) found = &gizlang_exports[i];
    if (!found) { Gizlang_OwnedSlice taken = { input, (int64_t)length }; release(&taken); return GIZLANG_SERVICES_ARGUMENT; }
    gizlang_bare_running = &gizlang_bare_context;
    found->run(&status, &gizlang_bare_context, input, input ? (int64_t)length : 0, &output);
    gizlang_bare_running = 0;
    /* The export borrowed its input, as every function does its parameter: the call gives it back. Each call kept its
     * input before: a page that gave a village's files held 290 MB of them through its play. */
    { Gizlang_OwnedSlice taken = { input, (int64_t)length }; release(&taken); }
    if (status) output = (Gizlang_OwnedSlice){ 0, 0 };
    return status;
}
/* Where the last call's fault came from, as process.c reports one, for the error the host makes of it: frame AT of
 * the call path from the innermost (its name, then its file after the name's zero byte; 0 past the last frame), that
 * frame's file line, and the text of what was thrown with its length (-1: the fault is no throw). */
__attribute__((export_name("gizlang_traced_frame"))) uint64_t gizlang_traced_frame(uint64_t at) {
    return at < GIZLANG_TRACE && (int64_t)at < gizlang_bare_context.traced ? (uint64_t)(uintptr_t)gizlang_bare_context.trace[at] : 0;
}
__attribute__((export_name("gizlang_traced_line"))) int64_t gizlang_traced_line(uint64_t at) { return at < GIZLANG_TRACE ? gizlang_bare_context.lines[at] : 0; }
__attribute__((export_name("gizlang_traced_thrown"))) uint64_t gizlang_traced_thrown(void) { return (uint64_t)(uintptr_t)gizlang_thrown_text; }
__attribute__((export_name("gizlang_traced_thrown_length"))) int64_t gizlang_traced_thrown_length(void) { return gizlang_thrown_length; }
__attribute__((export_name("gizlang_output"))) uint64_t gizlang_output(void) { return output.address; }
__attribute__((export_name("gizlang_output_length"))) uint64_t gizlang_output_length(void) { return (uint64_t)output.length; }
/* Where the memory is now (Memory.census, its TOP largest of each kind), written to the host's stream 3: a page's
 * memory never shrinks, and no fault said what held it. */
static int census_to_host(void *user, const char *bytes, size_t n) { (void)user; gizlang_host_write(3, bytes, n); return 1; }
__attribute__((export_name("gizlang_census"))) int32_t gizlang_census(int64_t top) {
    int32_t status = gizlang_bare_open();
    if (status) return status;
    /* The World's heap is seen only while a call runs (bare.c gizlang_services_heap): without it the census had no objects. */
    gizlang_bare_running = &gizlang_bare_context;
    gizlang_memory_census_fault(&gizlang_bare_context, top, census_to_host, NULL);
    gizlang_bare_running = 0; return 0;
}
/* Where the host writes an export's name for gizlang_call (at most 256 bytes). */
static char names[256];
__attribute__((export_name("gizlang_name"))) uint64_t gizlang_name(void) { return (uint64_t)(uintptr_t)names; }

