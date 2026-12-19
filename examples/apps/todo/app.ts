// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A live todo app over a typed table: the page reads and writes Todo rows, the form checks the table's rules, and every
// open tab shows a change by itself. Run it with `vok live app.ts` (or `node app.ts` / `bun app.ts`), then open
// http://127.0.0.1:8080 (PORT chooses another port). The todos live in SQLite, in data/app.db; DATABASE_URL names
// another database.
import { app } from "@vok/app";
import { Todo } from "./model.ts";

app({ tables: [Todo] }).listen(8080);
