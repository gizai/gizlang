// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The markup of a page on Node, Bun and Deno (`_J`): what tools/cli/ghtml.giz `javascript` lowers markup to. A run of markup is
// `cat([...])` of fixed strings and holes, written with gizlang/html's own lowering calls, so the bytes are those that
// compiler/markup.giz writes on giz. A hole is a thunk, run in order. A value is Html, or a Promise when a hole is one
// (a region that reads the database): `cat` stays synchronous until the first Promise, so a row of `_R.list` is Html.
import * as H from "gizlang/html";
import * as $ from "gizlang/node/runtime.js";

export const string = $.string;
/** The integers from FROM up to TO, as Gizlang's `range`. */
export function range(from, to) { const out = []; for (let i = from; i < to; i++) { out.push(i); } return out; }
/** A hole of content, of an attribute (NAME with its space before), of a class value, of a `class:name` directive. */
export const c = (f) => ({ k: 0, f });
export const a = (name, f) => ({ k: 1, name, f });
export const k = (f) => ({ k: 2, f });
export const w = (f, name) => ({ k: 3, name, f });
export const empty = H.empty;

const pending = (v) => v !== null && typeof v === "object" && typeof v.then === "function";
function put(box, part, v) {
    if (part.k === 0) { H.markupChild(0, box, v); }
    else if (part.k === 1) { H.markupAttribute(0, box, part.name, v); }
    else if (part.k === 2) { H.markupClass(0, box, v); }
    else { H.markupWhen(0, box, v, part.name); }
}
function from(parts, i, box) {
    for (; i < parts.length; i++) {
        const part = parts[i];
        if (typeof part === "string") { H.markupText(0, box, part); continue; }
        const v = part.f();
        if (pending(v)) { return v.then((r) => { put(box, part, r); return from(parts, i + 1, box); }); }
        put(box, part, v);
    }
    return new H.Html(box.v);
}
/** The Html of PARTS. */
export function cat(parts) { return from(parts, 0, { v: new Uint8Array(0) }); }
/** BODY(item, index) for each of ITEMS, in order. */
export function each(items, body) {
    // The items of a read that a value holds before it is awaited (`const rows = t.where(...)` in the view).
    if (pending(items)) { return items.then((got) => each(got, body)); }
    const list = Array.from(items); const box = { v: new Uint8Array(0) };
    const step = (i) => {
        for (; i < list.length; i++) {
            const h = body(list[i], i);
            if (pending(h)) { return h.then((r) => { H.markupChild(0, box, r); return step(i + 1); }); }
            H.markupChild(0, box, h);
        }
        return new H.Html(box.v);
    };
    return step(0);
}
/** BODY of the value of F (`<template const>`). */
export function bind(f, body) { const v = f(); return pending(v) ? v.then(body) : body(v); }
/** The component F with PROPS and, when given, CHILDREN, which it gets as Html. */
export function call(f, props, children) {
    if (children === undefined) { return f(props); }
    return pending(children) ? children.then((h) => f(props, h)) : f(props, children);
}
