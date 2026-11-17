// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// What the terminal remembers on this device: font size, theme, the key bar, the typing history, and for each Computer the open split and
// the session in front. localStorage may be absent or full (a private window), so a failure is silence and the defaults stand.

const PREFIX = "giz-terminal:";

export function load(key, fallback, scope = "") {
  try {
    const raw = localStorage.getItem(PREFIX + scope + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}

export function save(key, value, scope = "") {
  try { localStorage.setItem(PREFIX + scope + key, JSON.stringify(value)); } catch { /* the setting lasts until the page closes */ }
}

/** The lines a person sent from the typing box, newest last, without repeats of the last one. */
export class History {
  constructor(scope, most = 100) { this.scope = scope; this.most = most; this.lines = load("history", [], scope); this.at = this.lines.length; }
  add(line) {
    if (!line.trim() || this.lines[this.lines.length - 1] === line) { this.at = this.lines.length; return; }
    this.lines.push(line);
    if (this.lines.length > this.most) this.lines.shift();
    this.at = this.lines.length;
    save("history", this.lines, this.scope);
  }
  /** The line before (-1) or after (+1) the one shown; "" past the newest. */
  step(by) {
    this.at = Math.min(this.lines.length, Math.max(0, this.at + by));
    return this.lines[this.at] ?? "";
  }
}
