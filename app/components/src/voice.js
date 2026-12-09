// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-voice>: talk with an agent. The server writes in the element the sentences of the
// spoken answers as <li data-url> (GizDesk Speech rows), a file input bound to the page's recording state, a
// button[data-talk] holding the agent's orb (.ui-orb) and a [data-state] line for the screen reader. Pressed, the
// element listens: the microphone's level moves the orb, a voice is recorded until a pause, put in the file input (the
// kernel sends it) and told with a "said" event, which the page turns into its message (Chat.spoken). Each sentence that
// comes is played in order. Talking over the answer stops the playing and fires "stop" (the page's halt()), so the
// sentences not spoken yet are dropped. With data-call (the address of a conversation's WebSocket, gizai/tasks/dialogue),
// the button calls instead: the microphone streams to a full-duplex model as 16-bit PCM at its rate and its frames play
// as they come, so it listens while it speaks; data-character (JSON) is who it plays, and its words show in the live
// line. What to do when is the plain functions below, which `node --test` (or `giz run`) covers without a browser or a
// microphone (voice.test.js). The page serves this one file as it is: no imports, no build.

export const LOUD = 0.015; // the RMS level a voice passes, of 1 (works with browser AGC + noiseSuppression)
export const START_MS = 120; // loud for this long: the person speaks
export const PAUSE_MS = 800; // quiet for this long: the utterance ended

