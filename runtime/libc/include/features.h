// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#include <libc.h>
/* Code built against glibc (libstdc++'s headers) tests its version: the library keeps glibc 2.35's ABI. */
#define __GLIBC__ 2
#define __GLIBC_MINOR__ 35
#define __GLIBC_PREREQ(major, minor) ((__GLIBC__ << 16) + __GLIBC_MINOR__ >= ((major) << 16) + (minor))
