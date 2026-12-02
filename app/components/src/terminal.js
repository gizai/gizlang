// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-terminal>: a Computer's terminals in the browser (app/components/src/terminal/). The screen is xterm.js; each terminal is a tmux session in
// the Computer, so it keeps running when the page, the network or the Cell agent goes away, and every device sees the same tabs. The Cell
// serves two sockets (stack/computer/agent.giz): one control socket for the Computer (the list of terminals, names, order, search, uploads)
// and a data socket for each terminal on screen. The page gives the element where to find them:
//   data-cell     the Cell's socket base (wss://console/_cell/HOST, or ws://host:port for a local console)
//   data-name     the Computer's name
//   data-tickets  the app's action that hands out tickets (60 s, one use each): POST with data-ask, it answers {tickets}
//   data-ask      the JSON the action takes (the Computer's team, name and view terminal)
//   data-first    the page's own first ticket
//   opener        (a property, set before the element joins the page) for a page of another site, in place of data-tickets: a function that
//                 answers what the action answers, from that page's own server
//   data-session  the terminal that opens when no other was chosen
// The server writes it empty, so a page that renders again keeps it as it is. data-s is "connecting", "open" or "closed".
import "@xterm/xterm/css/xterm.css";
import "./terminal/terminal.css";
import { h, icon, iconButton, Layer, menuList } from "./terminal/ui.js";
import { Tickets, Control, NoControl, direct } from "./terminal/link.js";
import { Pane } from "./terminal/pane.js";
import { Tabs } from "./terminal/tabs.js";
import { KeyBar, Compose } from "./terminal/keybar.js";
import { gestures } from "./terminal/touch.js";
import { Modifiers, shellQuote, tabTitles, newSessionId, ago } from "./terminal/keys.js";
import { themeFor } from "./terminal/theme.js";
import { load, save, History } from "./terminal/store.js";

const KEEP = 6;
const SHELLS = ["bash", "zsh", "sh", "fish", "dash", "ash"];
const SIZE = { min: 9, max: 28, first: 14 };
const THEMES = [["console", "Match the console"], ["dark", "Dark"], ["light", "Light"]];
const SHORTCUTS = [
  ["New terminal", "Alt+Shift+T"], ["Next / previous terminal", "Alt+Shift+→ / ←"], ["Search", "Ctrl+Shift+F"], ["Copy the selection", "Ctrl+Shift+C"],
  ["Paste", "Ctrl+Shift+V"], ["Larger / smaller / normal text", "Ctrl+= / Ctrl+- / Ctrl+0"], ["Select text while a program uses the mouse", "Hold Shift"],
];
const TOUCH_TIPS = ["Drag to scroll the history. Tap to type.", "Long press for the menu: copy, paste, select text.", "Pinch to change the size of the text.", "Drag a tab to move it."];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const coarse = () => matchMedia("(pointer: coarse)").matches;

class GizTerminal extends HTMLElement {
  connectedCallback() {
    if (this.started) return;
    this.started = true;
    try { this.start(); } catch (e) { console.error(e); this.replaceChildren(h("p.gt-fail", { role: "alert", text: `The terminal could not start: ${e.message}` })); }
  }

  disconnectedCallback() { this.stop(); }

  start() {
    const d = this.dataset;
    if (!d.cell || !d.name) throw new Error("this page does not say where the Computer is");
    this.unit = d.name; this.base = d.cell;
    this.home = d.home || "/home/user";
    this.scope = `${this.unit}:`;
    this.fallback = /^[a-z0-9_-]{1,63}$/.test(d.session || "") ? d.session : /^[a-z0-9_-]{1,63}$/.test(this.unit) ? this.unit : "main";
    this.font = Math.min(SIZE.max, Math.max(SIZE.min, +load("font", SIZE.first)));
    this.theme = load("theme", "console");
    this.keysPref = load("keys", null);
    this.awake = !!load("awake", false);
    this.mods = new Modifiers();
    this.history = new History(this.scope);
    this.tickets = new Tickets(d.tickets || "", d.ask || "{}", d.first || "", this.opener);
    this.single = direct(this.base);
    this.control = this.single ? new NoControl() : new Control(this.base, this.unit, this.tickets);
    this.sessions = []; this.known = new Set(); this.panes = new Map(); this.used = []; this.shown = []; this.active = "";
    this.unread = new Set(); this.seen = new Map(); this.hint = 0; this.listed = false; this.creating = false; this.full = false; this.lock = null;
    this.search = { open: false, query: "", count: 0 };
    this.build();
    this.listen();
    this.control.start();
    // The first list names the terminals; without it (an older Cell) the terminal still opens the one it knows.
    this.firstTimer = setTimeout(() => { if (!this.listed && !this.shown.length) this.openFirst([]); }, this.single ? 0 : 1500);
  }

  // A removed element closes everything it opened; inserted again, it starts again.
  stop() {
    this.started = false;
    clearTimeout(this.firstTimer);
    this.control?.stop();
    for (const p of this.panes.values()) p.dispose();
    this.panes.clear();
    this.lock?.release?.().catch(() => {});
    for (const off of this.offs || []) off();
    this.offs = [];
  }

  // ---- the DOM ----

