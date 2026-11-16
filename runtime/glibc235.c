// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Linked into every program (tools/cli/build.giz targetRuntime, bin/gizlang TARGET_CHECK),
 * so it runs on glibc 2.35 and later. glibc 2.38's headers
 * turn strtol, strtoll, strtoul, sscanf and fscanf into __isoc23_* symbols
 * whenever _GNU_SOURCE is defined, which the runtime and libuv need, and no
 * flag undoes that. These definitions satisfy those references with the
 * functions every glibc has: this file is compiled without _GNU_SOURCE, so its
 * calls are not redirected (each would otherwise call itself). The only
 * difference is C23's 0b prefix in the base-0 and %i forms, which the runtime
 * never parses. tools/levels checks the binary needs no symbol of glibc 2.36+. */
#undef _GNU_SOURCE
#undef _ISOC2X_SOURCE
#undef _DEFAULT_SOURCE
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>

#if defined(__GLIBC__) && __STDC_VERSION__ <= 201710L
long __isoc23_strtol(const char *text, char **end, int base) { return strtol(text, end, base); }
long long __isoc23_strtoll(const char *text, char **end, int base) { return strtoll(text, end, base); }
unsigned long __isoc23_strtoul(const char *text, char **end, int base) { return strtoul(text, end, base); }
unsigned long long __isoc23_strtoull(const char *text, char **end, int base) { return strtoull(text, end, base); }
int __isoc23_sscanf(const char *text, const char *format, ...) {
    va_list values;
    va_start(values, format);
    int read = vsscanf(text, format, values);
    va_end(values);
    return read;
}
int __isoc23_fscanf(FILE *stream, const char *format, ...) {
    va_list values;
    va_start(values, format);
    int read = vfscanf(stream, format, values);
    va_end(values);
    return read;
}
#endif

#if defined(__GLIBC__)
#include <stdint.h>
#include <sys/syscall.h>
long syscall(long number, ...);
/* The system glibc (a Linux program links the Gizlang C library instead, runtime/libc, and not this file; the JIT live
 * host links this one) tells the profile of no block: the heap profile needs the Gizlang C library. An exit that runs
 * no atexit handler (_exit, _Exit: a fault) tells the profiler here, as runtime/libc/start.giz does, so its recording
 * ends with the exit status: a faulted program on the JIT left none. */
static int64_t exit_observer;
void __gizlang_malloc_observe(int64_t given, int64_t freed) { (void)given; (void)freed; }
void __gizlang_exit_observe(int64_t exited) { exit_observer = exited; }
static void observed_exit(int status) {
    if (exit_observer) { ((void (*)(int64_t, int64_t, int64_t))(intptr_t)exit_observer)(status, 1, 0); }
    for (;;) { syscall(SYS_exit_group, status); }
}
void _exit(int status) { observed_exit(status); }
void _Exit(int status) { observed_exit(status); }
#endif

#ifdef _WIN32
#include <stdint.h>
/* Windows: the thread's marked bytes live in the program, which generated code reads and writes directly
 * (compiler/ownership.giz). A thread-local variable cannot be imported from a DLL, so the runtime DLL reaches it
 * through this exported address (memory.h gizlang_win32_marked); without it the DLL could not settle shares. Weak: a
 * program that links the runtime in (compiler-runtime.o) has the runtime's own definition (memory.giz markedBytes). */
__attribute__((weak)) __thread int64_t gizlang_marked_bytes;
__declspec(dllexport) int64_t *gizlang_marked_bytes_address(void) { return &gizlang_marked_bytes; }
#endif
