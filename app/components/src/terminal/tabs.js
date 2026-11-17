// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The tab bar: a tab for each terminal of the Computer, in the order the Cell keeps, with the state of its connection, a mark for output it
// printed while it was behind, a close button, and drag to reorder (a mouse drags at once, a finger after a short hold).
import { h, icon } from "./ui.js";

const HOLD_MS = 320;

export class Tabs {
  /** HANDLERS: { select(id), close(id), rename(id, tab), reorder(ids), menu(id, event) }. */
  constructor(handlers) {
    this.on = handlers;
    this.strip = h("div.gt-tabs.ui-tabstrip", { role: "tablist", "aria-label": "Terminals" });
    this.ids = []; this.drag = null;
  }
  /** ITEMS: [{ id, title, state, unread, active }]. */
  render(items) {
    this.ids = items.map((i) => i.id);
    const keep = this.strip.scrollLeft;
    this.strip.replaceChildren(...items.map((i) => this.tab(i)));
    this.strip.scrollLeft = keep;
    this.strip.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  tab(i) {
    const el = h("div.gt-tab", {
      role: "tab", tabindex: i.active ? "0" : "-1", "aria-selected": String(i.active), dataset: { id: i.id, state: i.state, unread: i.unread ? "1" : "0" },
      onclick: () => { if (!this.dragged) this.on.select(i.id); },
      ondblclick: () => this.on.rename(i.id, el),
      oncontextmenu: (e) => { e.preventDefault(); this.on.menu(i.id, e); },
      onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); this.on.close(i.id); } },
      onpointerdown: (e) => this.start(e, el, i.id),
      onkeydown: (e) => this.key(e, i.id),
    },
    h("span.gt-dot", { "aria-hidden": "true" }),
    h("span.gt-title", { text: i.title }),
    h("button.gt-x", { type: "button", tabindex: "-1", "aria-label": `Close ${i.title}`, title: "Close", onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); this.on.close(i.id); } }, icon("x")));
    return el;
  }
  key(e, id) {
    const at = this.ids.indexOf(id);
    const go = (to) => { if (this.ids[to]) { e.preventDefault(); this.on.select(this.ids[to]); this.strip.querySelector(`[data-id="${this.ids[to]}"]`)?.focus(); } };
    if (e.key === "ArrowRight") go(at + 1);
    else if (e.key === "ArrowLeft") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(this.ids.length - 1);
    else if (e.key === "F2") this.on.rename(id, e.currentTarget);
    else if (e.key === "Delete") this.on.close(id);
  }
  start(e, el, id) {
    if (e.button !== 0 || e.target.closest(".gt-x")) return;
    const touch = e.pointerType !== "mouse";
    const state = { id, el, x: e.clientX, y: e.clientY, live: !touch, timer: null, over: null };
    this.drag = state;
    if (touch) state.timer = setTimeout(() => { state.live = true; el.dataset.drag = "1"; navigator.vibrate?.(8); }, HOLD_MS);
    const move = (m) => {
      if (!state.live) { if (Math.hypot(m.clientX - state.x, m.clientY - state.y) > 8) { clearTimeout(state.timer); end(true); } return; }
      if (!el.dataset.drag) { if (Math.abs(m.clientX - state.x) < 5) return; el.dataset.drag = "1"; }
      m.preventDefault();
      const over = [...this.strip.children].find((c) => { const r = c.getBoundingClientRect(); return m.clientX >= r.left && m.clientX < r.right; });
      for (const c of this.strip.children) c.removeAttribute("data-over");
      state.over = over && over !== el ? over : null;
      if (state.over) state.over.dataset.over = m.clientX < state.over.getBoundingClientRect().left + state.over.offsetWidth / 2 ? "before" : "after";
    };
    const end = (cancel) => {
      clearTimeout(state.timer);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancelled);
      const moved = !!el.dataset.drag;
      el.removeAttribute("data-drag");
      const over = state.over;
      for (const c of this.strip.children) c.removeAttribute("data-over");
      this.drag = null;
      if (cancel || !moved || !over) return;
      const ids = this.ids.filter((x) => x !== id);
      const at = ids.indexOf(over.dataset.id) + (over.dataset.over === "after" ? 1 : 0);
      ids.splice(at, 0, id);
      this.dragged = true; setTimeout(() => { this.dragged = false; }, 0);
      this.on.reorder(ids);
    };
    const up = () => end(false), cancelled = () => end(true);
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancelled);
  }
}