  build() {
    this.tabs = new Tabs({
      select: (id) => this.openSession(id),
      close: (id) => this.closeSession(id),
      rename: (id) => this.renameSheet(id),
      reorder: (ids) => this.reorder(ids),
      menu: (id, e) => this.tabMenu(id, e),
    });
    this.chip = h("button.gt-chip", { type: "button", "aria-haspopup": "dialog", "aria-label": "Terminals", onclick: () => this.sessionsSheet() });
    this.status = h("div.gt-status", { role: "status", "aria-live": "polite", hidden: true });
    this.jump = h("button.gt-jump", { type: "button", hidden: true, onclick: () => this.latest() }, icon("jump"), "Latest");
    this.searchBar = this.buildSearch();
    this.drop = h("div.gt-drop", { hidden: true }, icon("upload"), h("p", { text: "Drop files to upload to the terminal's folder" }));
    this.stage = h("div.gt-stage", { dataset: { split: "0" } }, this.searchBar, this.jump, this.status, this.drop);
    this.keybar = new KeyBar({
      send: (b) => this.sendActive(b), mods: this.mods, pane: () => this.pane(this.active), paste: () => this.pasteClipboard(),
      compose: () => this.toggleCompose(), hideKeyboard: () => { this.pane(this.active)?.blur(); document.activeElement?.blur?.(); }, onchange: () => this.fit(),
    });
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.compose = new Compose({
      history: this.history, close: () => this.toggleCompose(false), listen: Recognition || null, lang: navigator.language || "en-US",
      send: (text, enter) => this.sendLine(text, enter),
    });
    this.btn = {
      add: iconButton("plus", "New terminal", () => this.newSession()),
      list: iconButton("list", "All terminals", (e) => this.sessionsSheet(e.currentTarget)),
      search: iconButton("search", "Search", () => this.openSearch()),
      split: iconButton("split", "Split view", () => this.toggleSplit(), { "aria-pressed": "false", class: "gt-btn gt-wide" }),
      type: iconButton("keyboard", "Type a line", () => this.toggleCompose(), { "aria-pressed": "false" }),
      full: iconButton("full", "Full screen", () => this.toggleFull(), { class: "gt-btn gt-wide" }),
      more: iconButton("more", "Menu", (e) => this.mainMenu(e.currentTarget), { "aria-haspopup": "menu" }),
    };
    this.bar = h("header.gt-bar", { role: "banner" }, this.chip, this.tabs.strip, this.btn.add, this.btn.list, this.btn.search, this.btn.split, this.btn.type, this.btn.full, this.btn.more);
    // One session: no tabs to add, list or split.
    if (this.single) for (const b of [this.chip, this.tabs.strip, this.btn.add, this.btn.list, this.btn.split]) b.hidden = true;
    this.root = h("div.gt", { dataset: { s: "connecting", keys: "0", compose: "0" } }, this.bar, this.stage, this.compose.el, this.keybar.el);
    this.toast = h("div.gt-toasts", { role: "status", "aria-live": "polite" });
    this.fileInput = h("input", { type: "file", multiple: true, hidden: true, onchange: () => { this.upload([...this.fileInput.files]); this.fileInput.value = ""; } });
    this.replaceChildren(this.root, this.toast, this.fileInput);
    this.layer = new Layer(this.root);
    this.ctx = {
      base: this.base, name: this.unit, tickets: this.tickets, mods: this.mods, root: this.stage, prefs: () => ({ fontSize: this.font, theme: this.theme }),
      openLink: (u) => window.open(u, "_blank", "noopener,noreferrer"), key: (e, pane) => this.onKey(e, pane), intercept: (pane, data) => this.intercept(pane, data),
    };
    this.applyKeys();
    this.paintTheme();
  }

  buildSearch() {
    const input = h("input", {
      type: "search", placeholder: "Search this terminal", "aria-label": "Search this terminal", autocomplete: "off", spellcheck: "false", enterkeyhint: "search",
      oninput: () => this.searchSoon(),
      onkeydown: (e) => {
        if (e.key === "Enter") { e.preventDefault(); this.searchStep(e.shiftKey ? "newer" : "older"); } else if (e.key === "Escape") { e.preventDefault(); this.closeSearch(); }
      },
    });
    this.searchInput = input;
    this.searchCount = h("span.gt-count", { "aria-live": "polite" });
    return h("div.gt-search", { hidden: true, role: "search" }, input, this.searchCount,
      iconButton("up", "Previous match (older)", () => this.searchStep("older")),
      iconButton("down", "Next match (newer)", () => this.searchStep("newer")),
      iconButton("x", "Close search", () => this.closeSearch()));
  }

