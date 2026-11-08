// The SQLite leaf of the sys module gizlang/sys/sqlite (sdk/sys/sqlite.giz): node:sqlite on Node and Deno, bun:sqlite on Bun. The
// runtime is picked once, at load. Every export is the libsqlite3 call of the same name; SQL is read here only for the parameter
// numbering and for the empty-statement test. A handle is an entry of the shared table (handles.js): finalize and close delete
// the entry, so the table never grows with the program's uses.
import { handles, openHandle, handleOf, DATABASE, STATEMENT } from "./handles.js";
const sqlite = globalThis.Bun !== undefined ? await import("bun:sqlite") : await import("node:sqlite");
const onBun = globalThis.Bun !== undefined;



// SQLite's parameter numbering, which binding follows: `?NNN` is index NNN and is named "?NNN"; a bare `?` is one past the
// largest index so far and has no name; a named parameter (`$name`, `$1`, `:name`, `@name`) takes the next index at its first
// appearance, and a repeat keeps it. Quoted text, quoted names, brackets and comments hold no parameter. The count is the largest
// index (sqlite3_bind_parameter_count). `named` says a `$`, `:` or `@` parameter appears. The map test checks this against
// EXPLAIN's variable opcodes and against the names Node and Bun bind.
function numbering(sql) {
    const names = new Map();
    const nameOf = [];
    const bare = new Set();
    const semicolons = [];
    let largest = 0;
    let named = false;
    let i = 0;
    const n = sql.length;
    const word = (c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_" || c === "$" || c > "\u007f";
    const name = (index, text) => { if (!names.has(text)) { names.set(text, index); nameOf[index] = text; } };
    while (i < n) {
        const c = sql[i];
        if (c === "'" || c === '"' || c === "`") {
            i += 1;
            while (i < n) { if (sql[i] === c) { if (sql[i + 1] === c) { i += 2; continue; } break; } i += 1; }
            i += 1;
        } else if (c === "[") {
            const end = sql.indexOf("]", i);
            i = end < 0 ? n : end + 1;
        } else if (c === "-" && sql[i + 1] === "-") {
            const end = sql.indexOf("\n", i);
            i = end < 0 ? n : end + 1;
        } else if (c === "/" && sql[i + 1] === "*") {
            const end = sql.indexOf("*/", i + 2);
            i = end < 0 ? n : end + 2;
        } else if (c === "?") {
            let j = i + 1;
            while (j < n && sql[j] >= "0" && sql[j] <= "9") { j += 1; }
            if (j > i + 1) {
                const index = Number(sql.slice(i + 1, j));
                if (index > largest) { largest = index; }
                name(index, sql.slice(i, j));
            } else {
                largest += 1;
                bare.add(largest);
            }
            i = j;
        } else if (c === "$" || c === ":" || c === "@") {
            let j = i + 1;
            while (j < n && word(sql[j])) { j += 1; }
            if (j > i + 1) {
                named = true;
                if (!names.has(sql.slice(i, j))) { largest += 1; name(largest, sql.slice(i, j)); }
            }
            i = j;
        } else if (word(c)) {
            i += 1;
            while (i < n && word(sql[i])) { i += 1; }
        } else {
            if (c === ";") { semicolons.push(i); }
            i += 1;
        }
    }
    return { count: largest, names, nameOf, named, bare, semicolons };
}

// The end (an index into sql) of the first statement, for Bun, whose statement text is the expanded SQL (parameters as NULL).
// The candidates are the top-level ; of numbering, so a ; in a comment, a string or a bracketed name is not one. A prefix that
// prepares is a statement: a trigger body's ; does not prepare, its END ; does. No candidate: the whole text is the statement.
function firstStatementEnd(db, sql, semicolons) {
    for (const at of semicolons) {
        let probe;
        try { probe = db.prepare(sql.slice(0, at + 1)); } catch (error) { continue; }
        probe.finalize();
        return at + 1;
    }
    return sql.length;
}

// Whether sql holds a statement. Text of blanks, comments and semicolons only is no statement: sqlite3_prepare_v2 gives a NULL
// statement, and query returns no rows. Node and Bun differ here (Bun throws), so this is decided before preparing.
function hasStatement(sql) {
    let i = 0;
    while (i < sql.length) {
        const c = sql[i];
        if (c === "-" && sql[i + 1] === "-") {
            const end = sql.indexOf("\n", i);
            if (end < 0) { return false; }
            i = end + 1;
        } else if (c === "/" && sql[i + 1] === "*") {
            const end = sql.indexOf("*/", i + 2);
            if (end < 0) { return false; }
            i = end + 2;
        } else if (" \t\n\r\f\v;".includes(c)) {
            i += 1;
        } else {
            return true;
        }
    }
    return false;
}

// An error as the Fault of the sys module: SQLite's extended code and its message (sqlite3_errmsg has the same text).
function fault(error) {
    const code = typeof error.errcode === "number" ? error.errcode : typeof error.errno === "number" ? error.errno : 1;
    return { code, message: error.message };
}
function databaseOf(handle) {
    return handleOf(handle, DATABASE);
}
function statementOf(handle) {
    return handleOf(handle, STATEMENT);
}
// The text of a REAL, as SQLite writes it (15 significant digits, "2.0" for two): SQLite's own conversion, not a JS formatter.
function realText(entry, value) {
    if (entry.realText === undefined) { entry.realText = entry.db.prepare("SELECT CAST(CAST(? AS REAL) AS TEXT) AS t"); }
    return entry.realText.get(value).t;
}

export function open(path) {
    try {
        const db = onBun ? new sqlite.Database(path) : new sqlite.DatabaseSync(path);
        return openHandle(DATABASE, { db, realText: undefined, changes: undefined, prepared: new Map() });
    } catch (error) { throw fault(error); }
}
export function close(database) {
    const entry = databaseOf(database);
    handles.delete(database);
    try { entry.db.close(); return true; } catch { return false; }
}
export function exec(database, sql) {
    const entry = databaseOf(database);
    // A script may change the schema, and with it the columns a kept statement names: they are compiled again.
    entry.prepared.clear();
    try { entry.db.exec(sql); } catch (error) { throw fault(error); }
}
// The first statement of sql, or 0 when sql has none. The statement keeps sql as its text (sqlite3_sql), and its names
// come from numbering(sql).
export function prepare(database, sql) {
    const entry = databaseOf(database);
    const { statement, shape, columns } = entry.prepared.get(sql) ?? compiled(entry, sql);
    if (statement === undefined) { return 0; }
    const { count, names, nameOf, named, bare } = shape;
    return openHandle(STATEMENT, {
        statement, db: entry.db, sql, count, names, nameOf, named, bare, columns,
        values: new Array(count).fill(undefined), rows: null, cursor: 0,
    });
}
// A statement compiled once for each text of a database and kept (at most PREPARED texts, the oldest out first): a server
// prepares the same few texts on each request, and compiling one cost more than running it. Handles share it, since each
// step fetches all its rows at once into its own handle.
const PREPARED = 256;
function compiled(entry, sql) {
    if (!hasStatement(sql)) { return { statement: undefined }; }
    const shape = numbering(sql);
    let statement;
    try { statement = entry.db.prepare(sql); } catch (error) { throw fault(error); }
    // The runtime prepares the first statement only; the rest must hold no statement (C checks the same). Node and Deno give
    // the first statement's text; Bun's end is found from the text (firstStatementEnd).
    let end;
    if (onBun) { end = firstStatementEnd(entry.db, sql, shape.semicolons); } else {
        const first = statement.sourceSQL;
        if (sql.slice(0, first.length) !== first) { throw { code: 0, message: "one statement per call" }; }
        end = first.length;
    }
    if (hasStatement(sql.slice(end))) { throw { code: 0, message: "one statement per call" }; }
    // Bun: a method, not a property; INTEGER comes back as a BigInt only after this call.
    if (onBun) { statement.safeIntegers(true); } else { statement.setReturnArrays(true); statement.setReadBigInts(true); }
    const columns = onBun ? statement.columnNames : statement.columns().map((c) => c.name);
    const made = { statement, shape, columns };
    if (entry.prepared.size >= PREPARED) { entry.prepared.delete(entry.prepared.keys().next().value); }
    entry.prepared.set(sql, made);
    return made;
}
// The kept statement stays for the next prepare of its text; the database frees it when it closes.
export function finalize(statement) {
    handles.delete(statement);
}
// The rows are fetched when the first step runs (every SQLite side effect happens then, as in the C path); a step moves the cursor.
export function reset(statement) {
    const entry = statementOf(statement);
    entry.rows = null;
    entry.cursor = 0;
}
export function clearBindings(statement) {
    const entry = statementOf(statement);
    entry.values = new Array(entry.count).fill(undefined);
}
export function sql(statement) {
    return statementOf(statement).sql;
}
export function parameterCount(statement) {
    return statementOf(statement).count;
}
export function parameterName(statement, index) {
    return statementOf(statement).nameOf[index] ?? "";
}
function checkIndex(entry, index) {
    if (index < 1 || index > entry.count) { throw { code: 25, message: "column index out of range" }; }
}
export function bindText(statement, index, text) {
    const entry = statementOf(statement);
    checkIndex(entry, index);
    entry.values[index - 1] = text;
}
export function bindNull(statement, index) {
    const entry = statementOf(statement);
    checkIndex(entry, index);
    entry.values[index - 1] = null;
}
// The bound values as the runtime takes them. A statement with a named parameter binds by name, one key per named index,
// because the runtimes resolve names with SQLite. An index no token refers to (a gap left by ?NNN) has no effect on the statement,
// so its value is not bound. A bare ? beside named parameters has no name to bind by, and is refused here though C supports it.
// A statement of only ? and ?NNN parameters binds by position: argument i is index i+1, SQLite's own rule for the indexes.
function bindingOf(entry) {
    const values = entry.values.map((value) => (value === undefined ? null : value));
    if (!entry.named) { return { args: values }; }
    const object = {};
    for (let index = 1; index <= entry.count; index += 1) {
        const name = entry.nameOf[index];
        if (name !== undefined) { object[name] = values[index - 1]; }
        else if (entry.bare.has(index)) { throw { code: 1, message: "not yet on node: a bare ? beside named parameters" }; }
    }
    return { args: [object] };
}
function rowsOf(entry) {
    const { args } = bindingOf(entry);
    try {
        // Bun returns null for a statement with no rows (CREATE, INSERT); Node returns [] for it.
        const rows = onBun ? entry.statement.values(...args) : entry.statement.all(...args);
        return rows ?? [];
    } catch (error) { throw fault(error); }
}
export function step(statement) {
    const entry = statementOf(statement);
    if (entry.rows === null) { entry.rows = rowsOf(entry); entry.cursor = 0; }
    if (entry.cursor < entry.rows.length) { entry.cursor += 1; return true; }
    return false;
}
export function columnCount(statement) {
    return statementOf(statement).columns.length;
}
export function columnName(statement, index) {
    return statementOf(statement).columns[index];
}
function cellOf(entry, index) {
    if (entry.cursor === 0) { throw new Error("fault 14: no current row"); }
    return entry.rows[entry.cursor - 1][index];
}
// SQLite's type codes: 1 integer (a BigInt here, the readBigInts path), 2 real (a number), 3 text, 4 blob, 5 null.
export function columnKind(statement, index) {
    const value = cellOf(statementOf(statement), index);
    if (value === null || value === undefined) { return 5; }
    if (typeof value === "bigint") { return 1; }
    if (typeof value === "number") { return 2; }
    if (typeof value === "string") { return 3; }
    return 4;
}
export function columnText(statement, index) {
    const entry = statementOf(statement);
    const value = cellOf(entry, index);
    if (typeof value === "string") { return value; }
    if (typeof value === "bigint") { return value.toString(); }
    if (typeof value === "number") { return realText(entry, value); }
    throw new Error("not yet on node: text of a blob column");
}
export function columnBytes(statement, index) {
    const entry = statementOf(statement);
    const value = cellOf(entry, index);
    if (value instanceof Uint8Array) { return new Uint8Array(value); }
    return new TextEncoder().encode(columnText(statement, index));
}
export function changes(database) {
    const entry = databaseOf(database);
    if (entry.changes === undefined) { entry.changes = entry.db.prepare("SELECT changes() AS n"); }
    return entry.changes.get().n;
}
export function autocommit(database) {
    const { db } = databaseOf(database);
    return onBun ? !db.inTransaction : !db.isTransaction;
}

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.

