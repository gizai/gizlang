// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of the memory sys module (sdk/sys/memory.giz). Not on node: the process heap census, the collector and the
// memory limits belong to the giz runtime and the embedded engine, and node:* has no equivalent. Each throws, so no caller takes a value.
// The resident set is the process's own (process.memoryUsage).


export function gizlang_memory_pin(reference, pinning) { throw new Error("not on node: gizlang_memory_pin"); }
export function gizlang_memory_collections() { throw new Error("not on node: gizlang_memory_collections"); }
export function gizlang_memory_minor_collections() { throw new Error("not on node: gizlang_memory_minor_collections"); }
export function gizlang_memory_region_end() { throw new Error("not on node: gizlang_memory_region_end"); }
export function gizlang_memory_scope_failed() { throw new Error("not on node: gizlang_memory_scope_failed"); }
export function gizlang_memory_expand(payload) { throw new Error("not on node: gizlang_memory_expand"); }
export function gizlang_memory_census(top) { throw new Error("not on node: gizlang_memory_census"); }
export function gizlang_memory_limit_bytes() { throw new Error("not on node: gizlang_memory_limit_bytes"); }
/** The resident set of the process, as the native runtime reads it. */
export function gizlang_memory_resident_bytes() { return process.memoryUsage.rss(); }
export function gizlang_memory_room_bytes() { throw new Error("not on node: gizlang_memory_room_bytes"); }
export function gizlang_memory_set_essential(on) { throw new Error("not on node: gizlang_memory_set_essential"); }
/** A value is its object here, not words (gizlang/memory flat). */
export function gizlang_memory_flat() { return 0; }
/** The object of JSON text TEXT as the flat form that the runtime's _unflatten gives back (runtime.js flatForm). */
export function gizlang_memory_object(text) { return flatForm(JSON.parse(text)); }
/** The JSON text of the object whose flat form is FLAT; an integer past 2^53 (a bigint) is its digits. */
export function gizlang_memory_json(flat) {
    return JSON.stringify(objectOf(flat), (key, value) => (typeof value === "bigint" ? value.toString() : value));
}

import { flatForm, objectOf } from "../runtime.js";

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.


/** sdk/sys/memory.giz hostFields: the fields of FLAT's object as gizlang_memory_json's text names them, without making
 * and reading the text (a row's key read every field so: a tenth of a todo page on Node). A key JSON leaves out (an
 * undefined or a function) is left out; a number that is not finite is null, as JSON writes it. */
export function hostFields(flat) {
    const object = objectOf(flat); const out = [];
    for (const name of Object.keys(object)) {
        const value = object[name];
        if (value === undefined || typeof value === "function" || typeof value === "symbol") { continue; }
        if (value === null || (typeof value === "number" && !Number.isFinite(value))) { out.push(name, "", ""); continue; }
        // A string is itself and a bigint its digits, as jsonFields reads the JSON string that the replacer made of it.
        out.push(name, "=", typeof value === "string" ? value : typeof value === "bigint" ? value.toString()
            : JSON.stringify(value, (key, v) => (typeof v === "bigint" ? v.toString() : v)) ?? String(value));
    }
    return out;
}
