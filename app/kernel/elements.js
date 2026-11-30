// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The part of the kernel only a script can do: a custom element's module loads (data-elements), its data-props go to its
// properties, and the events data-on names become actions (X sends one, its body urlencoded text; P applies its patches). The kernel runs it with
// its own X and P; GizBrowser, which speaks the rest natively, runs it alone in the realm of a page that has such
// elements, its X and P native (browser/client.giz).
(D, X, P) => {
  const EL = new Map(
      JSON.parse(D.documentElement.dataset.elements || "[]").map((
        [tag, script, style],
      ) => [tag, { script, style, promise: null }]),
    ),
    elLoad = (tag) => {
      if (customElements.get(tag)) return Promise.resolve();
      const entry = EL.get(tag);
      if (!entry) return Promise.reject(Error("Register the " + tag + " presentation asset in the app shell."));
      // A module that failed is not asked again for 30 s: every change of the page would fetch it again.
      if (!entry.promise && entry.failed && Date.now() - entry.failed.at < 30000) return Promise.reject(entry.failed.error);
      if (!entry.promise) {
        entry.promise = (async () => {
          if (entry.style) {
            await new Promise((resolve, reject) => {
              const link = D.createElement("link");
              link.rel = "stylesheet";
              link.dataset.element = tag;
              link.href = entry.style;
              link.onload = resolve;
              link.onerror = () => {
                link.remove();
                reject(Error("Presentation stylesheet could not load."));
              };
              D.head.append(link);
            });
          }
          await import(entry.script);
          if (!customElements.get(tag)) throw Error("Presentation module did not register " + tag);
        })().catch((error) => {
          entry.promise = null;
          entry.failed = { at: Date.now(), error };
          throw error;
        });
      }
      return entry.promise;
    },
    elScan = () => {
      for (const [tag] of EL) {
        if (D.querySelector(tag)) {
          elLoad(tag).catch((error) => {
            for (const e of D.querySelectorAll(tag)) {
              e.setAttribute("aria-invalid", "true");
              e.title = error.message;
            }
          });
        }
      }
    };
  const J = (e) => {
      const p = e.dataset.props;
      if (p) {
        (EL.has(e.localName) ? elLoad(e.localName) : customElements.whenDefined(e.localName)).then(() => {
          if (e.isConnected) Object.assign(e, JSON.parse(p));
        }).catch((x) => {
          e.setAttribute("aria-invalid", "true");
          e.title = x.message;
        });
      }
    },
    // The DOM events data-on listens to, each added once (N, the stale-page reload, is declared at the top).
    ON = new Set(),
    I = (v) => {
      const t = v.target.closest && v.target.closest("[data-on]"),
        p = t && t.dataset.on.split(",").map((x) => x.split(":")).find((x) => x[0] == v.type);
      if (!p) return;
      const d = v.detail || {}, b = new URLSearchParams();
      for (const k in d) if (typeof d[k] != "object") b.append(k, d[k]);
      X(p[1], b.toString()).then((r) => {
        if (!r.ok) return J(t);
        if (r.o) P(r.o);
      }).catch(() => J(t));
    },
    T = (e) => {
      if (e.dataset.props != null) J(e);
      for (const x of (e.dataset.on || "").split(",")) {
        const n = x.split(":")[0];
        if (n && !ON.has(n)) {
          ON.add(n);
          addEventListener(n, I, true);
        }
      }
    },
    B = "[data-props],[data-on]";
  if (EL.size) {
    elScan();
    D.querySelectorAll(B).forEach(T);
    new MutationObserver((m) => {
      let added = false;
      for (const r of m) {
        if (r.type == "attributes") T(r.target);
        else if (r.addedNodes.length) {
          added = true;
          for (const n of r.addedNodes) {
            if (n.nodeType == 1) {
              if (n.matches(B)) T(n);
              n.querySelectorAll(B).forEach(T);
            }
          }
        }
      }
      if (added) elScan();
    }).observe(D, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-props", "data-on"] });
  }
}
