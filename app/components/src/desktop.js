// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-desktop data-src="wss://…">: a Computer's desktop over VNC (noVNC's RFB) through the Cell's byte tunnel. The remote screen
// takes the element's size (the server resizes its display, so text stays sharp), and keys and the pointer go to it while it has
// focus. The server writes it empty: it makes its screen and a state line, and data-s is "connecting", "open" or "closed".
// With data-tickets (the page's action, POST with the JSON data-ask, which answers {speaker, microphone}) the buttons of the bar
// beside it (data-kind speaker or microphone) turn the desktop's sound on: the speaker plays what the desktop plays and the microphone sends what the browser records, each raw PCM
// (s16le, 48 kHz; stereo out, mono in) over a tunnel of its own. A tunnel's ticket lasts 60 s, so each turn asks for a new one.
// A page of another site sets the property `opener` in place of data-tickets (terminal/link.js asked).
// A screen that asks for VNC's password gets the property `password`, set before the element is in the page.
import RFB from "@novnc/novnc";
import { asked } from "./terminal/link.js";
import { copyText, getUserMedia } from "./webcap.js";

const RATE = 48000;
// The two audio paths in the audio thread: "play" takes interleaved stereo s16 chunks and plays them in order (a short queue, so the
// sound stays near the picture); "record" posts each block of the microphone as float samples.
const WORKLET = `
class Play extends AudioWorkletProcessor {
  constructor() { super(); this.queue = []; this.at = 0; this.port.onmessage = (e) => { this.queue.push(new Int16Array(e.data)); if (this.queue.length > 25) this.queue.splice(0, this.queue.length - 5); }; }
  process(_, outputs) {
    const [l, r] = outputs[0];
    for (let i = 0; i < l.length; i++) {
      const q = this.queue[0];
      if (!q) { l[i] = 0; r[i] = 0; continue; }
      l[i] = q[this.at] / 32768; r[i] = q[this.at + 1] / 32768; this.at += 2;
      if (this.at >= q.length) { this.queue.shift(); this.at = 0; }
    }
    return true;
  }
}
class Record extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
}
registerProcessor("giz-play", Play);
registerProcessor("giz-record", Record);
`;

class GizDesktop extends HTMLElement {
  static observedAttributes = ["data-src"];

  attributeChangedCallback(name, prev, next) {
    if (name === "data-src" && prev && next && prev !== next && this.isConnected) {
      this.teardown();
      this.connect(next);
    }
  }

  connectedCallback() {
    if (this.rfb || !this.dataset.src) return;
    this.connect(this.dataset.src);
  }

  connect(src) {
    const screen = document.createElement("div"), state = document.createElement("p");
    const retry = document.createElement("button");
    retry.type = "button"; retry.className = "ui-button pri"; retry.textContent = "Reconnect"; retry.hidden = true;
    retry.onclick = () => this.reconnect();
    screen.dataset.screen = ""; screen.setAttribute("role", "application"); screen.setAttribute("aria-label", this.dataset.label || "Desktop");
    state.dataset.state = ""; state.setAttribute("aria-live", "polite");
    this.sound = { speaker: null, microphone: null };
    this.buttons = {};
    this.ac = new AbortController();
    // The bar beside it (the page's, in its language) turns the sound on and off.
    for (const b of this.parentElement?.querySelectorAll("[data-bar] button[data-kind]") || []) {
      this.buttons[b.dataset.kind] = b;
      b.addEventListener("click", () => this.toggle(b.dataset.kind, b), { signal: this.ac.signal });
    }
    this.replaceChildren(screen, state, retry);
    this.say = (s, text) => { this.dataset.s = s; state.textContent = text; retry.hidden = s !== "closed"; };
    this.say("connecting", "Connecting to the desktop…");
    this.rfb = new RFB(screen, src, this.password ? { shared: true, credentials: { password: this.password } } : { shared: true });
    this.rfb.addEventListener("credentialsrequired", () => {
      if (this.password) this.rfb.sendCredentials({ password: this.password });
      else this.say("closed", "The screen asks for a password this page does not have.");
    });
    this.rfb.scaleViewport = true;
    this.rfb.resizeSession = true;
    this.rfb.focusOnClick = true;
    this.rfb.addEventListener("connect", () => { this.say("open", ""); this.rfb.focus(); });
    this.rfb.addEventListener("disconnect", (e) => this.say("closed", e.detail.clean ? "The desktop closed." : "The connection to the desktop was lost."));
    // The remote clipboard goes to the person's, and a paste here goes to the remote one.
    this.rfb.addEventListener("clipboard", (e) => copyText(e.detail.text).catch(() => {}));
    this.addEventListener("paste", (e) => { const text = e.clipboardData?.getData("text/plain"); if (text && this.rfb) this.rfb.clipboardPasteFrom(text); }, { signal: this.ac.signal });
  }

