// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { schema, key, text, flag } from "@giz/app";

/** A thing to do. The key is made when the row is added and sorts by time. */
export type Todo = { id: string; text: string; done: boolean };
export const Todo = schema<Todo>("todos", { id: key(), text: text({ min: 1, max: 80 }), done: flag() });
