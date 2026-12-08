// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { schema, key, text, number } from "@giz/app";

export type Note = { id: string; title: string; stars: number };
export const Note = schema<Note>("notes", { id: key(), title: text({ min: 1, max: 20 }), stars: number({ min: 0, max: 5 }) });
