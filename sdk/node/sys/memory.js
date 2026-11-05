// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of the memory sys module (sdk/core/sys/memory.giz). Not on node: the process heap census, the collector and the
// memory limits belong to the giz runtime and the embedded engine, and node:* has no equivalent. Each throws, so no caller takes a value.
// The resident set is the process's own (process.memoryUsage).


export function gizlang_memory_pin(reference, pinning) { throw new Error("not on node: gizlang_memory_pin"); }
export function gizlang_memory_collections() { throw new Error("not on node: gizlang_memory_collections"); }
export function gizlang_memory_minor_collections() { throw new Error("not on node: gizlang_memory_minor_collections"); }
export function gizlang_memory_region_end() { throw new Error("not on node: gizlang_memory_region_end"); }
export function gizlang_memory_scope_failed() { throw new Error("not on node: gizlang_memory_scope_failed"); }
export function gizlang_memory_expand(payload) { throw new Error("not on node: gizlang_memory_expand"); }
export function gizlang_memory_census(top) { throw new Error("not on node: gizlang_memory_census"); }
export function gizlang_memory_limit_bytes() { throw new Error("not on node: gizlang_memory_limit_bytes"); }
/** The resident set of the process, as the native runtime reads it. */
export function gizlang_memory_resident_bytes() { return process.memoryUsage.rss(); }
export function gizlang_memory_room_bytes() { throw new Error("not on node: gizlang_memory_room_bytes"); }
export function gizlang_memory_set_essential(on) { throw new Error("not on node: gizlang_memory_set_essential"); }

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.

