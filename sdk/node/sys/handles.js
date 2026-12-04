// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The handle table of the Node leaves (sdk/node/sys/*.js): one table for all of them, so a handle reads the same way in each
// leaf. A handle is a number; its entry holds the Node object it stands for and its kind. The kinds are numbered here, once,
// so no two leaves can use one number for two kinds of object. A handle that is closed, or of a kind the call does not take,
// is a fault (14) in the leaf that asks for it.

// The kinds of the system leaf: a standard descriptor (0..2), a granted directory, a file, a directory listing, a listener,
// a connection, a ready set and its channel streams.
export const SYSTEM = 1;
export const STANDARD = 2;
export const DIRECTORY = 3;
export const FILE = 4;
export const ENTRIES = 5;
export const LISTENER = 6;
export const TCP = 7;
export const READY = 8;
export const CHANNEL = 9;
// The kinds of the other leaves: a crypto object, a SQLite database and a prepared statement, TLS credentials.
export const CRYPTO = 10;
export const DATABASE = 11;
export const STATEMENT = 12;
export const CREDENTIALS = 13;

const KIND = [
    "", "system", "standard", "directory", "file", "entries", "listener", "connection", "ready", "channel",
    "crypto object", "sqlite database", "sqlite statement", "TLS credentials",
];

export const handles = new Map();
let nextHandle = 1;

export function openHandle(kind, data) {
    const id = nextHandle++;
    handles.set(id, { kind, id, error: 0, ...data });
    return id;
}
export function handleOf(handle, ...kinds) {
    const entry = handles.get(handle);
    if (entry === undefined || !kinds.includes(entry.kind)) {
        throw new Error(`fault 14: handle ${handle} is closed or not a ${kinds.map((k) => KIND[k]).join(" or ")}`);
    }
    return entry;
}
/** Returns a Proxy whose properties are throwing stub functions for unsupported Node sys exports. */
export const stub = (prefix) => new Proxy({}, {
    get: (_, name) => () => { throw new Error(`${prefix}: ${String(name)}`); },
});
