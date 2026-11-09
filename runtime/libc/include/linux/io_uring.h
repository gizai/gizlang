// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* The kernel's io_uring records (include/uapi/linux/io_uring.h), the same on every CPU. */
#include <libc.h>
struct io_uring_sqe {
    uint8_t opcode, flags; uint16_t ioprio; int32_t fd;
    union { uint64_t off, addr2; struct { uint32_t cmd_op, __pad1; }; };
    union { uint64_t addr, splice_off_in; };
    uint32_t len;
    union { int rw_flags; uint32_t fsync_flags, poll32_events, sync_range_flags, msg_flags, timeout_flags, accept_flags,
        cancel_flags, open_flags, statx_flags, fadvise_advice, splice_flags, rename_flags, unlink_flags, hardlink_flags,
        uring_cmd_flags; };
    uint64_t user_data;
    union { uint16_t buf_index, buf_group; } __attribute__((packed));
    uint16_t personality;
    union { int32_t splice_fd_in; uint32_t file_index; };
    union { struct { uint64_t addr3, __pad2[1]; }; uint8_t cmd[0]; };
};
struct io_uring_cqe { uint64_t user_data; int32_t res; uint32_t flags; };
struct io_sqring_offsets { uint32_t head, tail, ring_mask, ring_entries, flags, dropped, array, resv1; uint64_t user_addr; };
struct io_cqring_offsets { uint32_t head, tail, ring_mask, ring_entries, overflow, cqes, flags, resv1; uint64_t user_addr; };
struct io_uring_params {
    uint32_t sq_entries, cq_entries, flags, sq_thread_cpu, sq_thread_idle, features, wq_fd, resv[3];
    struct io_sqring_offsets sq_off; struct io_cqring_offsets cq_off;
};
#define IORING_SETUP_SQE128 (1u << 10)
#define IORING_SETUP_CQE32 (1u << 11)
#define IORING_OFF_SQ_RING 0ull
#define IORING_OFF_CQ_RING 0x8000000ull
#define IORING_OFF_SQES 0x10000000ull
#define IORING_FEAT_SINGLE_MMAP (1u << 0)
#define IORING_FEAT_NODROP (1u << 1)
#define IORING_FEAT_RW_CUR_POS (1u << 3)
#define IORING_FSYNC_DATASYNC (1u << 0)
#define IORING_REGISTER_EVENTFD 4
#define IORING_ENTER_GETEVENTS (1u << 0)
#define IORING_OP_NOP 0
#define IORING_OP_FSYNC 3
#define IORING_OP_READ 22
#define IORING_OP_WRITE 23
#define IORING_OP_URING_CMD 46
#define IORING_URING_CMD_FIXED (1u << 0)
