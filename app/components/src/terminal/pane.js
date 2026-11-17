// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// One terminal on screen: an xterm.js screen and the data socket of one session. A pane keeps running while it is hidden (a tab in the
// background), so switching is instant and a tab can tell that its program printed something. It reconnects by itself, with what the
// person typed meanwhile kept for the next connection.
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { openShell } from "./link.js";
import { typed, pasteData, clipboardWrite } from "./keys.js";
import { themeFor } from "./theme.js";

const MOST_QUEUED = 4096;
const PING_MS = 25000;

export class Pane extends EventTarget {
  /** CTX: { base, name, tickets, mods, prefs: () => ({fontSize, theme}), openLink(uri), root }. */
  constructor(ctx, session) {
    super();
    this.ctx = ctx; this.session = session;
    this.state = "connecting"; this.note = ""; this.ws = null; this.queue = ""; this.failures = 0; this.disposed = false; this.timer = null; this.ping = null; this.gone = false;
    this.cols = 0; this.rows = 0; this.output = 0; this.closedAt = 0;
    this.el = document.createElement("div");
    this.el.className = "gt-pane"; this.el.dataset.session = session; this.el.hidden = true;
    this.screen = document.createElement("div"); this.screen.className = "gt-screen";
    this.el.append(this.screen);
    ctx.root.append(this.el);
    const p = ctx.prefs();
    this.term = new Terminal({
      fontFamily: getComputedStyle(ctx.root).getPropertyValue("--font-mono").trim() || "ui-monospace, Menlo, Consolas, monospace",
      fontSize: p.fontSize, lineHeight: 1.15, cursorBlink: true, cursorStyle: "bar", scrollback: 2000, allowProposedApi: true,
      macOptionIsMeta: true, rightClickSelectsWord: true, smoothScrollDuration: 0, theme: themeFor(p.theme, ctx.root), overviewRuler: { width: 0 },
    });
    this.fit = new FitAddon();
    this.term.loadAddon(this.fit);
    this.term.loadAddon(new WebLinksAddon((event, uri) => ctx.openLink(uri)));
    this.term.loadAddon(new Unicode11Addon());
    this.term.unicode.activeVersion = "11";
    this.term.open(this.screen);
    try {
      const gl = new WebglAddon();
      gl.onContextLoss(() => gl.dispose());
      this.term.loadAddon(gl);
    } catch { /* the DOM renderer draws instead */ }
    this.term.onData((d) => this.input(d));
    this.term.onBinary((d) => this.input(d));
    this.term.onResize(() => this.sendSize());
    this.term.onBell(() => this.dispatchEvent(new Event("bell")));
    this.term.onTitleChange((t) => this.dispatchEvent(new CustomEvent("title", { detail: t })));
    this.term.parser.registerOscHandler(52, (data) => { const text = clipboardWrite(data); if (text !== null) navigator.clipboard?.writeText(text).catch(() => {}); return true; });
    this.term.attachCustomKeyEventHandler((e) => ctx.key(e, this));
    this.resizer = new ResizeObserver(() => this.refit());
    this.resizer.observe(this.screen);
    this.connect();
  }

  get bracketed() { return this.term.modes.bracketedPasteMode; }
  get application() { return this.term.modes.applicationCursorKeysMode; }
  get mouse() { return this.term.modes.mouseTrackingMode !== "none"; }

  setState(state, note = "") {
    this.state = state;
    this.note = note;
    this.el.dataset.s = state;
    this.dispatchEvent(new CustomEvent("state", { detail: state }));
  }

  // One socket at a time: a second call while a ticket is on its way returns.
  async connect() {
    if (this.disposed || this.ws || this.connecting) return;
    this.connecting = true;
    try { await this.dial(); } finally { this.connecting = false; }
  }

