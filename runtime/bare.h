// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The runtime without a C library (bare.c) and what its host gives it: wasm.c on Wasm, linux.giz on Linux (its
 * exports, which the compiler names gizlang_entry_NAME). */
#ifndef GIZLANG_BARE_H
#define GIZLANG_BARE_H
#include "runtime.h"

/* Host: writes LENGTH bytes at ADDRESS to the standard output (1) or error (2): LENGTH, or a negative error. */
int64_t gizlang_entry_write(int64_t stream, int64_t address, int64_t length);
/* Host: fresh memory of at least the word at SIZE bytes, and the word becomes its size; 0 when there is no more.
 * Memory that starts where the last region ended extends it. */
int64_t gizlang_entry_memory(int64_t size);
/* Host: the process's arguments after the program's name, each NUL-terminated. */
int64_t gizlang_entry_arguments(void);
int64_t gizlang_entry_argument(int64_t index);
/* Host: the wall clock in milliseconds since 1970-01-01 UTC. */
int64_t gizlang_entry_clock(void);
/* Host: the address of a function that reads the wall clock without a system call, int (int clock, int64_t time[2])
 * with seconds and nanoseconds (the Linux vDSO), or 0; bare.c calls it before gizlang_entry_clock. */
int64_t gizlang_entry_clockFunction(void);
/* Host: fills LENGTH bytes at ADDRESS with random bytes: 0, or a negative error. */
int64_t gizlang_entry_random(int64_t address, int64_t length);
/* Host: the address of environment entry INDEX (NAME=VALUE, NUL-terminated), or 0 past the last. */
int64_t gizlang_entry_environment(int64_t index);
/* Host: ends the process with CODE. */
void gizlang_entry_quit(int64_t code);
/* Linux host: the value of TYPE in the kernel's auxiliary vector, 0 when it has none. */
int64_t gizlang_entry_auxiliary(int64_t type);

/* The one World and the context code runs in (bare.c): a host call opens it once and keeps it. */
extern Gizlang_Context gizlang_bare_context;
extern Gizlang_Context *gizlang_bare_running;
int32_t gizlang_bare_open(void);
#endif