  listen() {
    const on = (target, ev, fn, opt) => { target.addEventListener(ev, fn, opt); (this.offs ||= []).push(() => target.removeEventListener(ev, fn, opt)); };
    this.control.addEventListener("sessions", (e) => this.onSessions(e.detail));
    this.control.addEventListener("state", (e) => { this.controlState = e.detail; this.paintStatus(); });
    this.control.addEventListener("problem", (e) => this.say(e.detail));
    this.control.addEventListener("signedout", () => this.say("Signed out. Reload the page to sign in again."));
    const wake = () => { this.control.poke(); for (const p of this.panes.values()) if (this.shown.includes(p.session)) p.probe(); this.wantLock(); };
    on(document, "visibilitychange", () => { if (document.visibilityState === "visible") wake(); });
    on(window, "online", wake);
    on(window, "pageshow", (e) => { if (e.persisted) wake(); });
    on(window, "offline", () => this.paintStatus());
    on(document, "fullscreenchange", () => { this.full = !!document.fullscreenElement || this.pseudo; this.paintFull(); this.fit(); });
    on(window, "hashchange", () => { const ids = this.hashIds(); if (ids[0] && ids[0] !== this.active) this.openSession(ids[0]); });
    if (window.visualViewport) { on(window.visualViewport, "resize", () => this.viewport()); on(window.visualViewport, "scroll", () => this.viewport()); }
    on(window, "resize", () => this.fit());
    on(matchMedia("(prefers-color-scheme: dark)"), "change", () => this.paintTheme());
    const mo = new MutationObserver(() => this.paintTheme());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    (this.offs ||= []).push(() => mo.disconnect());
    const sized = new ResizeObserver(() => { this.splitLayout(); this.fit(); });
    sized.observe(this.stage);
    (this.offs ||= []).push(() => sized.disconnect());
    // Files: dropped on the screen or pasted.
    on(this.stage, "dragenter", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); this.drop.hidden = false; } });
    on(this.stage, "dragover", (e) => { if (!this.drop.hidden) e.preventDefault(); });
    on(this.stage, "dragleave", (e) => { if (e.target === this.drop || !this.stage.contains(e.relatedTarget)) this.drop.hidden = true; });
    on(this.stage, "drop", (e) => { if (!this.drop.hidden) { e.preventDefault(); this.drop.hidden = true; this.upload([...e.dataTransfer.files]); } });
    on(this.stage, "paste", (e) => { const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); e.stopPropagation(); this.upload(files); } }, true);
    on(this.stage, "contextmenu", (e) => { e.preventDefault(); this.contextMenu(e.clientX, e.clientY); });
    on(this.stage, "wheel", (e) => { if (e.deltaY < 0) this.scrolled(true); }, { passive: true });
    on(this.stage, "focusin", (e) => { const p = e.target.closest?.(".gt-pane"); if (p && p.dataset.session !== this.active && this.shown.includes(p.dataset.session)) this.setActive(p.dataset.session); });
    this.offs.push(gestures(this.stage, {
      pane: () => this.pane(this.active), lineHeight: () => Math.round(this.font * 1.15), fontSize: () => this.font, setFont: (px) => this.setFont(px),
      menu: (x, y) => this.contextMenu(x, y), focus: () => this.focusTerminal(), scrolled: (up) => this.scrolled(up),
    }));
    if (this.awake) this.wantLock();
  }

  // ---- sessions ----

  pane(id) { return this.panes.get(id) || null; }

  /** The terminal ID, made if it is not there; the least recently shown ones beyond KEEP are let go (tmux keeps their shells). */
  ensurePane(id) {
    let p = this.panes.get(id);
    if (p) return p;
    p = new Pane(this.ctx, id);
    p.scrolled = !!this.sessions.find((s) => s.id === id)?.scrolled;
    this.panes.set(id, p);
    p.addEventListener("state", () => { this.paintTabs(); if (id === this.active) this.paintStatus(); });
    p.addEventListener("output", () => { if (!this.shown.includes(id) && p.openedAt && Date.now() - p.openedAt > 1500 && !this.unread.has(id)) { this.unread.add(id); this.paintTabs(); } });
    p.addEventListener("bell", () => this.bell(id));
    p.addEventListener("ended", () => this.ended(id));
    while (this.panes.size > KEEP) {
      const idle = [...this.panes.keys()].find((k) => !this.shown.includes(k) && k !== id);
      if (!idle) break;
      this.dropPane(idle);
    }
    return p;
  }

  dropPane(id) { this.panes.get(id)?.dispose(); this.panes.delete(id); }

  hashIds() { const m = /[#&]t=([a-z0-9_,-]+)/.exec(location.hash); return m ? m[1].split(",").filter(Boolean).slice(0, 2) : []; }
  writeHash() { try { history.replaceState(null, "", `${location.pathname}${location.search}#t=${this.shown.join(",")}`); } catch { /* the address stays */ } }

  onSessions({ sessions, now }) {
    this.sessions = sessions; this.clock = now; this.listed = true;
    const ids = sessions.map((s) => s.id);
    for (const s of sessions) {
      this.known.add(s.id);
      const p = this.panes.get(s.id);
      if (p) p.scrolled = s.scrolled;
      if (s.id === this.active) this.seen.set(s.id, s.activity);
    }
    for (const id of [...this.panes.keys()]) if (this.known.has(id) && !ids.includes(id)) this.removed(id);
    if (!this.shown.length && !this.opening) this.openFirst(sessions);
    else if (!this.sessions.length && !this.creating) this.newSession();
    this.paintTabs();
    this.paintJump();
  }

  openFirst(sessions) {
    this.opening = true;
    const wanted = [...this.hashIds(), load("last", "", this.scope), this.fallback].find((id) => id && sessions.some((s) => s.id === id));
    const id = wanted || sessions[0]?.id;
    if (id) { const second = this.hashIds()[1]; this.openSession(id); if (second && second !== id && sessions.some((s) => s.id === second)) this.openSession(second, 1); return; }
    // Nothing exists yet: the first terminal is the Computer's own.
    if (this.listed) this.newSession(); else this.openSession(this.fallback);
  }

  setActive(id) {
    this.active = id;
    this.unread.delete(id);
    const s = this.sessions.find((x) => x.id === id);
    if (s) this.seen.set(id, s.activity);
    this.used = [id, ...this.used.filter((x) => x !== id)];
    save("last", id, this.scope);
    this.paintTabs(); this.paintStatus(); this.paintJump();
    for (const el of this.stage.querySelectorAll(".gt-pane")) el.dataset.focus = el.dataset.session === id ? "1" : "0";
  }

  /** Bring terminal ID to the screen: in the first slot, or in the second (split view). */
  openSession(id, slot = 0) {
    this.opening = true;
    const p = this.ensurePane(id);
    const shown = [...this.shown];
    if (this.shown.length > 1 || slot === 1) { shown[slot === 1 || this.shown.indexOf(this.active) === 1 ? 1 : 0] = id; } else shown[0] = id;
    this.shown = [...new Set(shown.filter(Boolean))].slice(0, 2);
    for (const q of this.panes.values()) { if (this.shown.includes(q.session)) q.show(); else q.hide(); }
    this.stage.dataset.split = this.shown.length > 1 ? this.splitMode() : "0";
    this.btn.split.setAttribute("aria-pressed", String(this.shown.length > 1));
    this.setActive(id);
    this.writeHash();
    this.fit();
    if (!this.layer.isOpen) p.focus();
    return p;
  }

  splitMode() { return this.stage.clientWidth >= 900 ? "row" : "col"; }
  splitLayout() { if (this.shown.length > 1) this.stage.dataset.split = this.splitMode(); }

  toggleSplit() {
    if (this.shown.length > 1) {
      const keep = this.active;
      this.shown = [keep];
      for (const q of this.panes.values()) { if (q.session === keep) q.show(); else q.hide(); }
      this.stage.dataset.split = "0";
      this.btn.split.setAttribute("aria-pressed", "false");
      this.writeHash(); this.fit(); this.pane(keep)?.focus();
      return;
    }
    const here = this.active;
    const other = this.sessions.find((s) => s.id !== here);
    if (!other) { Promise.resolve(this.newSession({ slot: 1 })).then(() => this.setActive(here)); return; }
    this.shown = [here, other.id];
    this.ensurePane(other.id);
    for (const q of this.panes.values()) { if (this.shown.includes(q.session)) q.show(); else q.hide(); }
    this.stage.dataset.split = this.splitMode();
    this.btn.split.setAttribute("aria-pressed", "true");
    this.unread.delete(other.id);
    this.setActive(here);
    this.writeHash(); this.fit(); this.pane(here)?.focus();
  }

  async newSession({ slot = 0 } = {}) {
    if (this.creating) return;
    this.creating = true;
    const id = newSessionId();
    const here = this.sessions.find((s) => s.id === this.active);
    try {
      if (this.control.open) await this.control.request("new", { session: id, cwd: here?.cwd || "" });
    } catch (e) { this.say(e.message); }
    this.creating = false;
    return this.openSession(id, slot);
  }

  async closeSession(id, ask = true) {
    const s = this.sessions.find((x) => x.id === id);
    if (ask && s && !SHELLS.includes(s.command) && s.command) {
      if (!(await this.confirm(`Close ${this.titleOf(id)}?`, `${s.command} is running in it and will stop.`, "Close terminal"))) return;
    }
    try { await this.control.request("close", { session: id }); } catch (e) { this.say(e.message); return; }
    this.removed(id);
  }

  async closeAll() {
    if (!(await this.confirm("Close all terminals?", "Everything running in them stops.", "Close all"))) return;
    for (const s of this.sessions) { try { await this.control.request("close", { session: s.id }); } catch (e) { this.say(e.message); } }
    for (const s of [...this.sessions]) this.removed(s.id, true);
    this.newSession();
  }

  /** Terminal ID is gone (closed here, closed from another device, or its shell ended). */
  removed(id, quiet = false) {
    this.dropPane(id);
    this.known.delete(id); this.unread.delete(id); this.seen.delete(id);
    this.sessions = this.sessions.filter((s) => s.id !== id);
    this.shown = this.shown.filter((x) => x !== id);
    this.used = this.used.filter((x) => x !== id);
    if (quiet) return;
    if (!this.shown.length) {
      const next = this.used.find((x) => this.sessions.some((s) => s.id === x)) || this.sessions[0]?.id;
      if (next) this.openSession(next); else this.newSession();
    } else { this.stage.dataset.split = "0"; for (const q of this.panes.values()) if (this.shown.includes(q.session)) q.show(); this.setActive(this.shown[0]); this.writeHash(); this.fit(); }
    this.paintTabs();
  }

  /** A data socket closed: if its terminal is gone (the shell exited), say so and move on; else it reconnects. */
  async ended(id) {
    this.control.refresh();
    await sleep(900);
    const p = this.panes.get(id);
    if (!p || !this.listed || !this.control.open) return;
    if (this.known.has(id) && !this.sessions.some((s) => s.id === id)) this.removed(id);
  }

  async reorder(ids) {
    const rest = this.sessions.filter((s) => !ids.includes(s.id)).map((s) => s.id);
    const all = [...ids, ...rest];
    this.sessions = all.map((id) => this.sessions.find((s) => s.id === id)).filter(Boolean);
    this.paintTabs();
    try { await this.control.request("order", { sessions: all }); } catch (e) { this.say(e.message); }
  }

  async rename(id, title) {
    const s = this.sessions.find((x) => x.id === id);
    if (s) { s.title = title; s.manual = !!title; this.paintTabs(); }
    try { await this.control.request("rename", { session: id, title }); } catch (e) { this.say(e.message); }
  }

  titleOf(id) { const i = this.sessions.findIndex((s) => s.id === id); return i < 0 ? "Terminal" : tabTitles(this.sessions, this.home)[i]; }

  // ---- painting ----

  paintTabs() {
    const titles = tabTitles(this.sessions, this.home);
    const items = this.sessions.map((s, i) => {
      const p = this.panes.get(s.id);
      const behind = !this.shown.includes(s.id) && (this.unread.has(s.id) || ((this.seen.get(s.id) ?? s.activity) < s.activity && this.seen.has(s.id)));
      return { id: s.id, title: titles[i], state: p ? p.state : "idle", unread: behind, active: s.id === this.active };
    });
    if (this.active && !items.some((i) => i.id === this.active)) items.push({ id: this.active, title: "Terminal", state: this.panes.get(this.active)?.state || "connecting", unread: false, active: true });
    this.tabs.render(items);
    const cur = items.find((i) => i.active);
    this.chip.replaceChildren(h("span.gt-dot", { dataset: { state: cur?.state || "idle" } }), h("span.gt-title", { text: cur?.title || "Terminal" }), ...(items.length > 1 ? [h("span.gt-n", { text: String(items.length) })] : []), icon("down"));
    this.chip.dataset.unread = items.some((i) => i.unread) ? "1" : "0";
    const s = this.pane(this.active)?.state || "connecting";
    this.root.dataset.s = this.dataset.s = s;
  }

  paintStatus() {
    const p = this.pane(this.active);
    let text = "", action = null;
    if (!navigator.onLine) text = "You are offline. What you type is kept until the connection is back.";
    else if (p && p.state === "closed") { text = p.note || "Disconnected."; action = ["Reconnect", () => p.reconnect()]; } else if (p && p.state === "connecting" && p.failures) text = "Reconnecting…";
    else if (this.controlState === "unavailable") text = "";
    this.status.hidden = !text;
    this.status.replaceChildren(...(text ? [h("span", { text }), ...(action ? [h("button", { type: "button", text: action[0], onclick: action[1] })] : [])] : []));
    this.root.dataset.s = this.dataset.s = p ? p.state : "connecting";
  }

  paintJump() {
    const s = this.sessions.find((x) => x.id === this.active);
    this.jump.hidden = !((s && s.scrolled) || (this.hint && Date.now() - this.hint < 4000));
  }

  paintFull() { this.root.dataset.full = this.full ? "1" : "0"; this.btn.full.replaceChildren(icon(this.full ? "unfull" : "full")); this.btn.full.setAttribute("aria-label", this.full ? "Leave full screen" : "Full screen"); }

  paintTheme() {
    const t = themeFor(this.theme, this);
    this.style.setProperty("--gt-bg", t.background);
    this.style.setProperty("--gt-fg", t.foreground);
    for (const p of this.panes.values()) p.setTheme(this.theme);
  }

  applyKeys() {
    const on = this.keysPref === null ? coarse() : !!this.keysPref;
    this.keybar.el.hidden = !on;
    this.root.dataset.keys = on ? "1" : "0";
    this.fit();
  }

  say(text, ms = 4000) {
    const t = h("div.gt-toast", { text });
    this.toast.append(t);
    setTimeout(() => t.remove(), ms);
    return t;
  }

  bell(id) {
    const el = this.pane(id)?.el;
    if (el) { el.dataset.bell = "1"; setTimeout(() => el.removeAttribute("data-bell"), 220); }
    if (id !== this.active) { this.unread.add(id); this.paintTabs(); }
  }

  fit() { for (const id of this.shown) this.panes.get(id)?.refit(true); }

  // ---- the phone's keyboard: the page's height follows the part of the screen the keyboard leaves ----

  viewport() {
    const vv = window.visualViewport;
    const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop);
    if (covered > 100 && coarse()) {
      const top = this.getBoundingClientRect().top + window.scrollY;
      this.style.setProperty("--gt-h", `${Math.max(160, Math.floor(vv.height - Math.max(0, top - window.scrollY) - 0))}px`);
      this.root.dataset.kb = "1";
      if (window.scrollY > 0 || vv.offsetTop > 0) window.scrollTo(0, 0);
    } else { this.style.removeProperty("--gt-h"); this.root.dataset.kb = "0"; }
    this.fit();
  }

  // ---- input ----

  /** Typing at a scrolled screen returns to the live one first, so a key lands in the shell and not in tmux's scroll mode. */
  intercept(pane, data) {
    const scrolled = pane.scrolled || (this.hint && Date.now() - this.hint < 4000 && pane.session === this.active);
    if (!scrolled || data.length === 0) return false;
    const printable = data[0] >= " " && data[0] !== "\x7f";
    if (!(printable || data[0] === "\r" || data === "\x1b")) return false;
    this.hint = 0; pane.scrolled = false;
    this.control.request("latest", { session: pane.session }).catch(() => {}).then(() => { if (data !== "\x1b" && data !== "q") pane.send(data); });
    this.paintJump();
    return true;
  }

  sendActive(bytes) { const p = this.pane(this.active); if (p) { if (!this.intercept(p, bytes)) p.send(bytes); } }

  /** A composed line to the terminal; ENTER presses Return after it. */
  sendLine(text, enter) {
    const p = this.pane(this.active);
    if (!p) return;
    const body = text.includes("\n") ? p.bracketed ? text : text.replace(/\n/g, "\r") : text;
    if (text) this.sendActive(text.includes("\n") && p.bracketed ? `\x1b[200~${text.replace(/\r?\n/g, "\r")}\x1b[201~` : body);
    if (enter) this.sendActive("\r");
  }

  async pasteClipboard() {
    const p = this.pane(this.active);
    try {
      const text = await navigator.clipboard.readText();
      if (text) p.paste(text);
    } catch { this.say("The browser did not allow reading the clipboard. Use the paste shortcut of your keyboard.", 5000); }
  }

  async copySelection() {
    const p = this.pane(this.active);
    const text = p?.selection();
    if (!text) { this.say("Nothing is selected."); return; }
    try { await navigator.clipboard.writeText(text); this.say("Copied"); } catch { this.say("The browser did not allow copying."); }
  }

  focusTerminal() { if (this.compose.el.hidden) this.pane(this.active)?.focus(); else this.compose.focus(); }

  onKey(e, pane) {
    if (e.type !== "keydown") return true;
    const accel = e.ctrlKey || e.metaKey;
    const key = e.key;
    if ((e.metaKey && !e.ctrlKey && key.toLowerCase() === "c") || (e.ctrlKey && e.shiftKey && key.toLowerCase() === "c")) {
      if (pane.selection()) { e.preventDefault(); this.copySelection(); }
      return false;
    }
    if ((e.metaKey && !e.ctrlKey && key.toLowerCase() === "v") || (e.ctrlKey && e.shiftKey && key.toLowerCase() === "v")) return false;
    if ((e.metaKey && !e.ctrlKey && key.toLowerCase() === "f") || (e.ctrlKey && e.shiftKey && key.toLowerCase() === "f")) { e.preventDefault(); this.openSearch(); return false; }
    if (accel && !e.altKey && (key === "=" || key === "+")) { e.preventDefault(); this.setFont(this.font + 1); return false; }
    if (accel && !e.altKey && key === "-") { e.preventDefault(); this.setFont(this.font - 1); return false; }
    if (accel && !e.altKey && key === "0") { e.preventDefault(); this.setFont(SIZE.first); return false; }
    if (e.altKey && e.shiftKey && !accel) {
      if (e.code === "KeyT") { e.preventDefault(); this.newSession(); return false; }
      if (e.code === "ArrowRight" || e.code === "ArrowLeft") { e.preventDefault(); this.step(e.code === "ArrowRight" ? 1 : -1); return false; }
    }
    return true;
  }

  step(by) {
    const ids = this.sessions.map((s) => s.id);
    const at = ids.indexOf(this.active);
    const next = ids[(at + by + ids.length) % ids.length];
    if (next && next !== this.active) this.openSession(next, this.shown.indexOf(this.active) === 1 ? 1 : 0);
  }

  setFont(px) {
    this.font = Math.min(SIZE.max, Math.max(SIZE.min, Math.round(px)));
    save("font", this.font);
    for (const p of this.panes.values()) p.setFont(this.font);
  }

  scrolled(up) { if (up) { this.hint = Date.now(); this.paintJump(); } else this.paintJump(); }
  async latest() { this.hint = 0; this.jump.hidden = true; try { await this.control.request("latest", { session: this.active }); } catch { /* it was live */ } const p = this.pane(this.active); if (p) p.scrolled = false; p?.focus(); }

  // ---- search ----

  openSearch() {
    this.search.open = true;
    this.searchBar.hidden = false;
    this.searchInput.focus();
    this.searchInput.select();
  }
  closeSearch() {
    this.search.open = false; this.searchBar.hidden = true;
    clearTimeout(this.searchTimer);
    if (this.search.query) this.latest();
    this.search.query = "";
    this.pane(this.active)?.focus();
  }
  searchSoon() { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => this.searchStep("first"), 280); }
  async searchStep(step) {
    const q = this.searchInput.value;
    this.search.query = q;
    if (!q) { this.searchCount.textContent = ""; return; }
    try {
      await this.control.request("search", { session: this.active, query: q, step: step === "first" ? "first" : this.search.started ? step : "first" });
      this.search.started = true;
      const r = await this.control.request("count", { session: this.active, query: q });
      this.searchCount.textContent = r.count ? `${r.count} line${r.count === 1 ? "" : "s"}` : "No matches";
    } catch (e) { this.searchCount.textContent = e.message; }
  }

  // ---- files ----

  chooseFiles() { this.fileInput.click(); }
  async upload(files) {
    if (!files.length) return;
    const session = this.active;
    for (const f of files) {
      const file = f.name && f.name !== "image.png" ? f : new File([f], `pasted-${new Date().toISOString().replace(/[:.]/g, "-")}.${(f.type.split("/")[1] || "bin").replace("jpeg", "jpg")}`, { type: f.type });
      const t = this.say(`Uploading ${file.name}…`, 120000);
      try {
        const r = await this.control.upload(session, file, (x) => { t.textContent = `Uploading ${file.name} ${Math.round(x * 100)}%`; });
        t.remove();
        this.say(`Uploaded to ${r.path}`);
        this.pane(session)?.send(`${shellQuote(r.path)} `);
      } catch (e) { t.remove(); this.say(`Could not upload ${file.name}: ${e.message}`, 6000); }
    }
  }

  // ---- full screen, wake lock, compose ----

  async toggleFull() {
    if (this.full) {
      this.pseudo = false;
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      this.full = false; this.paintFull(); this.fit(); return;
    }
    this.full = true; this.pseudo = true;
    this.paintFull();
    try { await this.requestFullscreen({ navigationUI: "hide" }); this.pseudo = false; } catch { /* the page fills the window instead (a phone browser) */ }
    this.fit();
  }

  async wantLock() {
    if (!this.awake || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try { this.lock = await navigator.wakeLock.request("screen"); } catch { /* the battery saver said no */ }
  }
  toggleAwake() {
    this.awake = !this.awake; save("awake", this.awake);
    if (this.awake) this.wantLock(); else { this.lock?.release?.().catch(() => {}); this.lock = null; }
  }

  toggleCompose(on = this.compose.el.hidden) {
    this.compose.el.hidden = !on;
    this.root.dataset.compose = on ? "1" : "0";
    this.btn.type.setAttribute("aria-pressed", String(on));
    if (on) { this.compose.focus(); } else { this.compose.stop(); this.pane(this.active)?.focus(); }
    this.fit();
  }

  // ---- menus and sheets ----

  openLink(uri) { window.open(uri, "_blank", "noopener,noreferrer"); }

  contextMenu(x, y) {
    const p = this.pane(this.active);
    const anchor = { getBoundingClientRect: () => ({ bottom: y, right: x, left: x, top: y }) };
    this.layer.open(menuList([
      { label: "Copy", icon: "copy", run: () => this.copySelection(), disabled: !p?.selection() },
      { label: "Paste", icon: "paste", run: () => this.pasteClipboard() },
      { label: "Select text…", icon: "select", run: () => this.selectSheet() },
      "-",
      { label: "Search", icon: "search", run: () => this.openSearch() },
      { label: "Upload files…", icon: "upload", run: () => this.chooseFiles() },
      { label: "Clear screen", icon: "eraser", run: () => p?.clear() },
      { label: "New terminal", icon: "plus", run: () => this.newSession() },
      { label: "More…", icon: "more", run: () => this.mainMenu(this.btn.more) },
    ], this.layer), { anchor, label: "Terminal menu", onclose: () => p?.focus() });
  }

  tabMenu(id, e) {
    this.layer.open(menuList([
      { label: "Rename…", icon: "edit", run: () => this.renameSheet(id) },
      { label: "Move left", icon: "left", disabled: this.sessions.findIndex((s) => s.id === id) <= 0, run: () => this.move(id, -1) },
      { label: "Move right", icon: "right", disabled: this.sessions.findIndex((s) => s.id === id) >= this.sessions.length - 1, run: () => this.move(id, 1) },
      { label: "Show in the second pane", icon: "split", run: () => this.openSession(id, 1) },
      "-",
      { label: "Close terminal", icon: "x", danger: true, run: () => this.closeSession(id) },
    ], this.layer), { anchor: { getBoundingClientRect: () => ({ bottom: e.clientY, right: e.clientX, left: e.clientX, top: e.clientY }) }, label: "Terminal" });
  }

  move(id, by) {
    const ids = this.sessions.map((s) => s.id);
    const at = ids.indexOf(id), to = at + by;
    if (to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(at, 1)[0]);
    this.reorder(ids);
  }

  mainMenu(anchor) {
    const p = this.pane(this.active);
    this.layer.open(menuList([
      { head: this.titleOf(this.active) },
      { label: "New terminal", icon: "plus", hint: "Alt+Shift+T", run: () => this.newSession() },
      { label: "All terminals…", icon: "list", run: () => this.sessionsSheet() },
      { label: "Split view", icon: "split", checked: this.shown.length > 1, run: () => this.toggleSplit() },
      { label: "Rename…", icon: "edit", run: () => this.renameSheet(this.active) },
      { label: "Close terminal", icon: "x", run: () => this.closeSession(this.active) },
      "-",
      { label: "Search", icon: "search", hint: "Ctrl+Shift+F", run: () => this.openSearch() },
      { label: "Copy", icon: "copy", hint: "Ctrl+Shift+C", run: () => this.copySelection() },
      { label: "Paste", icon: "paste", hint: "Ctrl+Shift+V", run: () => this.pasteClipboard() },
      { label: "Select text…", icon: "select", run: () => this.selectSheet() },
      { label: "Upload files…", icon: "upload", run: () => this.chooseFiles() },
      { label: "Type a line", icon: "keyboard", checked: !this.compose.el.hidden, run: () => this.toggleCompose() },
      { label: "Key bar", icon: "keyboard", checked: !this.keybar.el.hidden, run: () => { this.keysPref = this.keybar.el.hidden; save("keys", this.keysPref); this.applyKeys(); } },
      "-",
      { label: "Larger text", icon: "font", hint: "Ctrl+=", run: () => this.setFont(this.font + 1) },
      { label: "Smaller text", icon: "font", hint: "Ctrl+-", run: () => this.setFont(this.font - 1) },
      { label: "Theme…", icon: "theme", run: () => this.themeSheet() },
      { label: "Keep the screen on", icon: "awake", checked: this.awake, disabled: !("wakeLock" in navigator), run: () => this.toggleAwake() },
      { label: this.full ? "Leave full screen" : "Full screen", icon: this.full ? "unfull" : "full", run: () => this.toggleFull() },
      "-",
      { label: "Clear screen", icon: "eraser", run: () => p?.clear() },
      { label: "Reconnect", icon: "reconnect", run: () => { this.control.poke(); p?.reconnect(); } },
      { label: "Fit to this window", icon: "full", run: () => p?.refit(true) },
      "-",
      { label: "Close all terminals", icon: "trash", danger: true, run: () => this.closeAll() },
      { label: "Help", icon: "help", run: () => this.helpSheet() },
    ], this.layer), { anchor, label: "Terminal menu", onclose: () => p?.focus() });
  }

  sheet(title, body, { anchor, wide = false, onclose } = {}) {
    return this.layer.open(h("div.gt-sheet", {}, h("header", {}, h("h2", { text: title }), iconButton("x", "Close", () => this.layer.close())), body), { anchor, label: title, wide, onclose });
  }

  sessionsSheet(anchor) {
    const titles = tabTitles(this.sessions, this.home);
    const rows = this.sessions.map((s, i) => h("div.gt-srow", { dataset: { active: s.id === this.active ? "1" : "0" } },
      h("button.gt-sbtn", { type: "button", onclick: () => { this.layer.close(); this.openSession(s.id); } },
        h("span.gt-dot", { dataset: { state: this.panes.get(s.id)?.state || "idle" } }),
        h("span.gt-stext", {}, h("b", { text: titles[i] }), h("small", { text: [s.cwd.replace(this.home, "~"), s.command !== "bash" ? s.command : "", ago(s.activity, this.clock || Date.now() / 1000), s.attached > 1 ? `${s.attached} devices` : ""].filter(Boolean).join(" · ") }))),
      iconButton("edit", `Rename ${titles[i]}`, () => this.renameSheet(s.id)),
      iconButton("x", `Close ${titles[i]}`, () => { this.layer.close(); this.closeSession(s.id); })));
    this.sheet("Terminals", h("div.gt-slist", {}, rows.length ? rows : h("p.gt-empty", { text: "No terminals yet." }), h("button.gt-primary", { type: "button", onclick: () => { this.layer.close(); this.newSession(); } }, icon("plus"), "New terminal")), { anchor, wide: true });
  }

  renameSheet(id) {
    const s = this.sessions.find((x) => x.id === id);
    const input = h("input", { type: "text", value: s?.manual ? s.title : this.titleOf(id), maxlength: "60", "aria-label": "Name", autofocus: true, autocomplete: "off", spellcheck: "false" });
    const save = () => { this.layer.close(); this.rename(id, input.value.trim()); };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } });
    this.sheet("Rename terminal", h("div.gt-form", {}, input, h("div.gt-actions", {}, h("button", { type: "button", onclick: () => { this.layer.close(); this.rename(id, ""); }, text: "Use the folder name" }), h("button.gt-primary", { type: "button", onclick: save, text: "Save" }))));
    queueMicrotask(() => input.select());
  }

  confirm(title, text, action) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      this.sheet(title, h("div.gt-form", {}, h("p", { text }), h("div.gt-actions", {}, h("button", { type: "button", onclick: () => { this.layer.close(); }, text: "Cancel" }, ), h("button.gt-primary.gt-danger", { type: "button", onclick: () => { finish(true); this.layer.close(); }, text: action }))), { onclose: () => finish(false) });
    });
  }

  themeSheet() {
    this.sheet("Theme", menuList(THEMES.map(([id, label]) => ({ label, icon: "theme", checked: this.theme === id, run: () => { this.theme = id; save("theme", id); this.paintTheme(); } })), this.layer));
  }

  /** The text of the screen and its history as a page the phone's own selection works on. */
  selectSheet() {
    const p = this.pane(this.active);
    const text = p ? p.text() : "";
    const pre = h("pre.gt-selectable", { tabindex: "0", text });
    this.sheet("Select text", h("div.gt-selection", {}, pre, h("div.gt-actions", {}, h("button", { type: "button", text: "Copy all", onclick: async () => { try { await navigator.clipboard.writeText(text); this.say("Copied"); } catch { this.say("The browser did not allow copying."); } this.layer.close(); } }), h("button.gt-primary", { type: "button", text: "Done", onclick: () => this.layer.close() }))), { wide: true });
    queueMicrotask(() => { pre.scrollTop = pre.scrollHeight; });
  }

  helpSheet() {
    this.sheet("Terminals", h("div.gt-help", {},
      h("p", { text: "Each terminal keeps running in your Computer when this page closes. Open the Computer on another device and the same terminals are there." }),
      h("dl", {}, SHORTCUTS.flatMap(([a, b]) => [h("dt", { text: a }), h("dd", {}, h("kbd", { text: b }))])),
      h("ul", {}, TOUCH_TIPS.map((t) => h("li", { text: t })))), { wide: true });
  }

  // ---- for tests and scripts ----

  /** The text of the terminal in front. */
  text() { return this.pane(this.active)?.text(1000) ?? ""; }
  /** Type as a person would. */
  type(text) { this.sendActive(text); }
}

customElements.define("giz-terminal", GizTerminal);
