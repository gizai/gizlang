// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadCombobox() {
  const source = readFileSync(new URL("../../../app/components/giz-combobox.js", import.meta.url), "utf8");
  let Defined = null;
  class FakeElement {
    constructor(tag = "div") {
      this.tag = tag;
      this.attrs = new Map();
      this.dataset = {};
      this.listeners = new Map();
      this.children = [];
      this.hidden = false;
      this.value = "";
      this.textContent = "";
      this.id = "";
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === "id") this.id = String(v); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(ev) {
      for (const fn of this.listeners.get(ev.type) || []) fn(ev);
      return true;
    }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    scrollIntoView() {}
  }
  const sandbox = {
    HTMLElement: FakeElement,
    Event: class { constructor(type) { this.type = type; } },
    customElements: { define(name, cls) { Defined = cls; } },
  };
  vm.runInNewContext(source, sandbox);
  return { Defined, FakeElement };
}

test("giz-combobox ArrowUp, ArrowDown, Home, End navigate visible options", () => {
  const { Defined, FakeElement } = loadCombobox();
  const host = new Defined();
  const input = new FakeElement("input");
  input.id = "pick";
  const list = new FakeElement("div");
  list.hidden = true;
  const opts = ["Alpha", "Beta", "Gamma"].map((label, i) => {
    const o = new FakeElement("div");
    o.id = `opt-${i}`;
    o.textContent = label;
    o.dataset.value = label.toLowerCase();
    return o;
  });
  list.querySelectorAll = (sel) => (sel === "[role=option]" ? opts : []);
  host.querySelector = (sel) => (sel === "input" ? input : sel === "[role=listbox]" ? list : null);
  host.connectedCallback();

  // ArrowUp from closed state opens and selects the last option (not no-op -1)
  let prevented = false;
  input.dispatchEvent({ type: "keydown", key: "ArrowUp", preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(list.hidden, false);
  assert.equal(input.getAttribute("aria-activedescendant"), "opt-2");

  // ArrowUp again moves to middle option
  input.dispatchEvent({ type: "keydown", key: "ArrowUp", preventDefault() {} });
  assert.equal(input.getAttribute("aria-activedescendant"), "opt-1");

  // Home jumps to first, End jumps to last
  input.dispatchEvent({ type: "keydown", key: "Home", preventDefault() {} });
  assert.equal(input.getAttribute("aria-activedescendant"), "opt-0");
  input.dispatchEvent({ type: "keydown", key: "End", preventDefault() {} });
  assert.equal(input.getAttribute("aria-activedescendant"), "opt-2");

  // Enter commits the active option
  input.dispatchEvent({ type: "keydown", key: "Enter", preventDefault() {} });
  assert.equal(input.value, "gamma");
  assert.equal(list.hidden, true);
});
