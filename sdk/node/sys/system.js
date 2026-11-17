// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of the System primitive (sdk/sys/system.giz). It replaces that module export for export: every export has
// the same name and arity. A handle is a number in this file's table (the root is 1), the C handle of the giz runtime.
// A failure is a negative errno, as Node's err.errno. A closed handle, or one of another kind, throws (fault 14), as the
// runtime does. Natives not yet ported throw "not yet on node: NAME"; io_uring and pageSize throw "not on node: NAME".
// Values: i64 is number, u64 is bigint, bytes is Uint8Array, a record is a plain object (design §2).

import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import util from "node:util";
import net from "node:net";
// The channels of the JavaScript runtime: the one queue that channels have (Lang's runtime.js). Not a copy here.
import * as runtime from "../runtime.js";
// The handle table and the kinds of every Node leaf (handles.js): one table, so a handle reads the same way in each leaf.
import { handles, openHandle, handleOf, SYSTEM, STANDARD, DIRECTORY, FILE, ENTRIES, LISTENER, TCP, READY, CHANNEL } from "./handles.js";

export const TIME_OMIT = 1073741822;
export const DIRENT_UNKNOWN = 0;
export const DIRENT_FILE = 1;
export const DIRENT_DIR = 2;
export const DIRENT_LINK = 3;
export const DIRENT_FIFO = 4;
export const DIRENT_SOCKET = 5;
export const DIRENT_CHAR = 6;
export const DIRENT_BLOCK = 7;

// The bytes a connection reads ahead of its caller; past this its socket pauses until a read takes some.
const READ_AHEAD_MAX = 1 << 20;
// The host name limit of runtime/system.c (DNS_HOST_CAPACITY): a name of 256 bytes or more is refused.
const DNS_HOST_CAPACITY = 256;

// The capability bits and failure codes of runtime/fs.h and runtime/io.h.
const READ = 1;
const WRITE = 2;
const CREATE = 4;
const TRUNCATE = 8;
const APPEND = 16;
const PERMISSION_MASK = 15;
const OPEN_MASK = 31;
const FS_DENIED = -40301;
const FS_PATH = -40302;
const RESOURCE_ARGUMENT = -40101;
const IO_ARGUMENT = -40004;
const PATH_BYTES = 4096;
const NAME_BYTES = 255;
const ENTRIES_MAX = 4096;
const READ_MAX = 1 << 20;
const DIRECTORY_MODE = 0o700;
const MODE_MASK = 0o7777;
const FILE_MODE = 0o600;
const EBADF = -os.constants.errno.EBADF;
const EINVAL = -os.constants.errno.EINVAL;

let rootHandle = 0;
// A failure carrying its errno, as Node reports one (err.errno is negative).
function coded(name) {
    const error = new Error(name);
    error.errno = -os.constants.errno[name];
    return error;
}
// A system error carries its negative errno; anything else is a bug in this leaf and is rethrown.
function failed(error) {
    if (typeof error.errno !== "number") { throw error; }
    return error.errno;
}
// Node's Dirent kinds to the UV_DIRENT values of this primitive (DIRENT_*).
function direntKind(entry) {
    if (entry.isFile()) { return 1; }
    if (entry.isDirectory()) { return 2; }
    if (entry.isSymbolicLink()) { return 3; }
    if (entry.isFIFO()) { return 4; }
    if (entry.isSocket()) { return 5; }
    if (entry.isCharacterDevice()) { return 6; }
    if (entry.isBlockDevice()) { return 7; }
    return 0;
}

// fs.c valid_path: 1 to 4096 bytes, no NUL, and every component a name (not empty, "." or "..").
function validPath(rel) {
    if (rel.length === 0 || new TextEncoder().encode(rel).length > PATH_BYTES || rel.includes("\0")) { return false; }
    return rel.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}
// Limit: unlike openat2 RESOLVE_BENEATH, a local writer can race a rename between this walk and the open; giz stays the confined host.
// Walks REL's directory components from the granted root with lstat: a symlink is ELOOP and a non-directory ENOTDIR, as O_NOFOLLOW gives.
function walk(dir, parts) {
    let current = dir.root;
    for (const part of parts) {
        current += "/" + part;
        const info = fs.lstatSync(current);
        if (info.isSymbolicLink()) { throw coded("ELOOP"); }
        if (!info.isDirectory()) { throw coded("ENOTDIR"); }
    }
    return current;
}
// The directory holding the entry named by REL, and the entry's name.
function parentOf(dir, rel) {
    const parts = rel.split("/");
    const name = parts.pop();
    return { parent: walk(dir, parts), name };
}
// The entry named by REL was the one the walk named: a rename between the walk and the open fails here.
function openedAs(fd, full) {
    const opened = fs.fstatSync(fd);
    const named = fs.lstatSync(full);
    return opened.dev === named.dev && opened.ino === named.ino;
}
// fs.c permissions_valid: some permission bit; CREATE and TRUNCATE only with WRITE.
function permissionsValid(permissions) {
    return permissions !== 0 && (permissions & ~PERMISSION_MASK) === 0 &&
        (!(permissions & (CREATE | TRUNCATE)) || (permissions & WRITE) !== 0);
}
// fs.c open_valid: only the open bits, a valid permission set, and APPEND only with WRITE.
function openValid(permissions) {
    const authority = permissions & PERMISSION_MASK;
    return (permissions & ~OPEN_MASK) === 0 && permissionsValid(authority) &&
        (!(permissions & APPEND) || (authority & WRITE) !== 0);
}
// fs.c open_flags.
function openFlags(permissions) {
    const c = fs.constants;
    let flags = c.O_RDONLY;
    if (permissions & WRITE) { flags = permissions & READ ? c.O_RDWR : c.O_WRONLY; }
    if (permissions & CREATE) { flags |= c.O_CREAT; }
    if (permissions & TRUNCATE) { flags |= c.O_TRUNC; }
    if (permissions & APPEND) { flags |= c.O_APPEND; }
    return flags | c.O_NOFOLLOW;
}
const hasPermission = (dir, permission) => (dir.permissions & permission) === permission;

