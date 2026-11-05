// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Node leaf of the live sys module (sdk/core/sys/live.giz). `giz live` is the giz runtime's hot reload, so outside a live
// host the natives answer what the module documents for that case: generation 0, no rejected generation, no build error.
// changed() waits for a revision a plain Node run never has (its revision is 0): it returns at once when SEEN is not 0 or
// MILLISECONDS is 0, after MILLISECONDS otherwise, and never when negative (no limit: the task parks).


export function gizlang_live_number() { return 0; }
export function gizlang_live_reject() { return 0; }
export function gizlang_live_build_error() { return ""; }
export function gizlang_live_wait(seen, milliseconds) {
    if (seen !== 0 || milliseconds === 0) { return Promise.resolve(0); }
    if (milliseconds < 0) { return new Promise(() => {}); }
    return new Promise((resolve) => setTimeout(() => resolve(0), milliseconds));
}

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.