/** A worker video has its own audio track: never play a second audio element alongside it. */
export function isVideo(url) { return url.split(/[?#]/, 1)[0].toLowerCase().endsWith(".mp4"); }

export function listening() {
  return { loudSince: 0, quietSince: 0, recording: false, playing: false, queue: [], heard: new Set(), thinking: false };
}

/** The RMS level of SAMPLES (-1 to 1). */
export function level(samples) {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return samples.length === 0 ? 0 : Math.sqrt(sum / samples.length);
}

/** One frame at time NOW with level RMS: what to do, of "record" (a voice started), "barge" (it started over the answer:
 * stop the playing, drop the queue, halt the run, then record) and "send" (the utterance ended). */
export function frame(st, rms, now) {
  const loud = rms > LOUD;
  if (loud) { st.quietSince = 0; st.loudSince ||= now; } else { st.loudSince = 0; st.quietSince ||= now; }
  if (loud && !st.recording && now - st.loudSince >= START_MS) {
    const over = st.playing || st.queue.length > 0;
    st.recording = true;
    if (over) { st.playing = false; st.queue = []; }
    return over ? "barge" : "record";
  }
  if (st.recording && !loud && now - st.quietSince >= PAUSE_MS) {
    st.recording = false;
    st.thinking = true;
    return "send";
  }
  return "";
}

/** The sentences on the page now (URLS, in order): the new ones join the queue. The ones on the page when it opened
 * were spoken before, so `seen` marks them heard without playing; so does the person speaking, since a sentence that
 * comes then was spoken before the halt reached the server, and it would answer what was talked over. */
export function arrived(st, urls, seen = false) {
  for (const url of urls) {
    if (st.heard.has(url)) continue;
    st.heard.add(url);
    if (!seen && !st.recording) st.queue.push(url);
  }
}

/** The next sentence to play, or "" while one plays or none waits. */
export function next(st) {
  if (st.playing || st.queue.length === 0) return "";
  st.playing = true;
  st.thinking = false;
  return st.queue.shift();
}

/** SAMPLES (-1 to 1) as 16-bit little-endian PCM. */
export function pcm16(samples) {
  const out = new DataView(new ArrayBuffer(2 * samples.length));
  for (let i = 0; i < samples.length; i++) out.setInt16(2 * i, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return out.buffer;
}
/** 16-bit little-endian PCM as samples (-1 to 1). */
export function samples16(buffer) {
  const v = new DataView(buffer);
  const out = new Float32Array(v.byteLength >> 1);
  for (let i = 0; i < out.length; i++) out[i] = v.getInt16(2 * i, true) / 32768;
  return out;
}
/** The opening of a call: the CHARACTER (JSON text) in LANGUAGE (a page's lang; the card's own languages, else "en"). */
export function opening(character, language) {
  let c = {};
  try { c = JSON.parse(character || "{}"); } catch { c = {}; }
  const lang = (language || "en").slice(0, 2).toLowerCase();
  return { character: { ...c, language: ["en", "ko", "ja", "zh"].includes(lang) ? lang : "en" } };
}
/** When a frame of SECONDS plays: after the one before (AT), not before NOW, a little ahead of NOW at a start. */
export function scheduled(at, now, seconds) {
  const start = at > now ? at : now + 0.05;
  return { start, next: start + seconds };
}

/** What the orb shows. */
export function shown(st) {
  return st.recording ? "listening" : st.playing ? "speaking" : st.thinking ? "thinking" : "listening";
}


// Outside a browser (the tests) there is no element to define.
class GizVoice extends (globalThis.HTMLElement ?? Object) {
  connectedCallback() {
    this.st = listening();
    arrived(this.st, this.urls(), true);
    this.watch = new MutationObserver(() => { arrived(this.st, this.urls()); this.play(); });
    this.watch.observe(this, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-url"] });
    this.button = this.querySelector("button[data-talk]");
    // One listener, also when the element moves (connected again); a press while the microphone opens waits for it.
    if (this.button && !this.button.dataset.wired) {
      this.button.dataset.wired = "1";
      this.button.addEventListener("click", () => {
        if (this.opening) return;
        if (this.stream) {
          if (this.recorder?.state === "recording") { this.finish(); } else { this.end(); }
        } else if (this.dataset.call) {
          this.call();
        } else {
          this.begin();
        }
      });
    }
  }
  disconnectedCallback() {
    this.watch?.disconnect();
    this.end();
  }
  urls() {
    return [...this.querySelectorAll("li[data-url]")].map((li) => li.dataset.url);
  }
  say(text) {
    // The live line, not the orb: the orb holds its state in data-state too.
    const line = this.querySelector("[data-state][aria-live]");
    if (line) line.textContent = text;
  }
  // The orb's state, at LEVEL (0 to 100).
  show(state, level) {
    const orb = this.querySelector(".ui-orb");
    if (orb) {
      orb.dataset.state = state;
      orb.style.setProperty("--level", String(Math.max(0, Math.min(100, Math.round(level)))));
    }
    this.dataset.s = state;
    this.button?.setAttribute("aria-pressed", this.stream ? "true" : "false");
  }
  // The microphone, opened once at a time: a second press waits, and an element taken out meanwhile closes it at once.
  async microphone() {
    this.opening = true;
    try {
      // A page on plain HTTP (not localhost) has no mediaDevices. This file is served alone, with no imports (webcap.js).
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access requires HTTPS or localhost.");
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!this.isConnected) { for (const t of s.getTracks()) t.stop(); return false; }
      this.stream = s;
      return true;
    } catch (e) {
      this.say((e && e.message) || "The microphone is not allowed. Allow it in the browser to talk.");
      return false;
    } finally { this.opening = false; }
  }
  async begin() {
    if (!(await this.microphone())) return;
    this.audio = new AudioContext();
    if (this.audio.state === "suspended") {
      try { await this.audio.resume(); } catch {}
    }
    this.meter = this.audio.createAnalyser();
    this.meter.fftSize = 1024;
    this.audio.createMediaStreamSource(this.stream).connect(this.meter);
    this.samples = new Float32Array(this.meter.fftSize);
    this.say("Listening");
    this.tick();
  }
  // A live call: the microphone at the model's rate to the socket, its frames back to the speakers.
  async call() {
    if (!(await this.microphone())) return;
    const url = new URL(this.dataset.call, location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    this.socket = new WebSocket(url);
    this.socket.binaryType = "arraybuffer";
    this.words = "";
    this.say("Calling");
    this.show("thinking", 0);
    this.socket.onopen = () => this.socket.send(JSON.stringify(opening(this.dataset.character, document.documentElement.lang)));
    this.socket.onclose = () => { if (this.stream) this.end(); };
    this.socket.onmessage = (e) => {
      if (typeof e.data !== "string") { this.hear(samples16(e.data)); return; }
      const m = JSON.parse(e.data);
      if (m.type === "started") this.started(m.rate);
      if (m.type === "text") { this.words = (this.words + m.text).slice(-160); this.say(this.words.trim()); }
      if (m.type === "error") { this.say(m.message); this.end(); }
    };
  }
  // The model took the call: the microphone goes to it at RATE.
  started(rate) {
    this.audio = new AudioContext({ sampleRate: rate });
    this.at = 0;
    const source = this.audio.createMediaStreamSource(this.stream);
    this.tap = this.audio.createScriptProcessor(2048, 1, 1);
    this.tap.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(pcm16(input));
      if (!this.speaking) this.show("listening", level(input) * 400);
    };
    source.connect(this.tap);
    this.tap.connect(this.audio.destination);
    this.say("");
  }
  // A frame the model said: it plays after the one before.
  hear(frame) {
    if (!this.audio) return;
    const buffer = this.audio.createBuffer(1, frame.length, this.audio.sampleRate);
    buffer.copyToChannel(frame, 0);
    const player = this.audio.createBufferSource();
    player.buffer = buffer;
    player.connect(this.audio.destination);
    const when = scheduled(this.at, this.audio.currentTime, buffer.duration);
    player.start(when.start);
    this.at = when.next;
    const loud = level(frame);
    this.speaking = loud > LOUD / 2;
    if (this.speaking) this.show("speaking", loud * 400);
  }
  /** Stops an active recording and sends it before closing the microphone (manual stop button press). */
  finish() {
    cancelAnimationFrame(this.frame);
    const rec = this.recorder;
    if (rec?.state === "recording") {
      const prev = rec.onstop;
      rec.onstop = () => {
        try { prev?.(); } finally { this.end(); }
      };
      rec.stop();
      return;
    }
    this.end();
  }
  end() {
    if (this.socket) { this.socket.onclose = null; this.socket.close(); this.socket = null; }
    this.tap?.disconnect();
    this.tap = null;
    this.speaking = false;
    cancelAnimationFrame(this.frame);
    if (this.recorder?.state === "recording") { this.recorder.onstop = null; this.recorder.stop(); }
    this.recorder = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.audio?.close();
    this.audio = null;
    this.hush();
    this.st.recording = false;
    this.show("idle", 0);
    this.say("");
  }
  tick() {
    this.frame = requestAnimationFrame(() => this.tick());
    this.meter.getFloatTimeDomainData(this.samples);
    const rms = level(this.samples);
    const did = frame(this.st, rms, performance.now());
    if (did === "barge") { this.hush(); this.dispatchEvent(new CustomEvent("stop")); }
    if (did === "barge" || did === "record") this.record();
    if (did === "send") this.recorder?.stop();
    this.show(shown(this.st), rms * 400);
  }
  record() {
    const chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    this.recorder.onstop = () => {
      this.recorder = null;
      const type = chunks[0]?.type || "audio/webm";
      this.send(new File(chunks, `voice.${type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm"}`, { type }));
    };
    this.recorder.start(250);
  }
  // The recording goes to the file input, which the kernel sends; "said" asks the page to post it as a message.
  send(file) {
    const input = this.querySelector("input[type=file]");
    if (!input || file.size === 0) return;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    this.dispatchEvent(new CustomEvent("said"));
    this.say("Thinking");
  }
  play() {
    const url = next(this.st);
    if (url === "") return;
    const stage = (this.dataset.stage ? document.querySelector(this.dataset.stage) : null) || this.closest(".giz-studio")?.querySelector(".giz-character-stage");
    const screen = isVideo(url) ? stage?.querySelector("[data-character-video]") : null;
    this.activeStage = screen ? stage : null;
    this.player = screen || new Audio();
    this.player.src = url;
    if (screen) stage.dataset.playing = "true";
    const done = () => {
      if (this.activeStage) this.activeStage.dataset.playing = "ended";
      this.activeStage = null;
      this.st.playing = false;
      this.player = null;
      this.play();
    };
    this.player.onended = done;
    this.player.onerror = done;
    this.player.play().catch(() => {
      this.say("Tap the video to play this response.");
      // A blocked video remains visible with native playback controls.
      if (!screen) done();
    });
  }
  // Stops the playing (turn.js has dropped the queue).
  hush() {
    if (this.player) {
      this.player.onended = null;
      this.player.onerror = null;
      this.player.pause();
      this.player.removeAttribute("src");
      this.player.load();
    }
    if (this.activeStage) this.activeStage.dataset.playing = "false";
    this.activeStage = null;
    this.player = null;
  }
}
globalThis.customElements?.define("giz-voice", GizVoice);
