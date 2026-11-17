// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of gizlang/sys/task (sdk/sys/task.giz), export for export. One thread runs here: Task.thread and parallel
// are Promises on it (runtime.js _thread_spawn, _parallel), so an atomic and shared words are plain memory.

import os from "node:os";
import * as runtime from "../runtime.js";

// The fault names of runtime/process.c fault_name.
const FAULTS = new Map([
    [1, "index out of bounds"], [2, "division by zero"], [3, "integer overflow or conversion"], [4, "assertion failed"],
    [5, "shift out of range"], [6, "console"], [9, "stack exhausted"], [10, "no variant matched"], [11, "memory limit"],
    [12, "task cancelled"], [13, "deadlock"], [14, "used after it ended or closed"],
    [15, "no library has the declared function"],
]);
export function gizlang_fault_named(code) { return `R${String(code).padStart(3, "0")} ${FAULTS.get(code) ?? "fault"}`; }
export function gizlang_task_fault_report() { return runtime.faultReport(); }
export function gizlang_task_contained_fault() { return runtime.containedFault(); }
export function gizlang_task_cores() { return os.availableParallelism(); }
export function gizlang_task_cores_allowed() { return os.availableParallelism(); }
// Node does not tell the stack it has left: a fixed share of its default 984 KiB.
export function gizlang_task_stack_left() { return 512 * 1024; }
export function gizlang_task_stack_top() { return 0; }
export function gizlang_task_nanos() { return Number(process.hrtime.bigint()); }

// What tryReceive takes next: 1 when a value waits.
export function gizlang_task_reserve(queue) { const c = runtime.channelOf(queue); return c !== undefined && c.items.length > 0 ? 1 : 0; }
// Task.turn: the next microtask ends the turn, and every await waits for at least one, so an await always changes it.
let turns = 0; let turning = false;
// Node runs no task that a cancel stops mid-wait: a shield has nothing to hold.
export function gizlang_task_shield(delta) { return 0; }
export function gizlang_task_turn() {
    if (!turning) { turning = true; queueMicrotask(() => { turns += 1; turning = false; }); }
    return turns;
}
// Task.within: join ID, cancelling it once MILLISECONDS pass (runtime/task.c gizlang_task_join_within).
export async function gizlang_task_join_within(id, milliseconds) {
    const timer = setTimeout(() => { runtime._task_cancel(id); }, Math.max(0, milliseconds));
    try { return await runtime._task_join(id); } finally { clearTimeout(timer); }
}
// A cell lives while the program does: nothing frees it early here.
export function gizlang_channel_last(id) { return 0; }
export function gizlang_cell_version(id) {
    const c = runtime.channelOf(id); if (c === undefined) { throw new runtime.Fault("R014", "used after it ended or closed"); }
    return c.version;
}
export async function gizlang_cell_wait(id, seen, milliseconds) {
    const c = runtime.channelOf(id); if (c === undefined) { throw new runtime.Fault("R014", "used after it ended or closed"); }
    if (c.version !== seen || c.closed) { return c.version; }
    const until = milliseconds < 0 ? Infinity : performance.now() + milliseconds;
    while (c.version === seen && !c.closed) {
        const left = until - performance.now();
        if (left <= 0) break;
        // As natively, a cancelled task's wait answers -1 so it can release what it holds.
        try { await runtime.nextChange(c, Number.isFinite(left) ? left : -1); }
        catch (e) { if (e instanceof runtime.Fault && e.code === "R012") return -1; throw e; }
    }
    return c.version;
}

// Task.Reply.wait: 1 when a value waits, 0 once MILLISECONDS pass (none when negative) or the channel is closed and empty.
export async function gizlang_channel_wait_within(id, milliseconds) {
    const c = runtime.channelOf(id); if (c === undefined) { throw new runtime.Fault("R014", "used after it ended or closed"); }
    const until = milliseconds < 0 ? Infinity : performance.now() + milliseconds;
    while (c.items.length === 0 && !c.closed) {
        const left = until - performance.now();
        if (left <= 0) break;
        await runtime.nextChange(c, Number.isFinite(left) ? left : -1);
    }
    return c.items.length > 0 ? 1 : 0;
}

const atomics = []; const named = new Map();
export function gizlang_atomic_create(initial) { atomics.push(initial); return atomics.length; }
export function gizlang_atomic_global(name) {
    if (!named.has(name)) { named.set(name, gizlang_atomic_create(0)); }
    return named.get(name);
}
export function gizlang_atomic_load(handle, order) { return atomics[handle - 1]; }
export function gizlang_atomic_store(handle, value, order) { atomics[handle - 1] = value; return true; }
// Wrapping, as C11's fetch_add on an int64_t.
export function gizlang_atomic_fetch_add(handle, delta, order) {
    const before = atomics[handle - 1]; atomics[handle - 1] = Number(BigInt.asIntN(64, BigInt(before) + BigInt(delta)));
    return before;
}
export function gizlang_atomic_compare_exchange(handle, expected, desired, order) {
    if (atomics[handle - 1] !== expected) { return false; }
    atomics[handle - 1] = desired; return true;
}

function words(data) { return new DataView(data.buffer, data.byteOffset, data.byteLength); }
export function gizlang_words_aligned(data) { return data.byteOffset % 8 === 0; }
export function gizlang_words_load(data, index) { return Number(words(data).getBigInt64(index * 8, true)); }
export function gizlang_words_store(data, index, value) { words(data).setBigInt64(index * 8, BigInt(value), true); return true; }
export function gizlang_words_compare_exchange(data, index, expected, desired) {
    if (gizlang_words_load(data, index) !== expected) { return false; }
    return gizlang_words_store(data, index, desired);
}
