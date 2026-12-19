// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Rich client-side island (<task-board>) for VokApp:
// - Receives typed server state through `data-props` (assigned by VokApp's kernel).
// - Keeps local-only state (instant filter text, active drag state, optimistic placement).
// - Emits `move` CustomEvents mapped by `data-on="move:move"` to POST `/_a/move`.
// - Rolls back automatically when the server refuses a move (kernel re-applies `data-props`).

const LANES = [
  { id: "todo", label: "To Do" },
  { id: "doing", label: "In Progress" },
  { id: "done", label: "Done" },
];

class TaskBoard extends HTMLElement {
  constructor() {
    super();
    this._cards = [];
    this._version = 0;
    this._wipLimit = 2;
    this._filter = "";
    this._pending = false;
    this._pendingVersion = -1;
    this._notice = "";
    this._dragId = "";
    this._syncQueued = false;
  }

  set version(v) { this._version = Number(v) || 0; this._queueSync(); }
  get version() { return this._version; }

  set wipLimit(v) { this._wipLimit = Number(v) || 2; this._queueSync(); }
  get wipLimit() { return this._wipLimit; }

  set cards(v) {
    this._cards = Array.isArray(v) ? v.map((c) => ({ ...c })) : [];
    this._queueSync();
  }
  get cards() { return this._cards; }

  connectedCallback() {
    if (!this._built) {
      this._built = true;
      this._toolbar = document.createElement("div");
      this._toolbar.className = "tb-toolbar";

      const filter = document.createElement("input");
      filter.type = "search";
      filter.className = "tb-filter";
      filter.placeholder = "Filter cards locally (zero network)…";
      filter.setAttribute("aria-label", "Filter cards locally");
      filter.addEventListener("input", () => {
        this._filter = filter.value.trim().toLowerCase();
        this._renderLanes();
      });

      this._status = document.createElement("output");
      this._status.className = "tb-status";
      this._status.setAttribute("aria-live", "polite");

      this._toolbar.append(filter, this._status);
      this._lanesEl = document.createElement("div");
      this._lanesEl.className = "tb-lanes";
      this.replaceChildren(this._toolbar, this._lanesEl);
    }
    this._renderLanes();
  }

  _queueSync() {
    if (this._syncQueued) return;
    this._syncQueued = true;
    queueMicrotask(() => {
      this._syncQueued = false;
      if (this._pending) {
        this._notice = this._version === this._pendingVersion
          ? `Move refused (In Progress limit is ${this._wipLimit}) — rolled back to server state.`
          : "";
        this._pending = false;
      }
      this._renderLanes();
    });
  }

  _commitMove(id, lane, index) {
    const idx = this._cards.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const [card] = this._cards.splice(idx, 1);
    card.lane = lane;

    // Insert at target index within the destination lane.
    let seen = 0;
    let insertAt = this._cards.length;
    for (let i = 0; i < this._cards.length; i++) {
      if (this._cards[i].lane === lane) {
        if (seen === index) { insertAt = i; break; }
        seen++;
      }
    }
    this._cards.splice(insertAt, 0, card);

    this._pending = true;
    this._pendingVersion = this._version;
    this._notice = "Saving…";
    this._renderLanes();

    this.dispatchEvent(new CustomEvent("move", {
      bubbles: true,
      composed: true,
      detail: { id, lane, index, version: this._version },
    }));
  }

  _renderLanes() {
    if (!this._lanesEl) return;
    this._status.textContent = this._notice;
    this._status.dataset.kind = this._notice.includes("refused") ? "error" : "";

    const cols = LANES.map((lane, laneIndex) => {
      const laneCards = this._cards.filter((c) => c.lane === lane.id);
      const visible = this._filter
        ? laneCards.filter((c) => c.title.toLowerCase().includes(this._filter))
        : laneCards;

      const sec = document.createElement("section");
      sec.className = "tb-lane";
      sec.dataset.lane = lane.id;
      sec.addEventListener("dragover", (e) => {
        e.preventDefault();
        sec.classList.add("tb-over");
      });
      sec.addEventListener("dragleave", () => sec.classList.remove("tb-over"));
      sec.addEventListener("drop", (e) => {
        e.preventDefault();
        sec.classList.remove("tb-over");
        const id = e.dataTransfer?.getData("text/plain") || this._dragId;
        this._dragId = "";
        if (id) this._commitMove(id, lane.id, laneCards.length);
      });

      const head = document.createElement("header");
      head.className = "tb-lane-head";
      const h = document.createElement("h3");
      h.textContent = lane.label;
      const count = document.createElement("span");
      count.className = "tb-count";
      count.textContent = lane.id === "doing"
        ? `${laneCards.length}/${this._wipLimit}`
        : String(laneCards.length);
      head.append(h, count);

      const list = document.createElement("div");
      list.className = "tb-list";
      for (let i = 0; i < visible.length; i++) {
        const card = visible[i];
        const lanePos = laneCards.findIndex((c) => c.id === card.id);
        const item = document.createElement("article");
        item.className = "tb-card";
        item.draggable = true;
        item.dataset.id = card.id;
        if (this._pending) item.dataset.pending = "true";
        item.addEventListener("dragstart", (e) => {
          this._dragId = card.id;
          e.dataTransfer?.setData("text/plain", card.id);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        });
        item.addEventListener("dragover", (e) => e.preventDefault());
        item.addEventListener("drop", (e) => {
          e.preventDefault();
          e.stopPropagation();
          sec.classList.remove("tb-over");
          const id = e.dataTransfer?.getData("text/plain") || this._dragId;
          this._dragId = "";
          if (id && id !== card.id) this._commitMove(id, lane.id, lanePos);
        });

        const title = document.createElement("span");
        title.className = "tb-title";
        title.textContent = card.title;

        const controls = document.createElement("span");
        controls.className = "tb-actions";
        if (lanePos > 0) {
          controls.append(this._btn("↑", `Move ${card.title} up`, () => this._commitMove(card.id, lane.id, lanePos - 1)));
        }
        if (lanePos < laneCards.length - 1) {
          controls.append(this._btn("↓", `Move ${card.title} down`, () => this._commitMove(card.id, lane.id, lanePos + 1)));
        }
        if (laneIndex > 0) {
          const prev = LANES[laneIndex - 1];
          controls.append(this._btn("←", `Move ${card.title} to ${prev.label}`, () => {
            const n = this._cards.filter((c) => c.lane === prev.id).length;
            this._commitMove(card.id, prev.id, n);
          }));
        }
        if (laneIndex < LANES.length - 1) {
          const next = LANES[laneIndex + 1];
          controls.append(this._btn("→", `Move ${card.title} to ${next.label}`, () => {
            const n = this._cards.filter((c) => c.lane === next.id).length;
            this._commitMove(card.id, next.id, n);
          }));
        }

        item.append(title, controls);
        list.append(item);
      }

      sec.append(head, list);
      return sec;
    });

    this._lanesEl.replaceChildren(...cols);
  }

  _btn(text, label, onclick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tb-btn";
    b.textContent = text;
    b.setAttribute("aria-label", label);
    b.addEventListener("click", onclick);
    return b;
  }
}

if (!customElements.get("task-board")) customElements.define("task-board", TaskBoard);
