// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of sdk/sys/native.giz: native code has no meaning on Node, so each call throws.

function absent(name) { return () => { throw new Error(`not on node: ${name}`); }; }
export const gizlang_native_open = absent("gizlang_native_open");
export const gizlang_native_symbol = absent("gizlang_native_symbol");
export const gizlang_native_run_plugin = absent("gizlang_native_run_plugin");
export const gizlang_native_error = absent("gizlang_native_error");
export const gizlang_native_call = absent("gizlang_native_call");
export const gizlang_native_syscall = absent("gizlang_native_syscall");
export const gizlang_native_allocate = absent("gizlang_native_allocate");
export const gizlang_native_free = absent("gizlang_native_free");
export const gizlang_native_read = absent("gizlang_native_read");
export const gizlang_native_write = absent("gizlang_native_write");
export const gizlang_native_copy = absent("gizlang_native_copy");
export const gizlang_native_flush = absent("gizlang_native_flush");
export const gizlang_native_reserve = absent("gizlang_native_reserve");
export const gizlang_native_unreserve = absent("gizlang_native_unreserve");
export const gizlang_native_discard = absent("gizlang_native_discard");
export const gizlang_native_code_memory = absent("gizlang_native_code_memory");
export const gizlang_native_write_f32 = absent("gizlang_native_write_f32");
export const gizlang_native_read_f32 = absent("gizlang_native_read_f32");
export const gizlang_native_parallel = absent("gizlang_native_parallel");
export const gizlang_native_own = absent("gizlang_native_own");
export const gizlang_native_queue = absent("gizlang_native_queue");
export const gizlang_native_drain = absent("gizlang_native_drain");
export const gizlang_native_callback = absent("gizlang_native_callback");
export const gizlang_native_uncallback = absent("gizlang_native_uncallback");
export const gizlang_native_records = absent("gizlang_native_records");
export const gizlang_native_recorded = absent("gizlang_native_recorded");
export const gizlang_native_unrecord = absent("gizlang_native_unrecord");
export const memcpy = absent("memcpy");
export const memmove = absent("memmove");
