// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// What a key means to a terminal: the bytes a key bar sends, the modifiers it holds, and the small rules for paste, wheel and links
// that do not need a browser, so `node --test` covers them.

/** Keys of the bar: [label, name]. The first row is always there on a touch screen; the second opens with the more key. */
export const ROW_ONE = [["Esc", "Escape"], ["Tab", "Tab"], ["Ctrl", "ctrl"], ["Alt", "alt"], ["←", "ArrowLeft"], ["↓", "ArrowDown"], ["↑", "ArrowUp"], ["→", "ArrowRight"]];
export const ROW_TWO = [
  ["Home", "Home"], ["End", "End"], ["PgUp", "PageUp"], ["PgDn", "PageDown"], ["Ins", "Insert"], ["Del", "Delete"],
  ["|", "|"], ["~", "~"], ["/", "/"], ["-", "-"], ["\\", "\\"], ["`", "`"], ["{", "{"], ["}", "}"], ["[", "["], ["]", "]"],
  ["F1", "F1"], ["F2", "F2"], ["F3", "F3"], ["F4", "F4"], ["F5", "F5"], ["F6", "F6"], ["F7", "F7"], ["F8", "F8"], ["F9", "F9"], ["F10", "F10"], ["F11", "F11"], ["F12", "F12"],
];

const CSI = { ArrowUp: "A", ArrowDown: "B", ArrowRight: "C", ArrowLeft: "D", Home: "H", End: "F" };
const TILDE = { Insert: 2, Delete: 3, PageUp: 5, PageDown: 6 };
const FUNCTION = { F1: "OP", F2: "OQ", F3: "OR", F4: "OS", F5: "[15~", F6: "[17~", F7: "[18~", F8: "[19~", F9: "[20~", F10: "[21~", F11: "[23~", F12: "[24~" };

/** The xterm modifier parameter: 1 + shift 1 + alt 2 + ctrl 4. */
function modifierParameter({ ctrl, alt, shift }) { return 1 + (shift ? 1 : 0) + (alt ? 2 : 0) + (ctrl ? 4 : 0); }

/** The bytes of a named key as a keyboard sends it. APPLICATION is the program's cursor-key mode (vim, less). A character key with ctrl or alt
 * armed is the control character or the escape-prefixed one, as a hardware key would be. */
export function keyBytes(name, mods = {}, application = false) {
  const m = modifierParameter(mods);
  if (name === "Escape") return "\x1b";
  if (name === "Tab") return mods.shift ? "\x1b[Z" : "\t";
  if (name === "Enter") return "\r";
  if (name === "Backspace") return mods.alt ? "\x1b\x7f" : "\x7f";
  if (CSI[name]) return m > 1 ? `\x1b[1;${m}${CSI[name]}` : `${application ? "\x1bO" : "\x1b["}${CSI[name]}`;
  if (TILDE[name]) return `\x1b[${TILDE[name]}${m > 1 ? `;${m}` : ""}~`;
  if (FUNCTION[name]) {
    const f = FUNCTION[name];
    if (m === 1) return `\x1b${f}`;
    return f[0] === "O" ? `\x1b[1;${m}${f[1]}` : `\x1b[${f.slice(1, -1)};${m}~`;
  }
  return typed(name, mods);
}

/** One typed character with the armed modifiers applied: ctrl+letter is the control character, ctrl+space NUL, alt+character is ESC then it. */
export function typed(data, mods = {}) {
  if (mods.ctrl && data.length === 1) {
    if (data === " ") return "\x00";
    if (data === "?") return "\x7f";
    const code = data.toUpperCase().charCodeAt(0) - 64;
    if (code >= 0 && code <= 31) return mods.alt ? `\x1b${String.fromCharCode(code)}` : String.fromCharCode(code);
  }
  if (mods.alt && data.length === 1) return `\x1b${data}`;
  return data;
}

