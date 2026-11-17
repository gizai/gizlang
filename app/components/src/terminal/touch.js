// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A finger on the terminal: a tap focuses it (the phone's keyboard comes up), a drag scrolls (the history of tmux, or a full-screen program's
// own scroll, through the wheel it asked for), a long press opens the menu, and two fingers change the type size. Done with pointer events
// on a surface whose touch-action is none, because the screen is a canvas the browser cannot scroll by itself.
import { dragLines, wheelBytes } from "./keys.js";

const TAP_MOVE = 10;
const TAP_MS = 350;
const LONG_MS = 480;

/** Attach to SURFACE. HOST: { pane() -> Pane | null, lineHeight(), fontSize(), setFont(px), menu(x, y), focus() }. Returns a function that detaches. */
export function gestures(surface, host) {
  const touches = new Map();
  let g = null, pinch = null;
  const mouse = (e) => e.pointerType === "mouse";
  const down = (e) => {
    if (mouse(e)) return;
    surface.setPointerCapture?.(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      clearTimeout(g?.timer); g = null;
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), size: host.fontSize() };
      return;
    }
    if (touches.size > 2) return;
    g = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, carry: 0, last: e.clientY, timer: null };
    g.timer = setTimeout(() => { if (g && !g.moved) { const at = g; g = null; navigator.vibrate?.(10); host.menu(at.x, at.y); } }, LONG_MS);
  };
  const move = (e) => {
    if (mouse(e) || !touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      const [a, b] = [...touches.values()];
      host.setFont(Math.max(9, Math.min(28, Math.round(pinch.size * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)))));
      return;
    }
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > TAP_MOVE) { g.moved = true; clearTimeout(g.timer); }
    if (!g.moved) return;
    const { lines, carry } = dragLines(g.carry, e.clientY - g.last, host.lineHeight());
    g.carry = carry; g.last = e.clientY;
    if (!lines) return;
    const pane = host.pane();
    if (!pane) return;
    // Dragging down shows older lines: the wheel goes up.
    const up = lines > 0;
    const n = Math.abs(lines);
    if (pane.mouse) pane.send(wheelBytes(up, Math.ceil(pane.term.cols / 2), Math.ceil(pane.term.rows / 2), n));
    else pane.term.scrollLines(-lines);
    host.scrolled?.(up);
  };
  const up = (e) => {
    if (mouse(e)) return;
    touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    if (!g) return;
    clearTimeout(g.timer);
    const quick = performance.now() - g.t < TAP_MS;
    const tap = !g.moved && quick;
    g = null;
    if (tap) host.focus();
  };
  const cancel = (e) => { touches.delete(e.pointerId); if (g) clearTimeout(g.timer); g = null; pinch = null; };
  surface.addEventListener("pointerdown", down);
  surface.addEventListener("pointermove", move);
  surface.addEventListener("pointerup", up);
  surface.addEventListener("pointercancel", cancel);
  return () => { surface.removeEventListener("pointerdown", down); surface.removeEventListener("pointermove", move); surface.removeEventListener("pointerup", up); surface.removeEventListener("pointercancel", cancel); };
}
