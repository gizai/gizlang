// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Console output for generated code (value text and UTF-8 validation are text.giz; base64 is base64.c). */
#include "runtime.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <signal.h>
#include <unistd.h>
#ifdef _WIN32
#include "win32.h"
#endif

/* The one native C-string boundary: a bounded copy, with no embedded NUL. */
char *gizlang_cstring(char *out, size_t capacity, uint64_t address, int64_t length) {
    if (!out || !gizlang_span_ok(address, length) || (uint64_t)length >= capacity) return NULL;
    if (length) memcpy(out, (const void *)(uintptr_t)address, (size_t)length);
    out[length] = 0; return memchr(out, 0, (size_t)length) ? NULL : out;
}

/* A reader that closed the console (`giz work list | head -1`) ends the program as SIGPIPE ends a
 * Unix filter: no fault (R006 was printed for every such pipe). Other write errors stay R006. */
static int32_t console_failed(void) {
    if (errno != EPIPE) return gizlang_fault_because(GIZLANG_FAULT_CONSOLE, "a write to the console failed");
#ifndef _WIN32
    signal(SIGPIPE, SIG_DFL);
    raise(SIGPIPE);
#endif
    _exit(128 + SIGPIPE);
}
/* A line on standard output (STREAM 1, print) or standard error (2, printError), written at once, as Node writes
 * console.log: stdio held a file's or a pipe's output until its buffer filled or the program ended, and a training
 * run's log stayed empty for hours. */
int32_t gizlang_console_print(Gizlang_Context *ctx,int32_t stream,uint64_t address,int64_t length) {
    if(!(ctx->grants&GIZLANG_GRANT_CONSOLE))return gizlang_fault_because(GIZLANG_FAULT_CONSOLE, "this code may not print: a Task.parallel body and a pure worker have no console");
    FILE *out=stream==2?stderr:stdout;
    if(!gizlang_span_ok(address,length))return gizlang_fault_because(GIZLANG_FAULT_OVERFLOW,
        "console text is not a span: negative length or no address");
    if(length&&fwrite((const void *)(uintptr_t)address,1,(size_t)length,out)!=(size_t)length)return console_failed();
    return fputc('\n',out)==EOF||fflush(out)==EOF?console_failed():0;
}