// The implemented natives. Each one answers as its runtime/system.c function does on the same arguments.
export function gizlang_system_ambient() {
    if (rootHandle === 0) { rootHandle = openHandle(SYSTEM, {}); }
    return rootHandle;
}
export function gizlang_system_standard(system, fd) {
    handleOf(system, SYSTEM);
    if (fd < 0 || fd > 2) { return EINVAL; }
    try { fs.fstatSync(fd); } catch (error) { return failed(error); }
    return openHandle(STANDARD, { fd, permissions: fd === 0 ? READ : WRITE });
}
// Writes DATA at the stream's cursor. A standard descriptor takes its bytes through process.stdout/stderr, so a write
// waits for the stream to take them (no busy loop), and it keeps the order of console output. Stdin is read-only.
export async function gizlang_system_write(stream, data) {
    const entry = handleOf(stream, STANDARD, FILE, TCP);
    if (entry.kind === STANDARD && entry.fd === 0) { return EBADF; }
    if (data.length === 0) { return 0; }
    if (entry.kind === TCP) {
        return new Promise((resolve) => {
            entry.socket.write(data, (error) => {
                if (error) { entry.error = errnoOf(error); }
                resolve(error ? entry.error : data.length);
            });
        });
    }
    if (entry.kind === FILE) {
        try {
            let done = 0;
            while (done < data.length) {
                const n = fs.writeSync(entry.fd, data, done, data.length - done, entry.offset);
                done += n;
                entry.offset += n;
            }
            return done;
        } catch (error) { entry.error = failed(error); return entry.error; }
    }
    const out = entry.fd === 2 ? process.stderr : process.stdout;
    return new Promise((resolve) => {
        out.write(data, (error) => {
            if (error) {
                entry.error = typeof error.errno === "number" ? error.errno : -os.constants.errno.EIO;
                resolve(entry.error);
            } else {
                resolve(data.length);
            }
        });
    });
}
export function gizlang_system_failure(stream) {
    const entry = handles.get(stream);
    if (!entry) { return 0; }
    const error = entry.error;
    entry.error = 0;
    return error;
}
export function gizlang_system_close(handle) {
    const entry = handles.get(handle);
    if (entry === undefined) { return false; }
    handles.delete(handle);
    // A standard handle is a duplicate in the runtime (fs.c file_grant), so closing it never closes descriptor 0..2.
    if (entry.kind === FILE) { fs.closeSync(entry.fd); }
    if (entry.kind === ENTRIES) { entry.dir.closeSync(); }
    if (entry.kind === TCP) {
        // A read parked on this connection ends with what it has, not a hang; a queued one leaves its set.
        clearTimeout(entry.timer);
        if (entry.queued) { entry.set.queue.splice(entry.set.queue.indexOf(entry), 1); }
        if (entry.set) { entry.set.members--; }
        entry.socket.destroy();
        entry.ended = true;
        entry.armed = false;
        entry.queued = false;
        if (entry.wake) { entry.wake(); }
    }
    if (entry.kind === LISTENER) {
        entry.server.close();
        for (const socket of entry.pending.splice(0)) { socket.destroy(); }
        for (const waiter of entry.waiters.splice(0)) { waiter(-os.constants.errno.ECANCELED); }
        if (entry.intakeFail) { entry.intakeFail(-os.constants.errno.ECANCELED); }
    }
    if (entry.kind === CHANNEL) {
        // The stream leaves its set. A notice still held on the channel finds nothing to report.
        if (entry.queued) { entry.set.queue.splice(entry.set.queue.indexOf(entry), 1); }
        if (entry.set) { entry.set.members--; }
        entry.set = null;
        entry.armed = false;
        entry.queued = false;
    }
    if (entry.kind === READY) { closeReady(entry); }
    return true;
}
export function gizlang_system_time(system) {
    handleOf(system, SYSTEM);
    return Date.now();
}
// A u64 is a number up to 2^53 - 1 and a bigint above it (one form per value, so === holds): a small value is never a bigint.
export function gizlang_system_entropy(system) {
    handleOf(system, SYSTEM);
    const value = crypto.randomBytes(8).readBigUInt64LE(0);
    return value <= 9007199254740991n ? Number(value) : value;
}
// The text a stream layer gives a code. Node has no stream layers, so none does: "".
export function gizlang_system_layer_describe(code) {
    return "";
}
export function gizlang_system_random_bytes(system, count) {
    handleOf(system, SYSTEM);
    if (count < 0) { return { data: new Uint8Array(0), error: EINVAL }; }
    return { data: new Uint8Array(crypto.randomBytes(count)), error: 0 };
}
export function gizlang_system_has_environment(system, name) {
    handleOf(system, SYSTEM);
    return Object.hasOwn(process.env, name);
}
export function gizlang_system_environment(system, name) {
    handleOf(system, SYSTEM);
    return process.env[name] ?? "";
}
// The Linux numbers of the error names libuv knows (runtime/system.c LINUX_*), for a host whose errno differs: a name
// missing here passed its own number through, which reads as another Linux error (macOS ENOTSUP 45 as EL2NSYNC).
const LINUX = { EPERM: 1, ENOENT: 2, ESRCH: 3, EINTR: 4, EIO: 5, ENXIO: 6, E2BIG: 7, ENOEXEC: 8, EBADF: 9, EAGAIN: 11,
    ENOMEM: 12, EACCES: 13, EFAULT: 14, EBUSY: 16, EEXIST: 17, EXDEV: 18, ENODEV: 19, ENOTDIR: 20, EISDIR: 21,
    EINVAL: 22, ENFILE: 23, EMFILE: 24, ENOTTY: 25, ETXTBSY: 26, EFBIG: 27, ENOSPC: 28, ESPIPE: 29, EROFS: 30,
    EMLINK: 31, EPIPE: 32, ERANGE: 34, ENAMETOOLONG: 36, ENOSYS: 38, ENOTEMPTY: 39, ELOOP: 40, ENODATA: 61,
    EPROTO: 71, EOVERFLOW: 75, EILSEQ: 84, ENOTSOCK: 88, EDESTADDRREQ: 89, EMSGSIZE: 90, EPROTOTYPE: 91,
    ENOPROTOOPT: 92, EPROTONOSUPPORT: 93, ESOCKTNOSUPPORT: 94, ENOTSUP: 95, EOPNOTSUPP: 95, EAFNOSUPPORT: 97,
    EADDRINUSE: 98, EADDRNOTAVAIL: 99, ENETDOWN: 100, ENETUNREACH: 101, ECONNABORTED: 103, ECONNRESET: 104,
    ENOBUFS: 105, EISCONN: 106, ENOTCONN: 107, ESHUTDOWN: 108, ETIMEDOUT: 110, ECONNREFUSED: 111, EHOSTDOWN: 112,
    EHOSTUNREACH: 113, EALREADY: 114, ESTALE: 116, ECANCELED: 125 };
export function gizlang_error_portable(code) {
    if (process.platform === "linux" || code >= 0) { return code; }
    let name = "";
    try { name = util.getSystemErrorName(code); } catch { return code; }
    return LINUX[name] !== undefined ? -LINUX[name] : code;
}
export function gizlang_system_exit(system, code) {
    handleOf(system, SYSTEM);
    if (code < 0 || code > 255) { return EINVAL; }
    process.exit(code);
}

