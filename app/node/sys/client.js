// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// app/sys/client.giz in a browser: the elements of a page's client section and its bindings. A binding is a closure of the
// page's module. A turn (an event the kernel hands over, or an answer to a call) runs its code, then renders every binding.
// The events themselves are the kernel's (data-on, kernel/elements.js): this file adds no listener.
const nodes = [];
const bindings = [];
const handle = (node) => { nodes.push(node ?? null); return nodes.length - 1; };
const at = (h) => nodes[h] ?? null;
const bound = (id) => document.querySelector(`[data-c="${id}"]`);
const turn = (run) => {
  try {
    return run();
  } finally {
    render();
  }
};
const later = (done, ...values) => turn(() => done(...values));
const failure = (error) => error?.message || String(error);

export function element(id) { return handle(bound(id)); }
export function within(root, selector) { return handle(at(root)?.querySelector(selector)); }
export function text(id, read) { bindings.push({ el: bound(id), kind: 0, read }); }
export function attr(id, name, read) { bindings.push({ el: bound(id), kind: 1, name, read }); }
export function flag(id, name, read) { bindings.push({ el: bound(id), kind: 2, name, read }); }
export function klass(id, name, read) { bindings.push({ el: bound(id), kind: 3, name, read }); }
/** The dispatcher the kernel's act calls: true when the page's client section runs NAME. */
export function register(dispatch) {
  // Drop stale bindings from a previously mounted SPA page before wiring the new page.
  for (let i = bindings.length - 1; i >= 0; i -= 1) {
    if (!bindings[i].el || !bindings[i].el.isConnected) bindings.splice(i, 1);
  }
  globalThis.gizClient = (name, body) => turn(() => dispatch(name, body));
}
export function render() {
  for (let i = bindings.length - 1; i >= 0; i -= 1) {
    const b = bindings[i];
    const el = b.el;
    if (!el || !el.isConnected) {
      bindings.splice(i, 1);
      continue;
    }
    const value = b.read();
    if (b.kind === 0) {
      if (el.textContent !== value) el.textContent = value;
    } else if (b.kind === 1) {
      if (b.name === "value") { if (el.value !== value) el.value = value; }
      else if (el.getAttribute(b.name) !== value) el.setAttribute(b.name, value);
    } else if (b.kind === 2) {
      el.toggleAttribute(b.name, value);
    } else {
      el.classList.toggle(b.name, value);
    }
  }
}

export function surfaceSave(e, key, done) {
  at(e).save(key).then(() => later(done, ""), (error) => later(done, failure(error)));
}
export function surfaceLoad(e, key, done) {
  at(e).load(key).then((found) => later(done, found, ""), (error) => later(done, false, failure(error)));
}
export function surfaceCall(e, name, input, done) {
  at(e).call(name, input).then((answer) => later(done, answer, ""), (error) => later(done, new Uint8Array(0), failure(error)));
}
export function surfaceRender(e, name, input, done) {
  at(e).render(name, input).then(() => later(done, ""), (error) => later(done, failure(error)));
}
export function surfaceFullscreen(e, done) {
  const surface = at(e);
  const stage = surface.closest("[data-game-stage]") ?? surface.canvas;
  if (!stage.requestFullscreen) { later(done, "The game already fills this browser window."); return; }
  const change = document.fullscreenElement === stage ? document.exitFullscreen() : stage.requestFullscreen();
  change.then(() => later(done, ""), (error) => later(done, failure(error)));
}
export function surfaceMute(e, muted) { at(e).muted = muted; }
export function attributeOf(e, name) { return at(e)?.getAttribute(name) ?? ""; }
export function fetchBytes(url, done) {
  fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }).then((bytes) => later(done, bytes, ""), (error) => later(done, new Uint8Array(0), failure(error)));
}
