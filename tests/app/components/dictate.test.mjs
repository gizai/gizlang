// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import test from "node:test";
import assert from "node:assert/strict";
import { fields, joined, said } from "../../../app/components/src/dictate.js";

const form = (inputs) => ({ querySelectorAll: () => inputs });

test("the action gets the form's hidden fields, not the kernel's, and the recording", () => {
  const got = fields(form([{ name: "thread", value: "t1" }, { name: "_go", value: "/x" }, { name: "", value: "?" }]), "data:audio/webm;base64,AA");
  assert.deepEqual(got, { thread: "t1", audio: "data:audio/webm;base64,AA" });
  assert.deepEqual(fields(null, "a"), { audio: "a" });
});

test("the words go after what the box holds, with one space", () => {
  assert.equal(joined("", "hello"), "hello");
  assert.equal(joined("Write", "a poem"), "Write a poem");
  assert.equal(joined("Write ", "a poem"), "Write a poem");
  assert.equal(joined("Write", ""), "Write");
});

test("the words are read from the action's answer", () => {
  assert.equal(said({ text: "hi" }), "hi");
  assert.equal(said({ value: { json: { text: "hi" } } }), "hi");
  assert.equal(said({}), "");
});
