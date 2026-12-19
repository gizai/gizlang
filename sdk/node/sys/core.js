// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of sdk/sys/core.vok. The native runtime calls its module-initializer hook here only when a host sets one
// (runtime/fault.vok); a Node program has none, so the step makes nothing and the answer is 0.
export function vok_module_making(step) { return 0; }
/** sdk/sys/core.vok JAVASCRIPT: this host is JavaScript. */
export const JAVASCRIPT = true;
