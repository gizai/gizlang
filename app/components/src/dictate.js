// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-dictate data-action="/_a/ID">: the microphone button of a message box. The server writes in it a button and a
// [data-state] line for the screen reader. Pressed, the button records; pressed again (or after MOST_MS) the recording
// goes to the action as JSON: a data: URL under `audio`, with the hidden fields of the element's form (the conversation
// it is for). The words the action answers ({text}) are written into the form's textarea. A browser without a
// microphone API keeps the element hidden. What to do when is the plain functions below, which `node --test` covers
// without a browser (dictate.test.js). The page serves this one file as it is: no imports, no build.

export const MOST_MS = 60000; // the longest recording

/** The JSON fields of the action: the hidden inputs of FORM (not the kernel's own, "_…") and AUDIO. */
export function fields(form, audio) {
  const out = {};
  for (const input of form ? form.querySelectorAll("input[type=hidden]") : []) {
    if (input.name && !input.name.startsWith("_")) out[input.name] = input.value;
  }
  out.audio = audio;
  return out;
}

/** The text of a box that held BEFORE, with the words TEXT after it. */
export function joined(before, text) {
  if (text === "") return before;
  return before === "" || /\s$/.test(before) ? before + text : `${before} ${text}`;
}

/** The words of an action's JSON answer ({text}, or the value the API wraps it in). */
export function said(answer) {
  return answer?.text ?? answer?.value?.json?.text ?? answer?.value?.text ?? "";
}

class GizDictate extends (globalThis.HTMLElement ?? Object) {
  connectedCallback() {
    if (this.button) return;
    this.button = this.querySelector("button");
    if (!this.button || !navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) return;
    this.hidden = false;
    // A press while the microphone opens waits for it: two presses never start two recorders.
    this.button.addEventListener("click", () => { if (this.opening) return; if (this.recorder) this.recorder.stop(); else this.record(); });
  }
  disconnectedCallback() {
    clearTimeout(this.limit);
    this.limit = null;
    if (this.recorder) {
      this.recorder.onstop = null;
      if (this.recorder.state === "recording") this.recorder.stop();
      this.recorder = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.button) this.button.setAttribute("aria-pressed", "false");
    delete this.dataset.state;
  }
  say(text) {
    const line = this.querySelector("[data-state]");
    if (line) line.textContent = text;
    this.button.title = text || this.button.getAttribute("aria-label") || "";
  }
  async record() {
    let stream;
    this.opening = true;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
      this.say("The microphone is off for this site.");
      return;
    } finally { this.opening = false; }
    if (!this.isConnected) { for (const t of stream.getTracks()) t.stop(); return; }
    const chunks = [];
    const recorder = new MediaRecorder(stream);
    this.stream = stream;
    this.recorder = recorder;
    this.dataset.state = "recording";
    this.button.setAttribute("aria-pressed", "true");
    this.say("Listening. Press again to stop.");
    const limit = setTimeout(() => recorder.state === "recording" && recorder.stop(), MOST_MS);
    this.limit = limit;
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    recorder.onstop = () => {
      clearTimeout(limit);
      this.limit = null;
      for (const track of stream.getTracks()) track.stop();
      this.stream = null;
      this.recorder = null;
      this.button.setAttribute("aria-pressed", "false");
      if (!this.isConnected) return;
      const sound = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (sound.size === 0) { this.done(""); return; }
      const reader = new FileReader();
      reader.onload = () => this.send(String(reader.result));
      reader.onerror = () => this.done("The recording could not be read.");
      reader.readAsDataURL(sound);
    };
    recorder.start();
  }
  async send(audio) {
    this.dataset.state = "writing";
    this.say("Writing what you said");
    const form = this.closest("form");
    try {
      const answer = await fetch(this.dataset.action, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(fields(form, audio)),
      });
      const body = await answer.json().catch(() => ({}));
      if (!answer.ok) { this.done(body?.message ?? body?.error?.message ?? "The words could not be written."); return; }
      const box = form?.querySelector("textarea");
      if (box) {
        box.value = joined(box.value, said(body).trim());
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
      }
      this.done("");
    } catch (e) {
      this.done("The words could not be written.");
    }
  }
  done(why) {
    delete this.dataset.state;
    this.say(why);
  }
}
globalThis.customElements?.define("giz-dictate", GizDictate);
