// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The two things a phone needs under the screen: the key bar (Esc, Tab, Ctrl, Alt, the arrows and the rest of a keyboard a phone does not have)
// and the typing box (a line composed with the phone's own keyboard, its autocorrect, dictation and Korean or Japanese input, then sent at once).
import { h, icon, iconButton } from "./ui.js";
import { ROW_ONE, ROW_TWO, keyBytes } from "./keys.js";
import { History } from "./store.js";

const REPEAT_AFTER = 380;
const REPEAT_EVERY = 55;

export class KeyBar {
  /** HOST: { send(bytes), mods, pane() -> Pane | null, paste(), compose(), hideKeyboard(), onchange() }. */
  constructor(host) {
    this.host = host; this.more = false;
    this.el = h("div.gt-keys", { role: "toolbar", "aria-label": "Keys", hidden: true });
    this.build();
  }
  build() {
    const key = ([label, name]) => {
      const mod = name === "ctrl" || name === "alt";
      const b = h("button.gt-key", { type: "button", dataset: { name, kind: mod ? "mod" : "key" }, "aria-label": name.startsWith("Arrow") ? name.slice(5) : label, text: label });
      this.press(b, name, mod);
      return b;
    };
    const action = (name, label, run) => { const b = iconButton(name, label, run, { class: "gt-key" }); b.addEventListener("pointerdown", (e) => e.preventDefault()); return b; };
    const more = h("button.gt-key", { type: "button", "aria-label": "More keys", "aria-expanded": "false", dataset: { kind: "more" }, text: "···", onclick: () => this.toggle() });
    more.addEventListener("pointerdown", (e) => e.preventDefault());
    this.rowOne = h("div.gt-krow", {}, ROW_ONE.map(key), action("down", "Hide the keyboard", () => this.host.hideKeyboard()), more);
    this.rowTwo = h("div.gt-krow.gt-more", { hidden: true }, action("paste", "Paste", () => this.host.paste()), action("keyboard", "Type a line", () => this.host.compose()), ROW_TWO.map(key));
    this.el.replaceChildren(this.rowTwo, this.rowOne);
  }
  toggle(on = !this.more) {
    this.more = on;
    this.rowTwo.hidden = !on;
    this.el.querySelector('[data-kind="more"]').setAttribute("aria-expanded", String(on));
    this.host.onchange();
  }
  /** A key press that leaves the terminal's focus (and the phone's keyboard) alone; an arrow repeats while held. */
  press(button, name, mod) {
    let timer = null, ticker = null;
    const fire = () => {
      if (mod) { this.host.mods.tap(name); this.paint(); return; }
      const mods = this.host.mods.take();
      this.paint();
      const pane = this.host.pane();
      this.host.send(keyBytes(name, mods, pane?.application));
    };
    const stop = () => { clearTimeout(timer); clearInterval(ticker); };
    button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      button.setPointerCapture?.(e.pointerId);
      fire();
      if (!mod && (name.startsWith("Arrow") || name === "Backspace" || name === "PageUp" || name === "PageDown")) timer = setTimeout(() => { ticker = setInterval(fire, REPEAT_EVERY); }, REPEAT_AFTER);
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(ev, stop);
  }
  /** Show the held modifiers on their keys. */
  paint() {
    for (const m of ["ctrl", "alt"]) this.el.querySelector(`[data-name="${m}"]`).dataset.state = this.host.mods.state(m);
  }
}

export class Compose {
  /** HOST: { send(text, enter), history: History, close(), listen: SpeechRecognition ctor | null, lang }. */
  constructor(host) {
    this.host = host; this.run = true; this.listening = null;
    this.input = h("textarea.gt-input", {
      rows: "1", placeholder: "Type a command", "aria-label": "Command to send", autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "send",
      oninput: () => this.grow(),
      onkeydown: (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.submit(); }
        else if (e.key === "ArrowUp" && !this.input.value.includes("\n") && this.input.selectionStart === 0) { e.preventDefault(); this.set(this.host.history.step(-1)); }
        else if (e.key === "ArrowDown" && !this.input.value.includes("\n") && this.input.selectionStart === this.input.value.length) { e.preventDefault(); this.set(this.host.history.step(1)); }
        else if (e.key === "Escape") { this.host.close(); }
      },
    });
    this.runButton = h("button.gt-btn.gt-toggle", { type: "button", "aria-pressed": "true", "aria-label": "Press Enter after the line", title: "Press Enter after the line", onclick: () => this.toggleRun() }, icon("enter"));
    this.mic = host.listen ? iconButton("mic", "Dictate", () => this.dictate()) : null;
    this.el = h("form.gt-compose", { hidden: true, onsubmit: (e) => { e.preventDefault(); this.submit(); } },
      iconButton("up", "Earlier line", () => this.set(this.host.history.step(-1))),
      this.input, this.mic, this.runButton,
      h("button.gt-btn.gt-send", { type: "submit", "aria-label": "Send", title: "Send" }, icon("send")));
  }
  toggleRun(on = !this.run) { this.run = on; this.runButton.setAttribute("aria-pressed", String(on)); }
  set(text) { this.input.value = text; this.grow(); this.input.setSelectionRange(text.length, text.length); }
  grow() { this.input.style.height = "auto"; this.input.style.height = `${Math.min(this.input.scrollHeight, 120)}px`; }
  focus() { this.input.focus({ preventScroll: true }); }
  submit() {
    const text = this.input.value;
    if (!text && !this.run) return;
    this.host.history.add(text);
    this.host.send(text, this.run);
    this.set("");
    this.stop();
  }
  dictate() {
    if (this.listening) { this.stop(); return; }
    const r = new this.host.listen();
    r.lang = this.host.lang; r.interimResults = true; r.continuous = false;
    const before = this.input.value ? `${this.input.value} ` : "";
    r.onresult = (e) => { this.set(before + [...e.results].map((x) => x[0].transcript).join("")); };
    r.onend = () => { this.listening = null; this.mic?.setAttribute("aria-pressed", "false"); };
    r.onerror = () => {};
    this.listening = r; this.mic?.setAttribute("aria-pressed", "true");
    try { r.start(); } catch { this.listening = null; }
  }
  stop() { try { this.listening?.stop(); } catch { /* it had ended */ } }
}
