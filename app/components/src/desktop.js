// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-desktop data-src="wss://…">: a Computer's desktop over VNC (noVNC's RFB) through the Cell's byte tunnel. The remote screen
// takes the element's size (the server resizes its display, so text stays sharp), and keys and the pointer go to it while it has
// focus. The element's data-s is "connecting", "open" or "closed"; its [data-state] line says the same in words.
import RFB from "@novnc/novnc";

class GizDesktop extends HTMLElement {
  connectedCallback() {
    if (this.rfb || !this.dataset.src) return;
    const screen = this.querySelector("[data-screen]"), state = this.querySelector("[data-state]");
    const say = (s, text) => { this.dataset.s = s; if (state) state.textContent = text; };
    say("connecting", "Connecting to the desktop…");
    this.rfb = new RFB(screen, this.dataset.src, { shared: true });
    this.rfb.scaleViewport = true;
    this.rfb.resizeSession = true;
    this.rfb.focusOnClick = true;
    this.rfb.addEventListener("connect", () => { say("open", ""); this.rfb.focus(); });
    this.rfb.addEventListener("disconnect", (e) => say("closed", e.detail.clean ? "The desktop closed." : "The connection to the desktop was lost. Reload to connect again."));
    // The remote clipboard goes to the person's, and a paste here goes to the remote one.
    this.rfb.addEventListener("clipboard", (e) => navigator.clipboard?.writeText(e.detail.text).catch(() => {}));
    this.addEventListener("paste", (e) => { const text = e.clipboardData?.getData("text/plain"); if (text) this.rfb.clipboardPasteFrom(text); });
  }
  disconnectedCallback() {
    this.rfb?.disconnect();
    this.rfb = null;
  }
}
customElements.define("giz-desktop", GizDesktop);
