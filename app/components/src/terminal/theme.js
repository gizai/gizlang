// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The terminal's colors. "console" takes the console theme's terminal tokens (app/theme: --color-term-*), so the screen follows the site's
// look; "light" and "dark" are fixed screens for a person who wants one whatever the console is.

const LIGHT = {
  background: "#fbfbfc", foreground: "#1f2328", cursor: "#1f2328", cursorAccent: "#fbfbfc", selectionBackground: "#5b5bd633",
  black: "#24292f", red: "#cf222e", green: "#116329", yellow: "#9a6700", blue: "#0969da", magenta: "#8250df", cyan: "#1b7c83", white: "#6e7781",
  brightBlack: "#57606a", brightRed: "#a40e26", brightGreen: "#1a7f37", brightYellow: "#bf8700", brightBlue: "#218bff", brightMagenta: "#a475f9", brightCyan: "#3192aa", brightWhite: "#8c959f",
};
const DARK = {
  background: "#101114", foreground: "#e6e6e6", cursor: "#e6e6e6", cursorAccent: "#101114", selectionBackground: "#74c0fc44",
  black: "#5c5f66", red: "#ff6b6b", green: "#69db7c", yellow: "#ffd43b", blue: "#74c0fc", magenta: "#e599f7", cyan: "#66d9e8", white: "#e6e6e6",
  brightBlack: "#868a93", brightRed: "#ff8787", brightGreen: "#8ce99a", brightYellow: "#ffe066", brightBlue: "#a5d8ff", brightMagenta: "#eebefa", brightCyan: "#99e9f2", brightWhite: "#ffffff",
};

function hex(value) { const m = /^#([0-9a-f]{6})$/i.exec(value.trim()); return m ? m[1] : null; }
/** A color 22% of the way to white: the bright variant of a normal ANSI color. */
function lift(value) { const h = hex(value); if (!h) return value; const c = [0, 2, 4].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.78 + 255 * 0.22).toString(16).padStart(2, "0")); return `#${c.join("")}`; }

/** The xterm theme for NAME ("console" | "light" | "dark") read now, from ELEMENT's styles. */
export function themeFor(name, element) {
  if (name === "light") return LIGHT;
  if (name === "dark") return DARK;
  const css = getComputedStyle(element);
  const token = (n, d) => css.getPropertyValue(n).trim() || d;
  const base = ["bg", "fg"].map((k) => token(`--color-term-${k}`, k === "bg" ? DARK.background : DARK.foreground));
  const ansi = Array.from({ length: 8 }, (_, i) => token(`--color-term-fg-${i}`, [DARK.black, DARK.red, DARK.green, DARK.yellow, DARK.blue, DARK.magenta, DARK.cyan, DARK.white][i]));
  const names = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
  const out = { background: base[0], foreground: base[1], cursor: base[1], cursorAccent: base[0], selectionBackground: `${hex(token("--color-accent", "#5b5bd6")) ? token("--color-accent", "#5b5bd6") : "#5b5bd6"}55` };
  names.forEach((n, i) => { out[n] = ansi[i]; out[`bright${n[0].toUpperCase()}${n.slice(1)}`] = i === 0 ? lift(lift(ansi[0])) : lift(ansi[i]); });
  return out;
}