  async reconnect() {
    this.teardown();
    try {
      const next = this.dataset.tickets ? await this.address("desktop") : this.dataset.src;
      if (next) { this.dataset.src = next; this.connect(next); }
    } catch (e) {
      this.connect(this.dataset.src);
      this.say("closed", `Reconnect failed: ${e.message}`);
    }
  }

  teardown() {
    this.ac?.abort();
    this.ac = null;
    this.rfb?.disconnect();
    this.rfb = null;
    for (const kind of ["speaker", "microphone"]) {
      const stop = this.sound?.[kind];
      if (typeof stop === "function") stop();
      if (this.sound) this.sound[kind] = null;
      this.buttons?.[kind]?.setAttribute("aria-pressed", "false");
    }
  }

  disconnectedCallback() {
    this.teardown();
    if (this.audio) { this.audio.close().catch(() => {}); this.audio = null; }
  }

  // Turn KIND on or off; BUTTON shows which.
  async toggle(kind, button) {
    const stop = this.sound[kind];
    if (stop === "starting") return;
    if (stop) { stop(); this.sound[kind] = null; button.setAttribute("aria-pressed", "false"); return; }
    button.setAttribute("aria-pressed", "true");
    // A second click while it starts does nothing, so one stream runs.
    this.sound[kind] = "starting";
    try {
      this.sound[kind] = await (kind === "speaker" ? this.speak(await this.address(kind)) : this.listen(await this.address(kind)));
    } catch (e) {
      this.sound[kind] = null;
      button.setAttribute("aria-pressed", "false");
      this.say(this.dataset.s, `${kind === "speaker" ? "Sound" : "The microphone"} did not start: ${e.message}`);
    }
  }

  // A new address of KIND from the page's action.
  async address(kind) {
    const value = await asked(this.dataset.tickets, this.dataset.ask || "{}", this.opener);
    if (!value[kind]) throw new Error(value.problem || "this Computer has no sound");
    return value[kind];
  }

  async context() {
    if (!this.audio) {
      this.audio = new AudioContext({ sampleRate: RATE });
      const blobUrl = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      try { await this.audio.audioWorklet.addModule(blobUrl); } finally { URL.revokeObjectURL(blobUrl); }
    }
    await this.audio.resume();
    return this.audio;
  }

  // Play what the desktop plays: the tunnel's bytes are interleaved stereo samples; an odd byte waits for the next message.
  async speak(url) {
    const audio = await this.context();
    const node = new AudioWorkletNode(audio, "giz-play", { outputChannelCount: [2] });
    node.connect(audio.destination);
    const socket = new WebSocket(url, "binary");
    socket.binaryType = "arraybuffer";
    let rest = new Uint8Array(0);
    const cleanup = () => {
      node.disconnect();
      if (this.sound?.speaker === stop) { this.sound.speaker = null; this.buttons?.speaker?.setAttribute("aria-pressed", "false"); }
    };
    const stop = () => { socket.onclose = null; socket.close(); cleanup(); };
    socket.onmessage = (e) => {
      const got = new Uint8Array(e.data), all = new Uint8Array(rest.length + got.length);
      all.set(rest); all.set(got, rest.length);
      const whole = all.length - (all.length % 4);
      rest = all.slice(whole);
      if (whole > 0) { const chunk = all.slice(0, whole).buffer; node.port.postMessage(chunk, [chunk]); }
    };
    socket.onclose = cleanup;
    socket.onerror = cleanup;
    return stop;
  }

  // Send what the browser records: mono float blocks become s16 samples.
  async listen(url) {
    const media = await getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    // A step that throws after the microphone opened turns it off again.
    try { return await this.record(url, media); } catch (e) { for (const t of media.getTracks()) t.stop(); throw e; }
  }

  async record(url, media) {
    const audio = await this.context();
    const source = audio.createMediaStreamSource(media);
    const node = new AudioWorkletNode(audio, "giz-record");
    const socket = new WebSocket(url, "binary");
    const cleanup = () => {
      source.disconnect(); node.disconnect();
      for (const t of media.getTracks()) t.stop();
      if (this.sound?.microphone === stop) { this.sound.microphone = null; this.buttons?.microphone?.setAttribute("aria-pressed", "false"); }
    };
    const stop = () => { socket.onclose = null; socket.onerror = null; socket.close(); cleanup(); };
    node.port.onmessage = (e) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const f = e.data, out = new Int16Array(f.length);
      for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
      socket.send(out.buffer);
    };
    socket.onclose = cleanup;
    socket.onerror = cleanup;
    source.connect(node);
    return stop;
  }
}
customElements.define("giz-desktop", GizDesktop);