  async dial() {
    clearTimeout(this.timer);
    this.setState("connecting", this.failures ? "Reconnecting…" : "");
    this.refit(true);
    let ws;
    try { ws = await openShell(this.ctx.base, this.ctx.name, this.session, Math.max(this.term.cols, 20), Math.max(this.term.rows, 5), this.ctx.tickets); } catch (e) {
      this.failures++;
      return this.lost(String(e.message).includes("signed out") ? "Signed out. Reload to sign in." : "Cannot get a ticket for the terminal.", true);
    }
    if (this.disposed) { ws.close(); return; }
    this.ws = ws;
    this.openedAt = 0;
    ws.onopen = () => {
      this.openedAt = Date.now();
      this.failures = 0;
      this.setState("open");
      this.sendSize();
      this.flush();
      this.ping = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ ping: 1 })); }, PING_MS);
    };
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        try { const m = JSON.parse(e.data); if (m.error) this.setState("closed", m.error); } catch { /* not ours */ }
        return;
      }
      this.output += e.data.byteLength;
      this.term.write(new Uint8Array(e.data));
      this.dispatchEvent(new Event("output"));
    };
    ws.onclose = (e) => {
      clearInterval(this.ping);
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.disposed) return;
      this.closedAt = Date.now();
      // A clean close after the shell ended; the list says whether the session still exists.
      this.dispatchEvent(new CustomEvent("ended", { detail: e.code }));
      this.lost(this.state === "closed" && this.note ? this.note : "Disconnected.", false);
    };
    ws.onerror = () => {};
  }

  /** The connection is gone: say so, and try again unless the session ended. */
  lost(note, ticketProblem) {
    if (this.disposed) return;
    this.setState("closed", note);
    if (this.gone) return;
    const wait = Math.min(15000, 600 * 2 ** Math.min(this.failures++, 5));
    this.timer = setTimeout(() => this.connect(), ticketProblem && note.startsWith("Signed") ? 3600000 : wait);
  }

  /** Reconnect now: the page came back, the network did, or the person asked. */
  reconnect() {
    if (this.disposed) return;
    if (this.ws && this.ws.readyState === 1) return;
    this.ws?.close(); this.ws = null; this.failures = 0;
    this.connect();
  }

  /** Whether the socket still lives, after the page was away: a socket the phone dropped looks open until it is used. */
  probe() { if (this.ws && this.ws.readyState === 1) { try { this.ws.send(JSON.stringify({ ping: 1 })); } catch { this.reconnect(); } } else this.reconnect(); }

  sendSize() {
    if (this.ws?.readyState !== 1 || !this.term.cols) return;
    this.ws.send(JSON.stringify({ resize: [this.term.cols, this.term.rows] }));
  }

  refit(force = false) {
    if (this.disposed || this.el.hidden || !this.screen.clientWidth) return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      try { this.fit.fit(); } catch { return; }
      if (force || this.cols !== this.term.cols || this.rows !== this.term.rows) { this.cols = this.term.cols; this.rows = this.term.rows; this.sendSize(); }
    });
  }

  /** Typed or pasted bytes from the person: the key bar's armed modifiers apply to a single character. */
  input(data) {
    let out = data;
    if (data.length === 1 && this.ctx.mods.any()) out = typed(data, this.ctx.mods.take());
    // The window may ask first: typing at a scrolled screen goes back to the live one before the key lands.
    if (this.ctx.intercept?.(this, out)) return;
    this.send(out);
    this.dispatchEvent(new Event("typed"));
  }

  /** Bytes to the shell, or kept for the next connection. */
  send(data) {
    if (this.ws?.readyState === 1) { this.ws.send(new TextEncoder().encode(data)); return true; }
    this.queue = (this.queue + data).slice(-MOST_QUEUED);
    return false;
  }
  flush() { if (this.queue && this.ws?.readyState === 1) { this.ws.send(new TextEncoder().encode(this.queue)); this.queue = ""; } }

  paste(text) { if (text) this.send(pasteData(text, this.bracketed)); this.term.focus(); }
  selection() { return this.term.getSelection(); }
  clear() { this.term.clear(); this.send("\x0c"); }
  focus() { this.term.focus(); }
  blur() { this.term.blur(); }
  setFont(size) { this.term.options.fontSize = size; this.refit(true); }
  setTheme(name) { this.term.options.theme = themeFor(name, this.ctx.root); }
  /** The text on screen and in the screen's own history, a line each; the viewer of a person who wants to select it. */
  text(most = 4000) {
    const buffer = this.term.buffer.active;
    const lines = [];
    for (let i = Math.max(0, buffer.length - most); i < buffer.length; i++) lines.push(buffer.getLine(i)?.translateToString(true) ?? "");
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join("\n");
  }

  show() { this.el.hidden = false; this.refit(true); }
  hide() { this.el.hidden = true; }
  /** The session is gone for good (closed, or the shell ended). */
  end() { this.gone = true; clearTimeout(this.timer); }
  dispose() {
    this.disposed = true; this.gone = true;
    clearTimeout(this.timer); clearInterval(this.ping); cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    this.ws?.close();
    try { this.term.dispose(); } catch { /* the renderer may already be gone */ }
    this.el.remove();
  }
}