/** The sticky modifiers of the key bar. A tap arms one for the next key; a second tap in a row locks it; a third releases it. */
export class Modifiers {
  constructor() { this.armed = { ctrl: false, alt: false, shift: false }; this.locked = { ctrl: false, alt: false, shift: false }; }
  tap(name) {
    if (this.locked[name]) { this.locked[name] = false; this.armed[name] = false; } else if (this.armed[name]) { this.locked[name] = true; } else { this.armed[name] = true; }
  }
  /** What the next key sees; the armed ones that are not locked are spent. */
  take() {
    const now = { ...this.armed };
    for (const k of Object.keys(this.armed)) this.armed[k] = this.locked[k];
    return now;
  }
  any() { return this.armed.ctrl || this.armed.alt || this.armed.shift; }
  state(name) { return this.locked[name] ? "locked" : this.armed[name] ? "armed" : "off"; }
  clear() { for (const k of Object.keys(this.armed)) this.armed[k] = this.locked[k] = false; }
}

const PASTE_END = "\x1b[201~";
/** Text as a terminal paste: newlines become CR, and a program that asked for bracketed paste gets one bracketed block. A pasted end marker
 * would let the clipboard escape the bracket and run as typed input, so it is dropped. */
export function pasteData(text, bracketed) {
  const flat = String(text || "").replace(/\r?\n/g, "\r");
  return bracketed ? `\x1b[200~${flat.split(PASTE_END).join("")}${PASTE_END}` : flat;
}

/** A path for a shell command line: single-quoted, so spaces and quotes in a file name cannot split or run. */
export function shellQuote(path) { return /^[A-Za-z0-9_\/.,:@%+=-]+$/.test(path) ? path : `'${String(path).replace(/'/g, `'\\''`)}'`; }

/** The mouse wheel as a program that asked for the mouse reads it (SGR, button 64 up / 65 down) at the 1-based COL, ROW, N times. */
export function wheelBytes(up, col, row, n) { return `\x1b[<${up ? 64 : 65};${col};${row}M`.repeat(n); }

/** Lines a vertical drag of DY pixels moves, at LINE pixels a line, with the remainder kept for the next move. */
export function dragLines(carry, dy, line) {
  const total = carry + dy;
  const lines = Math.trunc(total / line) || 0;
  return { lines, carry: total - lines * line };
}

/** OSC 52 clipboard write (`ESC ] 52 ; c ; BASE64 BEL`) from a program such as tmux or vim. Reads (`?`) are refused so a program can never read
 * the device clipboard. */
export function clipboardWrite(data) {
  const at = String(data || "").indexOf(";");
  if (at < 0) return null;
  const payload = data.slice(at + 1);
  if (!payload || payload === "?") return null;
  try { return new TextDecoder().decode(Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))); } catch { return null; }
}

/** "2 min ago" for the list of sessions. */
export function ago(seconds, now, locale = "en") {
  if (!seconds) return "";
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const s = Math.max(0, Math.round(now - seconds));
  if (s < 60) return format.format(0, "second");
  const m = Math.floor(s / 60);
  if (m < 60) return format.format(-m, "minute");
  const h = Math.floor(m / 60);
  return h < 24 ? format.format(-h, "hour") : format.format(-Math.floor(h / 24), "day");
}

/** What a tab says: the name a person gave it, else the folder the shell is in ("~" for home), else the program. */
export function tabTitle(session, home = "/home/user") {
  if (session.title) return session.title;
  const cwd = session.cwd || "";
  if (cwd === home || cwd === "") return session.command || "~";
  const last = cwd.replace(/\/+$/, "").split("/").pop();
  return last || "/";
}

/** Titles of a list of sessions with the same word told apart by a number ("api", "api 2"). */
export function tabTitles(sessions, home) {
  const seen = new Map();
  const base = sessions.map((s) => tabTitle(s, home));
  const total = new Map();
  for (const t of base) total.set(t, (total.get(t) || 0) + 1);
  return base.map((t) => { if (total.get(t) < 2) return t; const n = (seen.get(t) || 0) + 1; seen.set(t, n); return n === 1 ? t : `${t} ${n}`; });
}

/** A new session id, `t-` and eight base-36 characters. */
export function newSessionId(random = Math.random) { return `t-${Array.from({ length: 8 }, () => Math.floor(random() * 36).toString(36)).join("")}`; }
