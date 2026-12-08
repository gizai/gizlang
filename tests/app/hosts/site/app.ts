// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The site of tests/app/hosts: one page for each part of the language, on every host.
import { app } from "@giz/app";
import { Note } from "./model.ts";

app({ tables: [Note] }).listen(8080);
