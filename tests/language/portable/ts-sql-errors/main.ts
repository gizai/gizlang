// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A function that throws an Error may also call one that fails with another type (a SQL error), which its caller
// catches as an Error. The SQL calls are awaited: on Node and Bun they give a Promise, and here `await` of a value that
// is not a Promise is that value, as in TypeScript.
import { open } from "gizlang/sql";

async function count(table: string): Promise<number> {
    if (table === "") { throw new Error("no table"); }
    const db = await open(":memory:");
    const answer = await db.query(`select count(*) from ${table}`, []);
    return answer.rows.length;
}

try { await count(""); } catch (error) { console.log(error instanceof Error, error.message); }
try { await count("missing"); } catch (error) { console.log(error instanceof Error, error.message.includes("missing")); }
