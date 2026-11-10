// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// TypeScript on the Gizlang VM: Node's modules work, with no Node.js installed.
import { createHash } from "node:crypto";

export function area(size: number): number { return size * size; }
export function digest(text: string): string { return createHash("sha256").update(text).digest("hex").slice(0, 16); }
