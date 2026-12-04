// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of the ODBC sys module (sdk/sys/odbc.giz). Not on node: the ODBC driver manager is a C library, and node:*
// has no equivalent. A Node app reaches PostgreSQL and SQLite through gizlang/sql instead.

import { stub } from "./handles.js";

export const { connect, run, begin, end, close } = stub("not on node: odbc");
