// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { listening, level, loudnessDb, matchQuickVoiceCommand, frame, arrived, next, shown, isVideo, pcm16, samples16, opening, scheduled, START_MS, PAUSE_MS } from "../../../app/components/src/voice.js";

const speak = (st, from, ms, rms = 0.2) => { let did = []; for (let t = from; t <= from + ms; t += 20) { const d = frame(st, rms, t); if (d) did.push(d); } return did; };

// A page serves voice.js alone at an address of its hash (Web.enhancement): an import of it resolves to no file there,
// and the element is never defined (the Desk composer lost its talk button, 2026-12-09).
test("the element's file imports nothing", () => {
  const source = readFileSync(new URL("../../../app/components/src/voice.js", import.meta.url), "utf8");
  assert.equal(/^\s*import\s/m.test(source), false);
});

test("a voice is recorded from when it lasts and sent after a pause", () => {
  const st = listening();
  assert.deepEqual(speak(st, 0, 60), []);
  assert.deepEqual(speak(st, 1000, START_MS + 200), ["record"]);
  assert.equal(shown(st), "listening");
  assert.deepEqual(speak(st, 2000, PAUSE_MS - 100, 0), []);
  assert.deepEqual(speak(st, 3000, PAUSE_MS + 40, 0), ["send"]);
  assert.equal(shown(st), "thinking");
});

test("sentences play in order, one at a time; those already on the page are not played", () => {
  const st = listening();
  arrived(st, ["/a.wav"], true);
  arrived(st, ["/a.wav", "/b.wav", "/c.wav"]);
  assert.equal(next(st), "/b.wav");
  assert.equal(shown(st), "speaking");
  assert.equal(next(st), "");
  st.playing = false;
  assert.equal(next(st), "/c.wav");
});

test("talking over the answer stops it: playing and the queue end, and the run halts", () => {
  const st = listening();
  arrived(st, ["/b.wav", "/c.wav"]);
  next(st);
  assert.deepEqual(speak(st, 0, START_MS + 20), ["barge"]);
  assert.equal(st.playing, false);
  assert.deepEqual(st.queue, []);
  assert.equal(next(st), "");
  // A sentence spoken before the halt reached the server comes while the person speaks: it is not played.
  arrived(st, ["/b.wav", "/c.wav", "/d.wav"]);
  assert.deepEqual(st.queue, []);
  assert.deepEqual(speak(st, 1000, PAUSE_MS + 40, 0), ["send"]);
  assert.equal(next(st), "");
  arrived(st, ["/d.wav", "/e.wav"]);
  assert.equal(next(st), "/e.wav");
});

test("the level is the RMS of the samples", () => {
  assert.equal(level([]), 0);
  assert.equal(level([0.5, -0.5]), 0.5);
});

test("video clips are distinguished without double playing their audio", () => {
  assert.equal(isVideo("/files/clip.mp4"), true);
  assert.equal(isVideo("/files/clip.MP4?token=x"), true);
  assert.equal(isVideo("/files/voice.wav"), false);
});

test("a call's audio is 16-bit PCM both ways, and its frames play one after another", () => {
  const back = samples16(pcm16([0, 0.5, -1, 1]));
  assert.deepEqual([...back].map(v => Math.round(v * 1000) / 1000), [0, 0.5, -1, 1]);
  assert.deepEqual(opening('{"name":"Haru"}', "ko-KR"), { character: { name: "Haru", language: "ko" } });
  assert.equal(opening("", "fr").character.language, "en");
  const first = scheduled(0, 10, 0.1);
  assert.equal(first.start, 10.05);
  assert.equal(scheduled(first.next, 10.02, 0.1).start, first.next);
});

test("loudnessDb maps RMS amplitudes to dBFS normalized energy and detects fast voice commands", () => {
  assert.equal(loudnessDb(0), 0);
  assert.equal(loudnessDb(-1), 0);
  assert.ok(loudnessDb(0.05) > 0.6 && loudnessDb(0.05) < 0.85);
  assert.equal(loudnessDb(1), 1);
  assert.equal(matchQuickVoiceCommand("Scroll down."), "scroll_down");
  assert.equal(matchQuickVoiceCommand("스크롤 내려"), "scroll_down");
  assert.equal(matchQuickVoiceCommand("일시정지"), "pause_ai");
  assert.equal(matchQuickVoiceCommand("再開。"), "resume_ai");
  assert.equal(matchQuickVoiceCommand("what is on my screen"), "");
});
