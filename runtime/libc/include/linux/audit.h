// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The audit architectures a seccomp filter checks (include/uapi/linux/audit.h). */
#include <libc.h>
#define AUDIT_ARCH_X86_64 0xc000003eu
#define AUDIT_ARCH_AARCH64 0xc00000b7u
#define AUDIT_ARCH_RISCV64 0xc00000f3u
