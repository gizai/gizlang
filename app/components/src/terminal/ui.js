// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The small parts the terminal's chrome is made of: elements, icons, and the menu / sheet that is a popover on a wide screen and a bottom
// sheet on a phone. No framework: the terminal is one custom element and these are its helpers.

/** An element: `h("button.gt-x", { onclick, "aria-label": "Close" }, child, "text")`. */
export function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split(".");
  const el = document.createElement(tag || "div");
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== undefined && c !== null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

const PATHS = {
  plus: "M12 5v14M5 12h14", x: "M18 6 6 18M6 6l12 12", search: "m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14", more: "M5 12h.01M12 12h.01M19 12h.01",
  split: "M3 5h18v14H3zM12 5v14", keyboard: "M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10", upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3", full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  unfull: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5", copy: "M9 9h11v11H9zM5 15V4h11", paste: "M9 4h6v3H9zM7 5H5v16h14V5h-2", reconnect: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5",
  down: "m6 9 6 6 6-6", up: "m18 15-6-6-6 6", left: "m15 18-6-6 6-6", right: "m9 18 6-6-6-6", send: "M5 12l14-7-5 14-2-6z", enter: "M20 5v7a3 3 0 0 1-3 3H5M9 11l-4 4 4 4",
  menu: "M4 7h16M4 12h16M4 17h16", list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01", edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  eraser: "m7 21-4-4 11-11 7 7-8 8zM13 21h8M9 8l7 7", check: "m5 12 5 5 9-10", select: "M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M9 12h6", awake: "M17 8h1a3 3 0 0 1 0 6h-1M3 8h14v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM7 2v3M11 2v3",
  font: "M4 20 10 4l6 16M6.5 14h7M17 20l2-6 2 6M17.6 18h2.8", theme: "M12 3a9 9 0 1 0 9 9c-5 0-9-4-9-9z", computer: "M3 5h18v11H3zM8 20h8M12 16v4", desktop: "M3 4h18v12H3zM8 20h8M12 16v4",
  apps: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", monitor: "M3 12h4l3-8 4 16 3-8h4", log: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4", jump: "M12 5v14M6 13l6 6 6-6",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", help: "M12 17h.01M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
};
/** A 20px line icon by name, for a button; the label is the button's, never the icon's. */
export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "ui-icon gt-i");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", PATHS[name] || PATHS.more); svg.append(p);
  return svg;
}

/** An icon button with a label that a screen reader and a tooltip both read. */
export function iconButton(name, label, onclick, extra = {}) {
  return h("button.gt-btn", { type: "button", "aria-label": label, title: label, onclick, ...extra }, icon(name));
}

/** The layer menus and sheets live in. `open(content, { anchor, label, onclose })` shows CONTENT as a popover at ANCHOR (wide) or a bottom sheet
 * (narrow); one thing is open at a time; Escape, a tap outside and `close()` end it and give the focus back. */
export class Layer {
  constructor(root) {
    this.root = root; this.current = null;
    this.scrim = h("div.gt-scrim", { hidden: true, onpointerdown: (e) => { if (e.target === this.scrim) this.close(); } });
    root.append(this.scrim);
    this.keydown = (e) => { if (e.key === "Escape" && this.current) { e.preventDefault(); e.stopPropagation(); this.close(); } };
    root.addEventListener("keydown", this.keydown, true);
  }
  get isOpen() { return !!this.current; }
  open(content, { anchor, label = "", onclose, wide = false } = {}) {
    this.close();
    const panel = h("div.gt-panel", { role: "dialog", "aria-label": label, dataset: { wide: wide ? "1" : "0" } }, content);
    this.scrim.hidden = false;
    this.scrim.replaceChildren(panel);
    this.returnTo = document.activeElement;
    this.current = { panel, onclose };
    const narrow = this.root.clientWidth < 640;
    this.scrim.dataset.mode = narrow ? "sheet" : "popover";
    if (!narrow && anchor) {
      const r = anchor.getBoundingClientRect(), b = this.root.getBoundingClientRect();
      panel.style.top = `${Math.min(r.bottom - b.top + 4, b.height - 80)}px`;
      const right = Math.max(8, b.right - r.right);
      panel.style.right = `${Math.min(right, b.width - 280)}px`;
    }
    queueMicrotask(() => (panel.querySelector("[autofocus], input, button:not([disabled])") || panel).focus?.({ preventScroll: true }));
    return panel;
  }
  close() {
    if (!this.current) return;
    const { onclose } = this.current;
    this.current = null;
    this.scrim.hidden = true; this.scrim.replaceChildren();
    onclose?.();
    this.returnTo?.focus?.({ preventScroll: true });
  }
}

/** A list of menu rows: `{ label, icon, run, checked, danger, hint, disabled }` or `"-"` for a rule or `{ head: "Title" }`. */
export function menuList(items, layer) {
  return h("div.gt-menu", { role: "menu" }, items.filter(Boolean).map((it) => {
    if (it === "-") return h("hr");
    if (it.head) return h("p.gt-head", { text: it.head });
    return h("button.gt-row", {
      type: "button", role: it.checked === undefined ? "menuitem" : "menuitemcheckbox", "aria-checked": it.checked === undefined ? undefined : String(!!it.checked), disabled: it.disabled,
      dataset: { danger: it.danger ? "1" : "0" },
      onclick: () => { layer.close(); it.run?.(); },
    }, it.icon ? icon(it.icon) : h("span.gt-i"), h("span.gt-label", { text: it.label }), it.hint ? h("kbd", { text: it.hint }) : null, it.checked ? icon("check") : null);
  }));
}