// A granted directory: the realpath at grant time, with the permissions the grant holds. Only the root of a directory()
// grant is ambient; every path under it is confined by validPath and walk.
export function gizlang_system_directory(system, path) {
    handleOf(system, SYSTEM);
    if (path === "") { return EINVAL; }
    try {
        const root = fs.realpathSync(path);
        if (!fs.statSync(root).isDirectory()) { return -os.constants.errno.ENOTDIR; }
        if (root === "/proc" || root.startsWith("/proc/")) { return FS_DENIED; }
        return openHandle(DIRECTORY, { root, permissions: READ | WRITE | CREATE | TRUNCATE });
    } catch (error) { return failed(error); }
}
export function gizlang_system_open(dir, path, mode) {
    const directory = handleOf(dir, DIRECTORY);
    if (mode <= 0 || mode > OPEN_MASK) { return FS_PATH; }
    if (!openValid(mode)) { return RESOURCE_ARGUMENT; }
    if (!validPath(path)) { return FS_PATH; }
    const authority = mode & PERMISSION_MASK;
    if ((directory.permissions & authority) !== authority) { return FS_DENIED; }
    try {
        const { parent, name } = parentOf(directory, path);
        const full = parent + "/" + name;
        const fd = fs.openSync(full, openFlags(mode), FILE_MODE);
        if (!openedAs(fd, full)) {
            fs.closeSync(fd);
            return FS_DENIED;
        }
        return openHandle(FILE, { fd, offset: 0, permissions: mode & PERMISSION_MASK });
    } catch (error) { return failed(error); }
}
// A delegated subdirectory (fs.c sub): its own grant, with the parent's permissions, that outlives the parent's handle.
export function gizlang_system_sub(dir, path) {
    const directory = handleOf(dir, DIRECTORY);
    if (path !== "" && !validPath(path)) { return FS_PATH; }
    try {
        const root = path === "" ? directory.root : walk(directory, path.split("/"));
        return openHandle(DIRECTORY, { root, permissions: directory.permissions });
    } catch (error) { return failed(error); }
}
export function gizlang_system_entries(dir, path) {
    const directory = handleOf(dir, DIRECTORY);
    if (path !== "" && !validPath(path)) { return FS_PATH; }
    if (!hasPermission(directory, READ)) { return FS_DENIED; }
    try {
        const target = path === "" ? directory.root : walk(directory, path.split("/"));
        return openHandle(ENTRIES, { dir: fs.opendirSync(target) });
    } catch (error) { return failed(error); }
}
// The next names of a listing, joined by "/", in the order the directory gives them (no sort, as readdir).
export function gizlang_system_entries_read(cursor, limit) {
    const entries = handleOf(cursor, ENTRIES);
    entries.error = 0;
    if (limit < 1 || limit > ENTRIES_MAX) {
        entries.error = EINVAL;
        return new Uint8Array(0);
    }
    const names = [];
    try {
        while (names.length < limit) {
            const entry = entries.dir.readSync();
            if (entry === null) { break; }
            if (entry.name === "." || entry.name === "..") { continue; }
            if (new TextEncoder().encode(entry.name).length > NAME_BYTES) {
                entries.error = FS_PATH;
                break;
            }
            names.push(entry.name);
        }
    } catch (error) {
        entries.error = failed(error);
    }
    return entries.error ? new Uint8Array(0) : new TextEncoder().encode(names.join("/"));
}
export function gizlang_system_touch(dir, path) {
    const directory = handleOf(dir, DIRECTORY);
    if (!validPath(path)) { return FS_PATH; }
    if (!hasPermission(directory, WRITE)) { return FS_DENIED; }
    try {
        const { parent, name } = parentOf(directory, path);
        const now = new Date();
        fs.lutimesSync(parent + "/" + name, now, now);
        return 0;
    } catch (error) { return failed(error); }
}
export function gizlang_system_make(dir, path) {
    const directory = handleOf(dir, DIRECTORY);
    if (!validPath(path)) { return FS_PATH; }
    if (!hasPermission(directory, CREATE)) { return FS_DENIED; }
    try {
        const { parent, name } = parentOf(directory, path);
        fs.mkdirSync(parent + "/" + name, DIRECTORY_MODE);
        return 0;
    } catch (error) { return failed(error); }
}
// A file is unlinked; a directory is removed, when it is empty (unlinkat's AT_REMOVEDIR, as fs.c remove_entry).
export function gizlang_system_remove(dir, path) {
    const directory = handleOf(dir, DIRECTORY);
    if (!validPath(path)) { return FS_PATH; }
    if (!hasPermission(directory, WRITE)) { return FS_DENIED; }
    try {
        const { parent, name } = parentOf(directory, path);
        const full = parent + "/" + name;
        try {
            fs.unlinkSync(full);
        } catch (error) {
            if (error.code !== "EISDIR" && error.code !== "EPERM") { throw error; }
            fs.rmdirSync(full);
        }
        return 0;
    } catch (error) { return failed(error); }
}
export function gizlang_system_real_path(system, path) {
    handleOf(system, SYSTEM);
    if (path === "") { return { path: "", error: EINVAL }; }
    try {
        const resolved = fs.realpathSync(path);
        if (new TextEncoder().encode(resolved).length >= PATH_BYTES) { return { path: "", error: -os.constants.errno.ENAMETOOLONG }; }
        return { path: resolved, error: 0 };
    } catch (error) { return { path: "", error: failed(error) }; }
}
// Bytes from the cursor (a file or a standard descriptor), up to LIMIT; an empty result is the end. A connection's failure
// is set before the read by its events (a timeout of the set, a socket error), so a read keeps it for failure() to report.
export async function gizlang_system_read(stream, limit) {
    const entry = handleOf(stream, STANDARD, FILE, TCP);
    if (entry.kind !== TCP) { entry.error = 0; }
    if (limit <= 0) {
        entry.error = EINVAL;
        return new Uint8Array(0);
    }
    if (entry.kind === TCP) { return parkRead(entry, limit); }
    const size = Math.min(limit, READ_MAX);
    const buffer = new Uint8Array(size);
    try {
        const n = fs.readSync(entry.fd, buffer, 0, size, entry.kind === FILE ? entry.offset : null);
        if (entry.kind === FILE) { entry.offset += n; }
        return buffer.slice(0, n);
    } catch (error) {
        entry.error = failed(error);
        return new Uint8Array(0);
    }
}
export function gizlang_system_read_at(file, offset, limit) {
    const entry = handleOf(file, FILE);
    entry.error = 0;
    if (offset < 0 || limit <= 0) {
        entry.error = EINVAL;
        return new Uint8Array(0);
    }
    try {
        const size = Math.max(0, Math.min(limit, fs.fstatSync(entry.fd).size - offset));
        const buffer = new Uint8Array(size);
        const n = fs.readSync(entry.fd, buffer, 0, size, offset);
        return n === size ? buffer : buffer.slice(0, n);
    } catch (error) {
        entry.error = failed(error);
        return new Uint8Array(0);
    }
}
// The bytes written at OFFSET (the cursor is not moved): the count, or the error (runtime/system.c write_at).
export function gizlang_system_write_at(file, offset, data) {
    const entry = handleOf(file, FILE);
    if (data.length <= 0) { return 0; }
    if (offset < 0) { return IO_ARGUMENT; }
    try {
        let written = 0;
        while (written < data.length) {
            const n = fs.writeSync(entry.fd, data, written, data.length - written, offset + written);
            if (n === 0) { return -os.constants.errno.EIO; }
            written += n;
        }
        return written;
    } catch (error) { return failed(error); }
}
export function gizlang_system_seek(file, offset) {
    const entry = handleOf(file, FILE);
    if (offset < 0) { return IO_ARGUMENT; }
    entry.offset = offset;
    return 0;
}
export function gizlang_system_truncate(file, length) {
    const entry = handleOf(file, FILE);
    try { fs.ftruncateSync(entry.fd, length); return 0; } catch (error) { return failed(error); }
}
// A file, or a directory (its entries made durable, as fsync of its descriptor).
export function gizlang_system_sync(handle) {
    const entry = handleOf(handle, FILE, DIRECTORY);
    if (entry.kind === FILE) { try { fs.fsyncSync(entry.fd); return 0; } catch (error) { return failed(error); } }
    let fd = -1;
    try { fd = fs.openSync(entry.root, "r"); fs.fsyncSync(fd); return 0; } catch (error) { return failed(error); }
    finally { if (fd >= 0) { fs.closeSync(fd); } }
}

