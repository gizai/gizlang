// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A .ts file keeps TypeScript's names and errors: a class may be named View, and a function that throws an Error may
// also call one that fails with another type (a SQL error), which its caller catches as an Error. A Record takes a
// computed key.
import { open } from "gizlang/sql";

class View<T> {
    rows: T[];
    constructor(rows: T[]) { this.rows = rows; }
}

function count(table: string): number {
    if (table === "") { throw new Error("no table"); }
    const db = open(":memory:");
    return db.query(`select count(*) from ${table}`, []).rows.length;
}

const view = new View<{ id: string }>([{ id: "a" }]);
console.log(view.rows[0].id);
try { count(""); } catch (error) { console.log(error instanceof Error, error.message); }
try { count("missing"); } catch (error) { console.log(error instanceof Error, error.message.includes("missing")); }
const scores: Record<string, number> = { [view.rows[0].id]: 2, b: 3 };
for (const [name, score] of Object.entries(scores)) { console.log(name, score); }
// A constructor parameter named as a field is a parameter unless a modifier makes it a property.
class Named {
    name: string;
    shown = 0;
    constructor(name: string) { this.name = name.toUpperCase(); }
}
console.log(new Named("ada").name);
// Any arrow is a function that may throw.
function guarded(work: () => Throws<void, Error>): string {
    try { work(); } catch (error) { return error.message; }
    return "ran";
}
console.log(guarded(() => {}), guarded(() => { throw new Error("refused"); }));
