// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* What runtime/fs.c takes of include/uapi/linux/fs.h: the clone request (_IOW(0x94, 9, int)) and pwritev2's flags. */
#include <libc.h>
#define FICLONE 0x40049409
#define RWF_HIPRI 0x1
#define RWF_DSYNC 0x2
#define RWF_SYNC 0x4
#define RWF_NOWAIT 0x8
#define RWF_APPEND 0x10
