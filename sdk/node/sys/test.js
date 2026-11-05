// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of sdk/core/sys/test.giz: the test natives of gizlang/test on node:test. A test fails by its thrown error,
// as node:test reports it; a soft failure is said and ends the process failed.

import { strict as assert } from "node:assert";

/** Fails the running test with MESSAGE. */
export function gizlang_test_failed(message) { assert.fail(message); }

/** A test's mark (1 skip, 2 todo, 3 expected to fail) is node:test's option where the test is made, not a call in its
 * body, so the mark here does nothing. */
export function gizlang_test_mark(kind, limitMs) { return 0; }

/** A soft failure: said now, and the process ends failed. */
export function gizlang_test_soft_failed(message) { process.exitCode = 1; console.error(message); return 0; }

/** Snapshots are kept by the native runner (`giz test -u`); Node does not compare them. */
export function gizlang_test_snapshot(hint, value) { return 0; }
