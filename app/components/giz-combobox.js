// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// <giz-combobox>: the input narrows an ARIA listbox as a person types. Arrow keys move, Enter chooses, Escape closes.
// An option that holds a link (a jump list such as the console's ⌘K) opens it, and Enter takes the first shown link.
// While an IME composes text the element does nothing, so a half-typed character is never replaced.
customElements.define(
  "giz-combobox",
  class extends HTMLElement {
    connectedCallback() {
      if (this.o) return;
      this.o = 1;
      const input = this.querySelector("input"), list = this.querySelector("[role=listbox]");
      if (!input || !list) return;
      input.removeAttribute("list");
      let at = -1, composing = false;
      const items = () => [...list.querySelectorAll("[role=option]")],
        shown = () => items().filter((o) => !o.hidden),
        close = () => {
          list.hidden = true;
          input.setAttribute("aria-expanded", "false");
          input.removeAttribute("aria-activedescendant");
          at = -1;
        },
        mark = () => {
          const v = shown();
          v.forEach((o, k) => o.setAttribute("aria-selected", k == at ? "true" : "false"));
          if (v[at]) {
            if (!v[at].id) v[at].id = input.id + "-o" + items().indexOf(v[at]);
            input.setAttribute("aria-activedescendant", v[at].id);
            v[at].scrollIntoView({ block: "nearest" });
          } else input.removeAttribute("aria-activedescendant");
        },
        open = () => {
          const w = input.value.toLowerCase().split(/\s+/).filter(Boolean);
          for (const o of items()) {
            const t = (o.textContent + " " + (o.dataset.value || "")).toLowerCase();
            o.hidden = !w.every((x) => t.includes(x));
          }
          list.hidden = shown().length == 0;
          input.setAttribute("aria-expanded", String(!list.hidden));
          at = -1;
          mark();
        },
        choose = (o) => {
          const link = o.querySelector("a[href]");
          if (link) {
            close();
            link.click();
            return;
          }
          input.value = o.dataset.value;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          close();
        };
      input.addEventListener("compositionstart", () => composing = true);
      input.addEventListener("compositionend", () => {
        composing = false;
        open();
      });
      input.addEventListener("input", () => composing || open());
      input.addEventListener("focus", open);
      input.addEventListener("keydown", (e) => {
        if (composing || e.isComposing) return;
        const v = shown();
        if ((e.key == "ArrowDown" || e.key == "ArrowUp") && v.length) {
          e.preventDefault();
          if (list.hidden) open();
          at = e.key == "ArrowDown" ? (at + 1) % v.length : (at <= 0 ? v.length - 1 : at - 1);
          mark();
        } else if (e.key == "Home" && !list.hidden && v.length) {
          e.preventDefault();
          at = 0;
          mark();
        } else if (e.key == "End" && !list.hidden && v.length) {
          e.preventDefault();
          at = v.length - 1;
          mark();
        } else if (e.key == "Enter" && !list.hidden && (v[at] || v[0] && v[0].querySelector("a[href]"))) {
          e.preventDefault();
          choose(v[at] || v[0]);
        } else if (e.key == "Escape" && !list.hidden) {
          e.preventDefault();
          close();
        }
      });
      list.addEventListener("mousedown", (e) => {
        const o = e.target.closest("[role=option]");
        if (o) {
          e.preventDefault();
          choose(o);
        }
      });
      input.addEventListener("blur", close);
    }
  },
);