// The errno of a Node error reported by an event or a callback (not thrown): the leaf answers a code, it does not throw.
function errnoOf(error) {
    return typeof error.errno === "number" ? error.errno : -os.constants.errno.EIO;
}
// A connection handle. Its bytes are read ahead as they arrive; past READ_AHEAD_MAX the socket pauses until a read takes some.
// upgrade(make) replaces the socket with the layer make(raw) builds around it (a TLS layer, sdk/node/sys/tls.js): the handle keeps
// its id, its listeners move to the new socket, and the bytes read ahead go back to the raw socket first, so the layer reads them.
function openConnection(socket) {
    // As the native runtime (io.c): a reply is sent at once, not held for the peer's delayed ACK (Nagle, about 40 ms).
    socket.setNoDelay(true);
    const id = openHandle(TCP, {
        socket, chunks: [], bytes: 0, ended: false, wake: null, active: Date.now(), timeoutMs: 0, readTimer: null,
        set: null, armed: false, queued: false, timer: null, listeners: null, upgrade: null,
    });
    const entry = handles.get(id);
    attachConnection(entry, socket);
    entry.upgrade = (make) => {
        const raw = entry.socket;
        detachConnection(entry);
        raw.pause();
        if (entry.chunks.length > 0) { raw.unshift(Buffer.concat(entry.chunks)); }
        entry.chunks = [];
        entry.bytes = 0;
        const next = make(raw);
        attachConnection(entry, next);
        return next;
    };
    return id;
}
function attachConnection(entry, socket) {
    entry.socket = socket;
    entry.listeners = {
        data: (chunk) => {
            entry.chunks.push(chunk);
            entry.bytes += chunk.length;
            entry.active = Date.now();
            if (entry.bytes >= READ_AHEAD_MAX) { socket.pause(); }
            if (entry.wake) { entry.wake(); }
            pushReady(entry);
        },
        end: () => {
            entry.ended = true;
            if (entry.wake) { entry.wake(); }
            pushReady(entry);
        },
        error: (error) => {
            entry.error = errnoOf(error);
            entry.ended = true;
            if (entry.wake) { entry.wake(); }
            pushReady(entry);
        },
    };
    socket.on("data", entry.listeners.data);
    socket.on("end", entry.listeners.end);
    socket.on("error", entry.listeners.error);
}
function detachConnection(entry) {
    const { socket, listeners } = entry;
    socket.removeListener("data", listeners.data);
    socket.removeListener("end", listeners.end);
    socket.removeListener("error", listeners.error);
    // The layer built around the socket owns its errors now; an error with no listener would end the process.
    socket.on("error", () => {});
}
// The bytes ahead, up to LIMIT, from the connection's chunks. Resumes a paused socket once the reads have taken enough.
function takeAhead(entry, limit) {
    const parts = [];
    let taken = 0;
    while (entry.chunks.length > 0 && taken < limit) {
        const chunk = entry.chunks[0];
        const room = limit - taken;
        if (chunk.length <= room) {
            parts.push(chunk);
            taken += chunk.length;
            entry.chunks.shift();
        } else {
            parts.push(chunk.subarray(0, room));
            entry.chunks[0] = chunk.subarray(room);
            taken += room;
        }
    }
    entry.bytes -= taken;
    entry.active = Date.now();
    if (entry.bytes < READ_AHEAD_MAX && entry.socket.isPaused()) { entry.socket.resume(); }
    return new Uint8Array(Buffer.concat(parts, taken));
}
// A read that waits for bytes, the end or a failure. The socket's own events wake it (no loop); a second read at once is EBUSY.
// timeout(stream, ms) bounds the wait: with no bytes for that long, the read ends with TIMED_OUT.
function parkRead(entry, limit) {
    return new Promise((resolve) => {
        if (entry.wake) {
            entry.error = -os.constants.errno.EBUSY;
            resolve(new Uint8Array(0));
            return;
        }
        const done = (bytes) => {
            entry.wake = null;
            clearTimeout(entry.readTimer);
            entry.readTimer = null;
            resolve(bytes);
        };
        entry.wake = () => {
            if (entry.chunks.length === 0 && !entry.ended) { return; }
            done(entry.chunks.length > 0 ? takeAhead(entry, limit) : new Uint8Array(0));
        };
        if (entry.chunks.length > 0 || entry.ended) {
            entry.wake();
            return;
        }
        if (entry.timeoutMs > 0) {
            entry.readTimer = setTimeout(() => {
                entry.error = -os.constants.errno.ETIMEDOUT;
                done(new Uint8Array(0));
            }, entry.timeoutMs);
            entry.readTimer.unref();
        }
    });
}
// A listener. Connections that arrive before accept are queued; a failed listener fails its waiting accepts with the errno.
// A TCP connection to HOST:PORT, by the system resolver. A refused or unreachable peer answers its errno.
export async function gizlang_system_connect(system, host, port) {
    handleOf(system, SYSTEM);
    if (port < 0 || port > 65535) { return EINVAL; }
    if (host === "" || host.includes("\0") || Buffer.byteLength(host) >= DNS_HOST_CAPACITY) { return EINVAL; }
    return new Promise((resolve) => {
        const socket = net.connect({ host, port });
        const fail = (error) => {
            socket.destroy();
            resolve(errnoOf(error));
        };
        socket.once("error", fail);
        socket.once("connect", () => {
            socket.removeListener("error", fail);
            resolve(openConnection(socket));
        });
    });
}
export async function gizlang_system_listen(system, host, port, shared) {
    handleOf(system, SYSTEM);
    if (port < 0 || port > 65535) { return EINVAL; }
    if (host === "" || host.includes("\0") || Buffer.byteLength(host) >= DNS_HOST_CAPACITY) { return EINVAL; }
    const server = net.createServer();
    return new Promise((resolve) => {
        const fail = (error) => resolve(errnoOf(error));
        server.once("error", fail);
        // Node shares a port (SO_REUSEPORT) only on Linux and FreeBSD and refuses the listen elsewhere (ENOTSUP): a
        // shared listen there is a plain one, the one listener of this single-threaded host.
        const reusePort = shared && (process.platform === "linux" || process.platform === "freebsd");
        server.listen({ host, port, reusePort }, () => {
            server.removeListener("error", fail);
            const id = openHandle(LISTENER, { server, port: server.address().port, pending: [], waiters: [], failure: 0 });
            const entry = handles.get(id);
            server.on("error", (error) => {
                entry.failure = errnoOf(error);
                for (const waiter of entry.waiters.splice(0)) { waiter(entry.failure); }
                if (entry.intakeFail) { entry.intakeFail(entry.failure); }
            });
            server.on("connection", (socket) => {
                socket.on("error", () => socket.destroy());
                if (entry.intake) { entry.intake(socket); return; }
                const waiter = entry.waiters.shift();
                if (waiter) { waiter(openConnection(socket)); } else { entry.pending.push(socket); }
            });
            resolve(id);
        });
    });
}
export function gizlang_system_port(listener) {
    return handleOf(listener, LISTENER).port;
}
// The next connection, or a wait for one. A failed listener answers its errno.
export function gizlang_system_accept(listener) {
    const entry = handleOf(listener, LISTENER);
    if (entry.failure) { return Promise.resolve(entry.failure); }
    if (entry.pending.length > 0) { return Promise.resolve(openConnection(entry.pending.shift())); }
    return new Promise((resolve) => { entry.waiters.push(resolve); });
}
// The write side of a connection ends (a FIN after what was written); its read side stays open.
export function gizlang_system_shutdown(stream) {
    const entry = handleOf(stream, TCP);
    return new Promise((resolve) => {
        entry.socket.end((error) => resolve(error ? errnoOf(error) : 0));
    });
}

