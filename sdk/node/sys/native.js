// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of sdk/sys/native.vok: native code has no meaning on Node, so each call throws.

function absent(name) { return () => { throw new Error(`not on node: ${name}`); }; }
export const vok_native_open = absent("vok_native_open");
export const vok_native_symbol = absent("vok_native_symbol");
export const vok_native_run_plugin = absent("vok_native_run_plugin");
export const vok_native_error = absent("vok_native_error");
export const vok_native_call = absent("vok_native_call");
export const vok_native_syscall = absent("vok_native_syscall");
export const vok_native_allocate = absent("vok_native_allocate");
export const vok_native_free = absent("vok_native_free");
export const vok_native_read = absent("vok_native_read");
export const vok_native_write = absent("vok_native_write");
export const vok_native_copy = absent("vok_native_copy");
export const vok_native_flush = absent("vok_native_flush");
export const vok_native_reserve = absent("vok_native_reserve");
export const vok_native_unreserve = absent("vok_native_unreserve");
export const vok_native_discard = absent("vok_native_discard");
export const vok_native_code_memory = absent("vok_native_code_memory");
export const vok_native_write_f32 = absent("vok_native_write_f32");
export const vok_native_read_f32 = absent("vok_native_read_f32");
export const vok_native_parallel = absent("vok_native_parallel");
export const vok_native_own = absent("vok_native_own");
export const vok_native_queue = absent("vok_native_queue");
export const vok_native_drain = absent("vok_native_drain");
export const vok_native_callback = absent("vok_native_callback");
export const vok_native_uncallback = absent("vok_native_uncallback");
export const vok_native_records = absent("vok_native_records");
export const vok_native_recorded = absent("vok_native_recorded");
export const vok_native_unrecord = absent("vok_native_unrecord");
export const memcpy = absent("memcpy");
export const memmove = absent("memmove");
