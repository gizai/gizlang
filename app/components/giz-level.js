// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-level>: the microphone's level, live, in the <progress> it holds (0 to 100: -60 dB to 0 dB of the sound's RMS),
// ten times a second, while it is on the page. The page asks for the microphone as getUserMedia asks; when it is
// refused or there is none, the element shows its hidden [data-none] note instead. Leaving the page stops it.
customElements.define(
  "giz-level",
  class extends HTMLElement {
    connectedCallback() {
      if (this.o) return;
      this.o = 1;
      const bar = this.querySelector("progress"), none = this.querySelector("[data-none]");
      const fail = () => { if (none) none.hidden = false; if (bar) bar.hidden = true; };
      if (!bar || !navigator.mediaDevices || !window.AudioContext) return fail();
      navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
        if (!this.isConnected) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const context = new AudioContext(), analyser = context.createAnalyser();
        context.createMediaStreamSource(stream).connect(analyser);
        const data = new Float32Array(analyser.fftSize);
        this.stop = () => {
          clearInterval(this.t);
          stream.getTracks().forEach((t) => t.stop());
          context.close();
          this.stop = null;
        };
        this.t = setInterval(() => {
          if (!this.isConnected) return this.stop && this.stop();
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          const db = 20 * Math.log10(Math.sqrt(sum / data.length) || 1e-9);
          bar.setAttribute("value", String(Math.max(0, Math.min(100, Math.round(((db + 60) * 100) / 60)))));
        }, 100);
      }, fail);
    }
    disconnectedCallback() {
      this.o = 0;
      if (this.stop) this.stop();
    }
  },
);
