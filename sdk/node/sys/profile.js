// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Node leaf of the profile sys module (sdk/sys/profile.giz). A Node run is never profiled by `giz profile`, so the
// natives answer as the runtime does when nothing records: flags 0, ids 0, no span, and each write does nothing.
// now() is the monotonic clock in nanoseconds, as on the giz runtime.

export function gizlang_profile_phase(name) { return 0; }
export function gizlang_profile_label(at, n, name) { return 0; }
export function gizlang_profile_guest(vm, links, depth, room, exits, callee, info, kind, doubles) { return 0; }
export function gizlang_profile_flags() { return 0; }
export function gizlang_profile_next() { return 0; }
export function gizlang_profile_now() { return Number(process.hrtime.bigint()); }
export function gizlang_profile_current() { return 0; }
export function gizlang_profile_enter(span) { return 0; }
export function gizlang_profile_instance() { return 0; }
export function gizlang_profile_emit(kind, start, end, span, parent, resource, bytes, code, a, b, text) { return 0; }