// A readiness set (Ready): the connections watched or accepted into it, in the order they became ready, and the tasks
// parked in wait(). A connection leaves the set when wait() gives it to the caller; watch() puts it back.
function openReady(idle) {
    return openHandle(READY, { idle, queue: [], waiters: [], listener: null, failed: 0, members: 0 });
}
// A watched connection is ready once bytes are ahead, or it has ended or timed out: it joins the queue and wakes one waiter.
// A channel member is news once its channel changed (armNotice); a connection is news once bytes are ahead or it ended.
function hasNews(entry) {
    if (entry.kind === CHANNEL) { return entry.news; }
    return entry.chunks.length > 0 || entry.ended;
}
function pushReady(entry) {
    const set = entry.set;
    if (!set || entry.queued || !entry.armed) { return; }
    if (!hasNews(entry)) { return; }
    entry.queued = true;
    set.queue.push(entry);
    const waiter = set.waiters.shift();
    if (waiter) { waiter(takeReady(set)); }
}
// wait() hands over the head of the queue. The connection is then the caller's until it is watched again.
function takeReady(set) {
    const entry = set.queue.shift();
    entry.queued = false;
    entry.armed = false;
    entry.news = false;
    clearTimeout(entry.timer);
    entry.timer = null;
    return entry.id;
}
// Puts a connection in the set, watched: it is reported once when ready, or when it idles past the set's idle time.
function watchEntry(set, entry) {
    if (!entry.set) {
        entry.set = set;
        set.members++;
    }
    entry.armed = true;
    entry.active = Date.now();
    if (entry.kind === CHANNEL) { armNotice(entry); }
    armIdle(entry);
    pushReady(entry);
}
// A channel member holds one notice on its channel at a time (C channel_arm): the next send or close makes it news. A channel
// that does not exist is news at once, as C's gizlang_channel_watch reports it.
function armNotice(entry) {
    if (entry.notice) { return; }
    entry.notice = true;
    const held = runtime.onSend(entry.channel, () => {
        entry.notice = false;
        entry.news = true;
        pushReady(entry);
    });
    if (!held) {
        entry.notice = false;
        entry.news = true;
    }
}
// A watched connection silent for the set's idle time is reported, and its read then ends with TIMED_OUT.
function armIdle(entry) {
    clearTimeout(entry.timer);
    entry.timer = null;
    const limit = entry.set ? entry.set.idle : 0;
    if (!entry.armed || limit <= 0 || entry.kind === CHANNEL) { return; }
    const check = () => {
        entry.timer = null;
        if (!entry.armed) { return; }
        const left = entry.active + limit - Date.now();
        if (left > 0) {
            entry.timer = setTimeout(check, left);
            entry.timer.unref();
            return;
        }
        entry.ended = true;
        entry.error = -os.constants.errno.ETIMEDOUT;
        pushReady(entry);
    };
    entry.timer = setTimeout(check, limit);
    entry.timer.unref();
}
// A set fails when its listener fails or it closes: a wait() that is parked gets the code, and so does every later one.
function failSet(set, errno) {
    set.failed = errno;
    for (const waiter of set.waiters.splice(0)) { waiter(errno); }
}
// Closing a set drops the connections it holds and nothing took; a connection a task took stays the caller's.
function closeReady(set) {
    if (set.listener) {
        set.listener.intake = null;
        set.listener.intakeFail = null;
        set.listener = null;
    }
    for (const entry of handles.values()) {
        if ((entry.kind === TCP || entry.kind === CHANNEL) && entry.set === set && entry.armed) { dropConnection(entry); }
    }
    set.queue = [];
    failSet(set, -os.constants.errno.ECANCELED);
}
function dropConnection(entry) {
    clearTimeout(entry.timer);
    entry.timer = null;
    entry.armed = false;
    entry.queued = false;
    if (entry.set) {
        entry.set.members--;
        entry.set = null;
    }
    if (entry.kind === TCP) { entry.socket.destroy(); }
    handles.delete(entry.id);
}

// A set of connections that wait without a task: each watched connection is reported once by wait() when bytes arrive, the
// connection ends, or it idles. A set serves one listener; it grants nothing (a connection comes from a listener or a stream).
export function gizlang_system_ready(idle) {
    if (idle < 0) { return EINVAL; }
    return openReady(idle);
}
// Accepts the listener's connections into the set, each watched. A set takes one listener (EBUSY otherwise).
export function gizlang_system_ready_accept(ready, listener) {
    const set = handleOf(ready, READY);
    const server = handleOf(listener, LISTENER);
    if (set.listener) { return -os.constants.errno.EBUSY; }
    set.listener = server;
    set.failed = 0;
    server.intake = (socket) => { watchEntry(set, handles.get(openConnection(socket))); };
    server.intakeFail = (errno) => { failSet(set, errno); };
    for (const socket of server.pending.splice(0)) { server.intake(socket); }
    if (server.failure) { failSet(set, server.failure); }
    return set.failed;
}
// Reports the connection once when it is ready; the set holds it meanwhile. A connection held by another set is EBUSY.
export function gizlang_system_ready_watch(ready, stream) {
    const set = handleOf(ready, READY);
    const entry = handleOf(stream, TCP, CHANNEL);
    if (entry.set && entry.set !== set) { return -os.constants.errno.EBUSY; }
    watchEntry(set, entry);
    return 0;
}
// A stream for a channel, in the set: watch() it, and wait() returns it once per watch when the channel changes. Close it to remove it.
export function gizlang_system_ready_channel(ready, channel) {
    const set = handleOf(ready, READY);
    const id = openHandle(CHANNEL, { channel, set, armed: false, queued: false, news: false, notice: false, timer: null });
    set.members++;
    return id;
}
// The next ready connection, which is now the caller's. Parked until one is ready; a failed or closed set answers its code.
export function gizlang_system_ready_wait(ready) {
    const set = handles.get(ready);
    if (set === undefined) { return Promise.resolve(-os.constants.errno.ECANCELED); }
    handleOf(ready, READY);
    if (set.queue.length > 0) { return Promise.resolve(takeReady(set)); }
    if (set.failed) { return Promise.resolve(set.failed); }
    return new Promise((resolve) => { set.waiters.push(resolve); });
}
// The tasks parked in wait() now: 0 means a connection reported next would wait for one of them to finish.
export function gizlang_system_ready_idle(ready) {
    return handleOf(ready, READY).waiters.length;
}
// 1 when wait() would return a connection at once, else 0.
export function gizlang_system_ready_queued(ready) {
    return handleOf(ready, READY).queue.length > 0 ? 1 : 0;
}
// The wall clock in ms for a set that serves a listener or watched connections; 0 for any other set (the clock stays behind the System).
export function gizlang_system_ready_time(ready) {
    const set = handleOf(ready, READY);
    return set.listener || set.members > 0 ? Date.now() : 0;
}
// The read timeout of a connection in ms (0: none). A read with no bytes for that long ends with TIMED_OUT.
export function gizlang_system_timeout(stream, milliseconds) {
    const entry = handleOf(stream, TCP);
    if (milliseconds < 0) { return IO_ARGUMENT; }
    entry.timeoutMs = milliseconds;
    return 0;
}
// The bytes ahead of a connection, up to LIMIT, without waiting: empty when none are ready. A file has nothing ready.
export function gizlang_system_read_ready(stream, limit) {
    const entry = handleOf(stream, FILE, TCP);
    if (entry.kind === FILE) { return new Uint8Array(0); }
    entry.error = 0;
    if (limit <= 0) {
        entry.error = EINVAL;
        return new Uint8Array(0);
    }
    return takeAhead(entry, limit);
}

