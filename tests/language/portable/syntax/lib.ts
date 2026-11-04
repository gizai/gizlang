// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

export type Shape = { kind: "square" | "circle"; size: number; };
export function area(s: Shape): number { return s.kind === "square" ? s.size * s.size : 3 * s.size * s.size; }
