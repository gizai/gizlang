// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of the ODBC sys module (sdk/sys/odbc.giz). Not on node: the ODBC driver manager is a C library, and node:*
// has no equivalent. A Node app reaches PostgreSQL and SQLite through gizlang/sql instead.

export function connect(connectionString) { throw new Error("not on node: odbc connect"); }
export function run(connection, sql, params) { throw new Error("not on node: odbc run"); }
export function begin(connection) { throw new Error("not on node: odbc begin"); }
export function end(connection, commit) { throw new Error("not on node: odbc end"); }
export function close(connection) { throw new Error("not on node: odbc close"); }