// The entry of a handle the runtime answers EBADF for (not a fault): rename and file_mode clear the status there.
function softHandle(handle, kind) {
    const entry = handles.get(handle);
    return entry !== undefined && entry.kind === kind ? entry : undefined;
}
// fs.c rename_to: both names valid and both directories writable; the rename itself follows no symlink (the name is renamed).
function renameBetween(source, from, destination, to) {
    if (!validPath(from) || !validPath(to)) { return FS_PATH; }
    if (!hasPermission(source, WRITE) || !hasPermission(destination, WRITE)) { return FS_DENIED; }
    try {
        const a = parentOf(source, from);
        const b = parentOf(destination, to);
        fs.renameSync(a.parent + "/" + a.name, b.parent + "/" + b.name);
        return 0;
    } catch (error) { return failed(error); }
}
export function gizlang_system_rename(dir, from, to) {
    const directory = softHandle(dir, DIRECTORY);
    if (!directory) { return EBADF; }
    return renameBetween(directory, from, directory, to);
}
export function gizlang_system_rename_to(dir, destination, from, to) {
    const source = softHandle(dir, DIRECTORY);
    const target = softHandle(destination, DIRECTORY);
    if (!source || !target) { return EBADF; }
    return renameBetween(source, from, target, to);
}
// link then unlink: link fails with EEXIST on an existing target, the no-replace rule; it is not one step and fails for directories (EPERM).
export function gizlang_system_rename_to_no_replace(dir, destination, from, to) {
    const source = softHandle(dir, DIRECTORY);
    const target = softHandle(destination, DIRECTORY);
    if (!source || !target) { return EBADF; }
    if (!validPath(from) || !validPath(to)) { return FS_PATH; }
    if (!hasPermission(source, WRITE) || !hasPermission(target, WRITE)) { return FS_DENIED; }
    try {
        const a = parentOf(source, from);
        const b = parentOf(target, to);
        const oldName = a.parent + "/" + a.name;
        const newName = b.parent + "/" + b.name;
        fs.linkSync(oldName, newName);
        try {
            fs.unlinkSync(oldName);
        } catch (error) {
            fs.unlinkSync(newName);
            throw error;
        }
        return 0;
    } catch (error) { return failed(error); }
}
export function gizlang_system_make_link(dir, path, target) {
    const directory = handleOf(dir, DIRECTORY);
    if (!validPath(path) || target === "" || new TextEncoder().encode(target).length > PATH_BYTES || target.includes("\0")) { return FS_PATH; }
    if (!hasPermission(directory, CREATE)) { return FS_DENIED; }
    try {
        const { parent, name } = parentOf(directory, path);
        fs.symlinkSync(target, parent + "/" + name);
        return 0;
    } catch (error) { return failed(error); }
}
export function gizlang_system_read_link(dir, path) {
    const directory = handleOf(dir, DIRECTORY);
    if (!validPath(path)) { return { target: "", error: FS_PATH }; }
    if (!hasPermission(directory, READ)) { return { target: "", error: FS_DENIED }; }
    try {
        const { parent, name } = parentOf(directory, path);
        const target = fs.readlinkSync(parent + "/" + name);
        if (new TextEncoder().encode(target).length > PATH_BYTES) { return { target: "", error: -os.constants.errno.ENAMETOOLONG }; }
        return { target, error: 0 };
    } catch (error) { return { target: "", error: failed(error) }; }
}
// The mode of a file or directory; an empty PATH is the granted directory itself. A symlink or another kind is refused (FS_DENIED).
export function gizlang_system_set_mode(dir, path, mode) {
    const directory = handleOf(dir, DIRECTORY);
    if (path !== "" && !validPath(path)) { return FS_PATH; }
    if (mode < 0 || mode > MODE_MASK) { return EINVAL; }
    if (!hasPermission(directory, WRITE)) { return FS_DENIED; }
    try {
        if (path === "") {
            fs.chmodSync(directory.root, mode);
            return 0;
        }
        const { parent, name } = parentOf(directory, path);
        const full = parent + "/" + name;
        const info = fs.lstatSync(full);
        if (!info.isFile() && !info.isDirectory()) { return FS_DENIED; }
        fs.chmodSync(full, mode);
        return 0;
    } catch (error) { return failed(error); }
}
export function gizlang_system_file_mode(file, mode) {
    const entry = softHandle(file, FILE);
    if (!entry) { return EBADF; }
    if (mode < 0 || mode > MODE_MASK) { return EINVAL; }
    if (!hasPermission(entry, WRITE)) { return FS_DENIED; }
    try { fs.fchmodSync(entry.fd, mode); return 0; } catch (error) { return failed(error); }
}

