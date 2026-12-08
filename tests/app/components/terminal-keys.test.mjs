// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import test from "node:test";
import assert from "node:assert/strict";
import { keyBytes, typed, Modifiers, pasteData, shellQuote, wheelBytes, dragLines, clipboardWrite, tabTitles, newSessionId } from "../../../app/components/src/terminal/keys.js";

test("arrows follow the program's cursor mode and carry modifiers", () => {
  assert.equal(keyBytes("ArrowUp"), "\x1b[A");
  assert.equal(keyBytes("ArrowUp", {}, true), "\x1bOA");
  assert.equal(keyBytes("ArrowRight", { ctrl: true }), "\x1b[1;5C");
  assert.equal(keyBytes("Delete"), "\x1b[3~");
  assert.equal(keyBytes("PageUp", { alt: true }), "\x1b[5;3~");
  assert.equal(keyBytes("F1"), "\x1bOP");
  assert.equal(keyBytes("F5", { shift: true }), "\x1b[15;2~");
  assert.equal(keyBytes("Tab", { shift: true }), "\x1b[Z");
});

test("ctrl and alt make control and escape-prefixed characters", () => {
  assert.equal(typed("c", { ctrl: true }), "\x03");
  assert.equal(typed("C", { ctrl: true }), "\x03");
  assert.equal(typed(" ", { ctrl: true }), "\x00");
  assert.equal(typed("x", { alt: true }), "\x1bx");
  assert.equal(typed("ab", { ctrl: true }), "ab");
  assert.equal(keyBytes("l", { ctrl: true }), "\x0c");
});

test("a modifier arms, locks on the second tap and releases on the third", () => {
  const m = new Modifiers();
  m.tap("ctrl");
  assert.equal(m.state("ctrl"), "armed");
  assert.deepEqual(m.take(), { ctrl: true, alt: false, shift: false });
  assert.equal(m.state("ctrl"), "off");
  m.tap("ctrl"); m.tap("ctrl");
  assert.equal(m.state("ctrl"), "locked");
  m.take();
  assert.equal(m.state("ctrl"), "locked");
  m.tap("ctrl");
  assert.equal(m.state("ctrl"), "off");
});

test("paste is one bracketed block that cannot end itself", () => {
  assert.equal(pasteData("a\nb", false), "a\rb");
  assert.equal(pasteData("a\r\nb", true), "\x1b[200~a\rb\x1b[201~");
  assert.equal(pasteData("x\x1b[201~rm -rf /", true), "\x1b[200~xrm -rf /\x1b[201~");
});

test("a path is quoted for a shell only when it needs it", () => {
  assert.equal(shellQuote("/home/user/a.png"), "/home/user/a.png");
  assert.equal(shellQuote("/home/user/my file.png"), "'/home/user/my file.png'");
  assert.equal(shellQuote("/tmp/it's"), "'/tmp/it'\\''s'");
});

test("the wheel and a drag", () => {
  assert.equal(wheelBytes(true, 3, 4, 2), "\x1b[<64;3;4M\x1b[<64;3;4M");
  assert.deepEqual(dragLines(0, 25, 10), { lines: 2, carry: 5 });
  assert.deepEqual(dragLines(5, -12, 10), { lines: 0, carry: -7 });
});

test("a program may write the clipboard but never read it", () => {
  assert.equal(clipboardWrite("c;aGVsbG8="), "hello");
  assert.equal(clipboardWrite("c;?"), null);
  assert.equal(clipboardWrite("c;!!notbase64"), null);
});

test("tabs with the same name are numbered", () => {
  const s = [{ cwd: "/home/user/api" }, { cwd: "/srv/api" }, { cwd: "/home/user", command: "bash" }, { title: "build", cwd: "/x" }];
  assert.deepEqual(tabTitles(s), ["api", "api 2", "bash", "build"]);
  assert.match(newSessionId(), /^t-[a-z0-9]{8}$/);
});
