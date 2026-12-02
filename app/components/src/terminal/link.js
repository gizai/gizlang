// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The two kinds of WebSocket to a Cell: one control socket for a Computer (the list of terminals, their names and order, uploads) and one
// data socket for each terminal on screen. The page's app hands out tickets (60 s, one use each) because a browser cannot sign a call: its
// action (POST URL with the JSON ASK) answers {"tickets": [...]}. The control socket and every reconnect take a fresh one.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** What the app answers for a Computer (the value of its action: tickets, or the addresses of a desktop's sound). The page's own app is
 * asked at URL (POST with the JSON ASK). A page of another site cannot call that app from a browser: it gives the element OPENER, a
 * function that answers the same value from its own server. */
export async function asked(url, ask, opener) {
  if (opener) return (await opener()) || {};
  const reply = await fetch(url, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { accept: "application/json", "content-type": "application/json" }, body: ask });
  if (reply.status === 401 || reply.status === 403) throw new Error("signed out");
  const body = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(body.message || `the app answered ${reply.status}`);
  return body.value || {};
}

/** Tickets: the page's own first one, then batches from the app (asked). A ticket the Cell would refuse for age is not handed out. */
export class Tickets {
  // The page's own ticket was signed as the page was made: it counts from the start of the navigation (performance.now() is 0 there).
  constructor(url, ask, first, opener) { this.url = url; this.ask = ask; this.opener = opener; this.pool = first ? [{ t: first, at: performance.now() }] : []; this.fetching = null; }
  fresh() { const now = performance.now(); this.pool = this.pool.filter((e) => now - e.at < 45000); }
  async take() {
    this.fresh();
    if (this.pool.length === 0) await this.refill();
    const e = this.pool.shift();
    if (!e) throw new Error("no ticket for the terminal");
    return e.t;
  }
  async refill() {
    this.fetching ||= (async () => {
      try {
        const value = await asked(this.url, this.ask, this.opener);
        const at = performance.now();
        for (const t of value.tickets || []) this.pool.push({ t, at });
      } finally { this.fetching = null; }
    })();
    await this.fetching;
  }
}

function url(base, path, params) {
  return `${base}${path}?${Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}

/** The control socket: events `sessions` ({sessions, now}), `state` ("open" | "down" | "unavailable"), and `signedout`. Reconnects itself. */
export class Control extends EventTarget {
  constructor(base, name, tickets) {
    super();
    this.base = base; this.name = name; this.tickets = tickets;
    this.ws = null; this.next = 1; this.waiting = new Map(); this.stopped = false; this.failures = 0; this.open = false;
  }
  start() { if (!this.stopped && !this.ws) this.connect(); }
  // One socket at a time: a second call while a ticket is on its way returns.
  async connect() {
    if (this.ws || this.connecting) return;
    this.connecting = true;
    try { await this.dial(); } finally { this.connecting = false; }
  }
  async dial() {
    let ticket;
    try { ticket = await this.tickets.take(); } catch (e) {
      if (String(e.message).includes("signed out")) { this.dispatchEvent(new Event("signedout")); return; }
      return this.retry();
    }
    if (this.stopped) return;
    const ws = new WebSocket(url(this.base, "/cell/terminal/control", { name: this.name, t: ticket }));
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    let heard = false;
    ws.onopen = () => { this.open = true; };
    ws.onmessage = (e) => {
      if (typeof e.data !== "string") return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (!heard) { heard = true; this.failures = 0; this.dispatchEvent(new CustomEvent("state", { detail: "open" })); }
      if (m.sessions) this.dispatchEvent(new CustomEvent("sessions", { detail: m }));
      else if (m.re !== undefined) { const w = this.waiting.get(m.re); if (w) { this.waiting.delete(m.re); m.error ? w.reject(new Error(m.error)) : w.resolve(m); } }
      else if (m.error) this.dispatchEvent(new CustomEvent("problem", { detail: m.error }));
    };
    ws.onclose = () => {
      this.open = false; if (this.ws === ws) this.ws = null;
      for (const w of this.waiting.values()) w.reject(new Error("the connection to the Computer closed"));
      this.waiting.clear();
      if (this.stopped) return;
      // A Cell without a control socket (an older agent) never opens one: after a few tries the terminal works with the one session it has.
      this.dispatchEvent(new CustomEvent("state", { detail: heard || this.failures < 3 ? "down" : "unavailable" }));
      this.retry();
    };
  }
  async retry() { this.failures++; await sleep(Math.min(15000, 500 * 2 ** Math.min(this.failures, 5))); if (!this.stopped && !this.ws) this.connect(); }
  /** Reconnect now (the page came back, the network did). */
  poke() { if (!this.stopped && !this.ws) { this.failures = 0; this.connect(); } }
  request(op, fields = {}, ms = 20000) {
    if (!this.ws || this.ws.readyState !== 1) return Promise.reject(new Error("not connected to the Computer"));
    const id = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiting.delete(id); reject(new Error("the Computer did not answer")); }, ms);
      this.waiting.set(id, { resolve: (m) => { clearTimeout(timer); resolve(m); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      this.ws.send(JSON.stringify({ op, id, ...fields }));
    });
  }
  /** Send FILE to the folder of SESSION; serialized so concurrent uploads never interleave on the shared control socket. */
  upload(session, file, onprogress = () => {}) {
    const run = async () => {
      if (!this.ws || this.ws.readyState !== 1) throw new Error("not connected to the Computer");
      const ws = this.ws;
      const reply = this.request("upload", { session, name: file.name || "upload", size: file.size }, Math.max(120000, Math.ceil(file.size / 16384) * 1000));
      reply.catch(() => {});
      for (let at = 0; at < file.size; at += 262144) {
        while (ws.bufferedAmount > 1048576) await sleep(30);
        if (ws.readyState !== 1) throw new Error("the connection to the Computer closed");
        ws.send(await file.slice(at, Math.min(file.size, at + 262144)).arrayBuffer());
        onprogress(Math.min(file.size, at + 262144) / Math.max(1, file.size));
      }
      return reply;
    };
    const next = (this.uploadQueue || Promise.resolve()).then(run, run);
    this.uploadQueue = next.catch(() => {});
    return next;
  }
  stop() { this.stopped = true; this.ws?.close(); }
}

/** Whether BASE is one terminal socket of the page's own server (/ws/term?name=NAME: a host shell, a container or a VM's
 * console), not a Cell: it has one session, no control socket and no tickets. */
export function direct(base) { return base.startsWith("/ws/"); }

/** A control for a direct socket: there is no list of terminals to keep, so it never opens and asks nothing. */
export class NoControl extends EventTarget {
  constructor() { super(); this.open = false; }
  start() {} stop() {} poke() {} refresh() {}
  request() { return Promise.reject(new Error("This terminal has one session.")); }
  upload() { return Promise.reject(new Error("This terminal takes no uploads.")); }
}

/** The data socket of one terminal. */
export async function openShell(base, name, session, cols, rows, tickets) {
  if (direct(base)) {
    const at = new URL(base, location.href);
    at.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    at.searchParams.set("cols", String(cols)); at.searchParams.set("rows", String(rows));
    let pin = ""; try { pin = localStorage.getItem("gizos_console_pin_v1") || ""; } catch { /* no storage */ }
    if (pin) at.searchParams.set("token", pin);
    const ws = new WebSocket(at.toString());
    ws.binaryType = "arraybuffer";
    return ws;
  }
  const ticket = await tickets.take();
  const ws = new WebSocket(url(base, "/cell/terminal", { name, session, cols, rows, t: ticket }));
  ws.binaryType = "arraybuffer";
  return ws;
}