// The implemented wrappers: the POSIX layer on the same descriptors and paths, values in and out.
export function closeFile(fd) {
    try { fs.closeSync(fd); return 0; } catch (error) { return failed(error); }
}
export function writeFile(fd, data, position) {
    try {
        return fs.writeSync(fd, data, 0, data.length, position < 0 ? null : position);
    } catch (error) { return failed(error); }
}
export function accessPath(path, mode) {
    try { fs.accessSync(path, mode); return 0; } catch (error) { return failed(error); }
}
export function makeDirectory(path, mode) {
    try { fs.mkdirSync(path, { mode }); return 0; } catch (error) { return failed(error); }
}
export function symbolicLink(target, path) {
    try { fs.symlinkSync(target, path); return 0; } catch (error) { return failed(error); }
}
export function unlinkPath(path) {
    try { fs.unlinkSync(path); return 0; } catch (error) { return failed(error); }
}
// The entries of PATH in the order the directory gives them (opendir, as readdir), without . and ..
export function listDirectory(path) {
    const entries = [];
    let dir;
    try {
        dir = fs.opendirSync(path);
        for (let entry = dir.readSync(); entry !== null; entry = dir.readSync()) {
            entries.push({ name: entry.name, kind: direntKind(entry) });
        }
        return { entries, error: 0 };
    } catch (error) {
        return { entries: [], error: failed(error) };
    } finally {
        if (dir !== undefined) { dir.closeSync(); }
    }
}

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.
export function gizlang_system_process_memory(system, pid) { throw new Error("not yet on node: gizlang_system_process_memory"); }
export function gizlang_system_cpus(system) { throw new Error("not yet on node: gizlang_system_cpus"); }
export function gizlang_system_process_usage(system) { throw new Error("not yet on node: gizlang_system_process_usage"); }
// What a stat of an entry says (fs.c stat_values): its size, when it changed in milliseconds, its kind (0 a file, 1 a
// directory, 2 a link, 3 another) and its mode.
function statInfo(info) {
    const kind = info.isFile() ? 0 : info.isDirectory() ? 1 : info.isSymbolicLink() ? 2 : info.isSocket() ? 4 : 3;
    return { size: Number(info.size), modified: Math.trunc(info.mtimeMs), kind, mode: info.mode & MODE_MASK, error: 0 };
}
const noInfo = (error) => ({ size: 0, modified: 0, kind: 0, mode: 0, error });
// An open file, or PATH in a granted directory (empty: the directory itself); a final link is the entry, not followed.
export function gizlang_system_info(handle, path, file) {
    const entry = softHandle(handle, file ? FILE : DIRECTORY);
    if (!entry) { return noInfo(EBADF); }
    try {
        if (file) { return statInfo(fs.fstatSync(entry.fd)); }
        if (path === "") { return statInfo(fs.statSync(entry.root)); }
        if (!validPath(path)) { return noInfo(FS_PATH); }
        const { parent, name } = parentOf(entry, path);
        return statInfo(fs.lstatSync(parent + "/" + name));
    } catch (error) { return noInfo(failed(error)); }
}
// PATH by the process's own authority (fs.c gizlang_fs_stat_path): one lstat.
export function gizlang_system_path_info(system, path) {
    handleOf(system, SYSTEM);
    if (path === "" || path.includes("\0")) { return noInfo(EINVAL); }
    try { return statInfo(fs.lstatSync(path)); } catch (error) { return noInfo(failed(error)); }
}
export function gizlang_system_file_touch(file) { throw new Error("not yet on node: gizlang_system_file_touch"); }
export function gizlang_system_copy_file(from, to) { throw new Error("not yet on node: gizlang_system_copy_file"); }
export function gizlang_system_attribute(dir, path, name) { throw new Error("not yet on node: gizlang_system_attribute"); }
export function gizlang_system_set_attribute(dir, path, name, value) { throw new Error("not yet on node: gizlang_system_set_attribute"); }
export function gizlang_system_watch(dir, path) { throw new Error("not yet on node: gizlang_system_watch"); }
export function gizlang_system_watch_add(watch, dir, path) { throw new Error("not yet on node: gizlang_system_watch_add"); }
export function gizlang_system_clone_file(dir, destination, from, to, immutable) { throw new Error("not yet on node: gizlang_system_clone_file"); }
export function gizlang_system_stage(dir, name) { throw new Error("not yet on node: gizlang_system_stage"); }
export function gizlang_system_sync_filesystem(dir) { throw new Error("not yet on node: gizlang_system_sync_filesystem"); }
export function gizlang_system_file_lock(file) { throw new Error("not yet on node: gizlang_system_file_lock"); }
export function gizlang_system_file_lock_wait(file) { throw new Error("not yet on node: gizlang_system_file_lock_wait"); }
export function gizlang_system_temporary(system) { throw new Error("not yet on node: gizlang_system_temporary"); }
export function gizlang_system_temporary_path(dir) { throw new Error("not yet on node: gizlang_system_temporary_path"); }
export function gizlang_system_executable_path(system) { throw new Error("not yet on node: gizlang_system_executable_path"); }
// The program's source is the file node, bun or deno runs (app.ts), as GIZLANG_SOURCE names it for `giz app.ts`.
export function gizlang_source_named() { return process.argv[1] ?? ""; }
// The arguments after the program: node, bun or deno puts the runtime and the script before them.
export function gizlang_system_argument_count(system) { handleOf(system, SYSTEM); return process.argv.length - 2; }
export function gizlang_system_argument(system, index) {
    handleOf(system, SYSTEM);
    const at = Number(index);
    if (at < 0 || at >= process.argv.length - 2) { throw new RangeError(`no argument ${at}`); }
    return process.argv[at + 2];
}
// A path by the ambient System (System.open): the modes and refusals of a granted directory's open, with no root.
export function gizlang_system_open_path(system, path, mode) {
    handleOf(system, SYSTEM);
    if (mode <= 0 || mode > OPEN_MASK) { return FS_PATH; }
    if (path === "") { return EINVAL; }
    if (!openValid(mode)) { return RESOURCE_ARGUMENT; }
    try {
        return openHandle(FILE, { fd: fs.openSync(path, openFlags(mode), FILE_MODE), offset: 0, permissions: mode & PERMISSION_MASK });
    } catch (error) { return failed(error); }
}
export function gizlang_system_peer_closed(descriptor) { throw new Error("not yet on node: gizlang_system_peer_closed"); }
export function gizlang_system_descriptor(stream) { throw new Error("not yet on node: gizlang_system_descriptor"); }
export function gizlang_system_try_write(stream, data) { throw new Error("not yet on node: gizlang_system_try_write"); }
export function gizlang_system_write_queued(stream, data) { throw new Error("not yet on node: gizlang_system_write_queued"); }
export function gizlang_system_unsent(stream) { throw new Error("not yet on node: gizlang_system_unsent"); }
export function gizlang_system_read_many(file, parts) { throw new Error("not yet on node: gizlang_system_read_many"); }
export function gizlang_system_listen_unix(system, path) { throw new Error("not yet on node: gizlang_system_listen_unix"); }
export function gizlang_system_connect_unix(system, path) { throw new Error("not yet on node: gizlang_system_connect_unix"); }
export function gizlang_system_backlog(listener, capacity) { throw new Error("not yet on node: gizlang_system_backlog"); }
export function gizlang_system_bind(system, host, port) { throw new Error("not yet on node: gizlang_system_bind"); }
export function gizlang_system_send(socket, host, port, data) { throw new Error("not yet on node: gizlang_system_send"); }
export function gizlang_system_receive(socket, limit) { throw new Error("not yet on node: gizlang_system_receive"); }
export function gizlang_system_datagram_option(socket, which, value) { throw new Error("not yet on node: gizlang_system_datagram_option"); }
export function gizlang_system_sender(socket) { throw new Error("not yet on node: gizlang_system_sender"); }
export function gizlang_system_sender_port(socket) { throw new Error("not yet on node: gizlang_system_sender_port"); }
// The peer of a connection as an address (runtime/system.c gizlang_system_peer); a PROXY header fixes it once.
export function gizlang_system_peer(stream) {
    const entry = handleOf(stream, STANDARD, FILE, TCP);
    if (entry.kind !== TCP) { return ""; }
    if (entry.peer === undefined) { entry.peer = entry.socket.remoteAddress ?? ""; }
    return entry.peer;
}
export function gizlang_system_fix_peer(stream, address) {
    const entry = handleOf(stream, TCP);
    if (entry.peerFixed) { return 0; }
    entry.peer = address; entry.peerFixed = true;
    return 1;
}
// Whether the listener of a Ready set expects a PROXY header at the start of each connection.
export function gizlang_system_ready_proxy(ready) {
    const set = handleOf(ready, READY);
    return set.listener && set.listener.proxy ? 1 : 0;
}
export function gizlang_system_listener_proxy(listener, on) {
    handleOf(listener, LISTENER).proxy = on !== 0;
    return 1;
}
export function gizlang_system_stream_pair(system) { throw new Error("not yet on node: gizlang_system_stream_pair"); }
export function gizlang_system_unread(stream, data) { throw new Error("not yet on node: gizlang_system_unread"); }
export function gizlang_system_read_cancel(stream) { throw new Error("not yet on node: gizlang_system_read_cancel"); }
export function gizlang_system_reset_on_close(stream) { throw new Error("not yet on node: gizlang_system_reset_on_close"); }
export function gizlang_system_signals(ids) { throw new Error("not yet on node: gizlang_system_signals"); }
export function gizlang_system_signals_next(handle) { throw new Error("not yet on node: gizlang_system_signals_next"); }
export function gizlang_system_signals_close(handle) { throw new Error("not yet on node: gizlang_system_signals_close"); }
export function gizlang_system_import_descriptor(system, descriptor, mode) { throw new Error("not yet on node: gizlang_system_import_descriptor"); }
export function gizlang_system_duplicate(stream, mode) { throw new Error("not yet on node: gizlang_system_duplicate"); }
export function gizlang_system_release(stream) { throw new Error("not yet on node: gizlang_system_release"); }
export function gizlang_system_adopt(system, descriptor) { throw new Error("not yet on node: gizlang_system_adopt"); }
export function gizlang_system_socket(system) { throw new Error("not yet on node: gizlang_system_socket"); }
export function gizlang_system_socket_connect(stream, host, port) { throw new Error("not yet on node: gizlang_system_socket_connect"); }
export function gizlang_system_spawn(system, program, args, stdin, stdout, stderr, cwd, hasCwd, environment, inheritEnvironment) { throw new Error("not yet on node: gizlang_system_spawn"); }
export function gizlang_system_exec(system, program, args, environment) { throw new Error("not yet on node: gizlang_system_exec"); }
export function gizlang_system_handed(system, index) { throw new Error("not yet on node: gizlang_system_handed"); }
export function gizlang_system_own_pipe(stream) { throw new Error("not yet on node: gizlang_system_own_pipe"); }
export function gizlang_system_own_stream(stream, mode) { throw new Error("not yet on node: gizlang_system_own_stream"); }
export function gizlang_system_child_pipe(child, index) { throw new Error("not yet on node: gizlang_system_child_pipe"); }
export function gizlang_system_child_pid(child) { throw new Error("not yet on node: gizlang_system_child_pid"); }
export function gizlang_system_child_wait(child) { throw new Error("not yet on node: gizlang_system_child_wait"); }
export function gizlang_system_child_status(child, signal) { throw new Error("not yet on node: gizlang_system_child_status"); }
export function gizlang_system_child_kill(child, signal) { throw new Error("not yet on node: gizlang_system_child_kill"); }
export function gizlang_system_kill(system, pid, signal) { throw new Error("not yet on node: gizlang_system_kill"); }
export function gizlang_uring_ring(entries) { throw new Error("not on node: gizlang_uring_ring"); }
export function gizlang_uring_close(ring) { throw new Error("not on node: gizlang_uring_close"); }
export function gizlang_uring_command(ring, fd, op, userData, w0, w1, w2, w3) { throw new Error("not on node: gizlang_uring_command"); }
export function gizlang_uring_enter(ring, wait) { throw new Error("not on node: gizlang_uring_enter"); }
export function gizlang_uring_next(ring) { throw new Error("not on node: gizlang_uring_next"); }
export function gizlang_uring_map(fd, offset, length, writable, alignment) { throw new Error("not on node: gizlang_uring_map"); }
export function gizlang_uring_unmap(address, length) { throw new Error("not on node: gizlang_uring_unmap"); }
export function gizlang_system_is_terminal(system, fd) { throw new Error("not yet on node: gizlang_system_is_terminal"); }
export function gizlang_system_terminal_size(system, fd) { throw new Error("not yet on node: gizlang_system_terminal_size"); }
export function gizlang_system_terminal_state(system, fd) { throw new Error("not yet on node: gizlang_system_terminal_state"); }
export function gizlang_system_terminal_restore(system, fd, state) { throw new Error("not yet on node: gizlang_system_terminal_restore"); }
export function gizlang_system_terminal_raw(system, fd) { throw new Error("not yet on node: gizlang_system_terminal_raw"); }
export function gizlang_system_errors_to(system, path) { throw new Error("not yet on node: gizlang_system_errors_to"); }
export function gizlang_system_user(system, uid) { throw new Error("not yet on node: gizlang_system_user"); }
export function gizlang_system_credentials(system) { throw new Error("not yet on node: gizlang_system_credentials"); }
export function gizlang_system_user_id(system, name, group) { throw new Error("not yet on node: gizlang_system_user_id"); }
export function gizlang_system_set_credential(system, which, id) { throw new Error("not yet on node: gizlang_system_set_credential"); }
export function gizlang_system_set_groups(system, ids) { throw new Error("not yet on node: gizlang_system_set_groups"); }
export function gizlang_system_init_groups(system, user, group) { throw new Error("not yet on node: gizlang_system_init_groups"); }
export function gizlang_system_interfaces(system) { throw new Error("not yet on node: gizlang_system_interfaces"); }
/** uname as the native runtime gives it: "HOSTNAME\nSYSNAME\nRELEASE\nVERSION\nMACHINE". */
export function gizlang_system_host(system) {
    const text = `${os.hostname()}\n${os.type()}\n${os.release()}\n${os.version()}\n${os.machine()}`;
    return { data: new TextEncoder().encode(text), error: 0 };
}
export function gizlang_system_load(system) { throw new Error("not yet on node: gizlang_system_load"); }
export function gizlang_system_priority(system, pid) { throw new Error("not yet on node: gizlang_system_priority"); }
export function gizlang_system_set_priority(system, pid, priority) { throw new Error("not yet on node: gizlang_system_set_priority"); }
export function gizlang_system_parallelism(system) { throw new Error("not yet on node: gizlang_system_parallelism"); }
export function gizlang_system_parent(system) { throw new Error("not yet on node: gizlang_system_parent"); }
export function gizlang_system_environment_all(system) { throw new Error("not yet on node: gizlang_system_environment_all"); }
export function statPath(path, follow) { throw new Error("not yet on node: statPath"); }
export function statFile(fd) { throw new Error("not yet on node: statFile"); }
export function statFileSystem(path) { throw new Error("not yet on node: statFileSystem"); }
export function openFile(path, flags, mode) { throw new Error("not yet on node: openFile"); }
export function readFile(fd, count, position) { throw new Error("not yet on node: readFile"); }
export function syncFile(fd, dataOnly) { throw new Error("not yet on node: syncFile"); }
export function truncateFile(fd, length) { throw new Error("not yet on node: truncateFile"); }
export function processId() { throw new Error("not yet on node: processId"); }
export function pageSize() { throw new Error("not on node: pageSize"); }
export function removeDirectory(path) { throw new Error("not yet on node: removeDirectory"); }
export function makeTemporaryDir(template) { throw new Error("not yet on node: makeTemporaryDir"); }
export function renamePath(from, to) { throw new Error("not yet on node: renamePath"); }
export function hardLink(from, to) { throw new Error("not yet on node: hardLink"); }
export function readLink(path) { throw new Error("not yet on node: readLink"); }
export function realPathOf(path) { throw new Error("not yet on node: realPathOf"); }
export function changeMode(path, mode) { throw new Error("not yet on node: changeMode"); }
export function changeModeFile(fd, mode) { throw new Error("not yet on node: changeModeFile"); }
export function changeOwnerPath(path, uid, gid, follow) { throw new Error("not yet on node: changeOwnerPath"); }
export function changeOwnerFile(fd, uid, gid) { throw new Error("not yet on node: changeOwnerFile"); }
export function setTimesPath(path, atimeNs, mtimeNs, follow) { throw new Error("not yet on node: setTimesPath"); }
export function setTimesFile(fd, atimeNs, mtimeNs) { throw new Error("not yet on node: setTimesFile"); }
