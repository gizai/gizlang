// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// app/sys/dom.vok in a browser: the page client's document and window (client/page.vok Page and Host) over the DOM, and
// the browser's listeners, which hand each event to the client (Turns) after the page's own. A node is a number: its
// index in `refs`, which holds it weakly, so a node the page dropped goes. The script app/kernel.vok serves declares
// `fill` (kernel/fill.js) and `elements` (kernel/elements.js) before this code.
const D = document;
const refs = [], freeIds = [], ids = new WeakMap();
const refCleanup = typeof FinalizationRegistry === "function"
  ? new FinalizationRegistry((i) => {
    if (refs[i] && refs[i].deref() === undefined) {
      refs[i] = null;
      freeIds.push(i);
    }
  })
  : null;
const id = (n) => {
  if (!n || n.nodeType == 9) return -1;
  let i = ids.get(n);
  if (i === undefined) {
    i = freeIds.length ? freeIds.pop() : refs.length;
    refs[i] = new WeakRef(n);
    ids.set(n, i);
    if (refCleanup) refCleanup.register(n, i);
  }
  return i;
};
// A dropped or unknown id is `inert`: kind 0, no links, no attributes, no text. Any other property or call gives inert
// again, and writes to it are dropped. So no caller guards its node: a key or a click for a node the page replaced ends
// in no action, not an error.
const blank = {
  nodeType: 0, localName: "", nodeValue: "", textContent: "", value: "", checked: false, shadowRoot: null,
  parentNode: null, parentElement: null, firstChild: null, nextSibling: null, attributes: [], getClientRects: () => [],
};
const inert = new Proxy(() => inert, {
  // As a number it is 0 and as text "": a size or an offset read from it is a value, not a thrown conversion.
  get: (_, k) => (k in blank ? blank[k] : k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : inert),
  set: () => true,
  apply: () => inert,
});
const at = (i) => refs[i]?.deref() || inert;
// Recent parsed documents stay strongly referenced until view transitions or morphs finish,
// using a bounded ring so concurrent frame/patch parses cannot evict an in-flight navigation document.
const parsedDocs = [];
const KEEP_PARSED = 4;
const formAborts = new WeakMap();
const list = (nodes) => Array.from(nodes, id);
// The event the client hears now: a drop's or a paste's files, a drag's data.
let current = null;
// The open popovers, the first opened first (the DOM keeps no order).
let open = [];
let stale = "";

// Each open declarative shadow root below R (template[shadowrootmode=open]) attached to its host, or patched into the
// shadow root it has: a document a script parsed has none attached.
const shadow = (r) => {
  for (const t of [...r.children]) {
    if (t.localName == "template" && t.getAttribute("shadowrootmode") == "open") {
      const h = t.parentElement;
      if (!h) continue;
      if (!h.shadowRoot) {
        h.attachShadow({
          mode: "open",
          delegatesFocus: t.hasAttribute("shadowrootdelegatesfocus"),
          clonable: t.hasAttribute("shadowrootclonable"),
        }).append(t.content);
      } else h.shadowRoot.replaceChildren(t.content);
      t.remove();
    } else shadow(t);
  }
  if (r.shadowRoot) shadow(r.shadowRoot);
};
// A node moves and keeps the focus it holds.
const move = (a, p, c) => {
  if (a.moveBefore && p.isConnected && a.isConnected) return a.moveBefore(p, c);
  const active = D.activeElement;
  let f = active;
  while (f && f.shadowRoot && f.shadowRoot.activeElement) f = f.shadowRoot.activeElement;
  const held = f && (p.contains(active) || p.contains(f));
  a.insertBefore(p, c);
  if (held) f.focus({ preventScroll: true });
};
const answer = (status, header, url, body) => ({
  status,
  stale: !!(status && header(stale)),
  type: status && header("content-type") || "",
  timing: status && header("server-timing") || "",
  url,
  body,
});
const lost = () => answer(0, () => null, "", "");
const headersOf = (pairs) => {
  const h = new Headers();
  let cache;
  for (let i = 0; i + 1 < pairs.length; i += 2) {
    if (pairs[i].toLowerCase() == "cache-control" && pairs[i + 1] == "no-store") cache = "no-store";
    else h.append(pairs[i], pairs[i + 1]);
  }
  return { h, cache };
};
const send = (url, init, done) =>
  fetch(url, init).then(
    (r) => r.text().then((t) => done(answer(r.status, (n) => r.headers.get(n), r.url, t)), () => done(lost())),
    () => done(lost()),
  );
const B64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const UNB64 = (s) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
// The app's client module (html data-wasm), loaded once when an action first asks it.
let module = null;
const client = () => {
  const h = D.documentElement.dataset;
  if (!h.wasm) return Promise.resolve(null);
  return module ||= Promise.all([import(h.host), fetch(h.wasm).then((r) => r.arrayBuffer())])
    .then(([m, b]) => m.instantiate(b))
    .then((w) => {
      const s = D.querySelector("script[data-state=client]");
      if (s) w.call("resume", new TextEncoder().encode(s.textContent));
      return w;
    })
    // A module that did not load is asked again by the next action, not kept as a failure for good.
    .catch((error) => { module = null; throw error; });
};
const sockets = new Map();
let socketCount = 0;

const page = {
  root: () => id(D.documentElement),
  kind: (n) => at(n).nodeType,
  tag: (n) => at(n).localName || "",
  parent: (n) => id(at(n).parentNode),
  first: (n) => id(at(n).firstChild),
  next: (n) => id(at(n).nextSibling),
  data: (n) => at(n).nodeValue,
  setData: (n, t) => { at(n).nodeValue = t; },
  text: (n) => at(n).textContent,
  setText: (n, t) => { at(n).textContent = t; },
  get: (n, name) => {
    const v = at(n).getAttribute(name);
    return v === null ? undefined : v;
  },
  set: (n, name, v) => at(n).setAttribute(name, v),
  unset: (n, name) => at(n).removeAttribute(name),
  names: (n) => Array.from(at(n).attributes, (a) => a.name),
  insert: (parent, n, before) => move(at(parent), at(n), before < 0 ? null : at(before)),
  detach: (n) => at(n).remove(),
  adopt: (n) => id(D.adoptNode(at(n))),
  parse: (markup) => {
    // Live ranges are delimited by comments. parseHTMLUnsafe can discard them.
    const d = new DOMParser().parseFromString(markup, "text/html");
    shadow(d);
    for (const t of d.querySelectorAll("template[data-fill]")) fill(t);
    parsedDocs.push(d);
    if (parsedDocs.length > KEEP_PARSED) parsedDocs.shift();
    return id(d.documentElement);
  },
  query: (r, s, all) => {
    const e = at(r), out = [];
    if (!e) return out;
    if (e.nodeType == 1 && e.matches(s)) {
      out.push(r);
      if (!all) return out;
    }
    if (all) for (const x of e.querySelectorAll(s)) out.push(id(x));
    else {
      const x = e.querySelector(s);
      if (x) out.push(id(x));
    }
    return out;
  },
  closest: (n, s) => {
    const e = at(n), from = e.nodeType == 1 ? e : e.parentElement;
    return id(from && from.closest(s));
  },
  matches: (n, s) => at(n).nodeType == 1 && at(n).matches(s),
  byId: (v) => id(D.getElementById(v)),
  create: (tag) => id(D.createElement(tag)),
  shadow: (n, like) => {
    const e = at(n);
    if (e.shadowRoot) return id(e.shadowRoot);
    if (like < 0) return -1;
    return id(e.attachShadow({ mode: "open", delegatesFocus: at(like).delegatesFocus, clonable: true }));
  },
  focused: () => {
    const a = D.activeElement;
    return a && a != D.body ? id(a) : -1;
  },
  focus: (n) => {
    if (n >= 0) at(n).focus();
    else if (D.activeElement) D.activeElement.blur();
  },
  selectAll: (n) => at(n).select && at(n).select(),
  value: (n) => at(n).value ?? "",
  setValue: (n, v) => { at(n).value = v; },
  checked: (n) => !!at(n).checked,
  setChecked: (n, on) => { at(n).checked = on; },
  // A browser keeps a control's changed value itself.
  changed: () => false,
  formData: (f, by) => {
    const out = [];
    for (const [k, v] of new FormData(at(f), by < 0 ? undefined : at(by))) out.push(k, typeof v == "string" ? v : "\u0000" + v.name);
    return out;
  },
  controls: (f) => list(at(f).elements),
  reset: (f) => at(f).reset(),
  click: (n) => at(n).click(),
  dispatch: (n, type) => at(n).dispatchEvent(new Event(type, { bubbles: true })),
  requestSubmit: (f, by) => at(f).requestSubmit(by < 0 ? undefined : at(by)),
  submit: (f) => at(f).submit(),
  showPopover: (n) => { try { at(n).showPopover(); } catch {} },
  hidePopover: (n) => { try { at(n).hidePopover(); } catch {} },
  // The document says what is open. The order is the toggle events', which come late: one just opened is last.
  popovers: () => {
    const now = [...D.querySelectorAll(":popover-open")];
    return list([...open.filter((e) => now.includes(e)), ...now.filter((e) => !open.includes(e))]);
  },
  showModal: (n) => { if (!at(n).open) at(n).showModal(); },
  close: (n) => at(n).close(),
  box: (n) => {
    if (n < 0) return [0, 0, innerWidth, innerHeight];
    const e = at(n);
    if (!e.getClientRects().length) return [];
    const r = e.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  },
  takeFiles: (n) => {
    const i = at(n), files = current && (current.dataTransfer || current.clipboardData);
    if (!files || !files.files.length) return;
    const t = new DataTransfer();
    for (const x of i.multiple ? files.files : [files.files[0]]) t.items.add(x);
    i.files = t.files;
    i.dispatchEvent(new Event("change", { bubbles: true }));
  },
  drag: (text) => {
    if (!current || !current.dataTransfer) return;
    current.dataTransfer.effectAllowed = "move";
    current.dataTransfer.setData("text/plain", text);
  },
  dropMove: () => { if (current && current.dataTransfer) current.dataTransfer.dropEffect = "move"; },
  passkey: (n) => {
    const f = at(n), d = f.dataset, made = d.passkey == "create", e = f.querySelector("[data-err]"),
      put = (name, b) => f.elements[name].value = B64(b);
    if (e) e.textContent = "";
    if (!window.PublicKeyCredential) {
      if (e) e.textContent = "This browser cannot use passkeys.";
      return;
    }
    const k = { challenge: UNB64(d.challenge), userVerification: "required" };
    f.ariaBusy = "true";
    (made
      ? navigator.credentials.create({
        publicKey: {
          ...k,
          rp: { name: d.site },
          user: { id: UNB64(d.user), name: d.account, displayName: d.account },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -8 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
          attestation: "none",
        },
      })
      : navigator.credentials.get({ publicKey: k })).then((c) => {
        put("json", c.response.clientDataJSON);
        if (made) put("attestation", c.response.attestationObject);
        else {
          put("id", c.rawId);
          put("data", c.response.authenticatorData);
          put("signature", c.response.signature);
        }
        // No longer busy, so the form posts as a plain one does.
        f.ariaBusy = "false";
        d.answered = "";
        f.requestSubmit();
      }, (x) => {
        f.ariaBusy = "false";
        if (e) e.textContent = x && x.name == "NotAllowedError" ? "The passkey was not used. Try again." : String(x && x.message || x);
      });
  },
};

const host = {
  url: () => location.href,
  resolve: (href, base) => {
    try {
      return new URL(href, base || D.baseURI).href;
    } catch {
      return "";
    }
  },
  move: (url, replace) => history[replace ? "replaceState" : "pushState"](0, "", url),
  open: (url) => { location.href = url; },
  reload: () => location.reload(),
  top: () => {
    if (location.hash && location.hash.length > 1) {
      let target = null;
      try { target = D.getElementById(decodeURIComponent(location.hash.slice(1))); } catch {}
      if (target) { target.scrollIntoView(); return; }
    }
    scrollTo(0, 0);
    for (const e of D.querySelectorAll("[data-scroll-reset], main")) if (e.scrollTop) e.scrollTop = 0;
  },
  copy: (n, done) => {
    const text = at(n).innerText;
    const fallback = () => {
      const ta = D.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0;left:-9999px";
      D.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = D.execCommand("copy"); } catch {}
      D.body.removeChild(ta);
      if (ok) done();
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => done(), fallback);
    } else {
      fallback();
    }
  },
  confirm: (q) => confirm(q),
  sheets: (hrefs) => {
    const old = [...D.querySelectorAll("link[rel=stylesheet]:not([data-element])")];
    Promise.all(
      hrefs.filter((h) => !old.some((l) => l.getAttribute("href") == h)).map((h) =>
        new Promise((r) => {
          const l = D.createElement("link");
          l.rel = "stylesheet";
          l.href = h;
          l.onload = l.onerror = r;
          D.head.append(l);
        })
      ),
    ).then(() => {
      for (const l of old) if (!hrefs.includes(l.getAttribute("href"))) l.remove();
    });
  },
  // The pages parsed before RUN stay held until RUN ran, whatever is parsed meanwhile.
  transition: (run) => {
    const kept = parsedDocs.slice();
    if (!D.startViewTransition || matchMedia("(prefers-reduced-motion:reduce)").matches) return run();
    D.startViewTransition(() => { run(); return kept.length && undefined; });
  },
  online: () => navigator.onLine,
  hidden: () => D.visibilityState == "hidden",
  prefersDark: () => matchMedia("(prefers-color-scheme:dark)").matches,
  stored: (key) => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? undefined : v;
    } catch {
      return undefined;
    }
  },
  store: (key, v) => { try { localStorage.setItem(key, v); } catch {} },
  cookie: (name, v) => {
    prefetchCache.clear();
    D.cookie = name + "=" + encodeURIComponent(v) + "; Path=/; Max-Age=31536000; SameSite=Lax" + (location.protocol == "https:" ? "; Secure" : "");
  },
  now: () => performance.now(),
  zoneOffset: (ms) => -new Date(ms).getTimezoneOffset(),
  later: (ms, run) => setTimeout(run, ms),
  cancel: (t) => clearTimeout(t),
  fetch: (method, url, headers, body, done) => {
    const { h, cache } = headersOf(headers);
    if (method == "GET" && cache != "no-store") {
      const hit = takePrefetch(url);
      if (hit) {
        hit.then((res) => {
          if (res) done(res);
          else send(url, { method, headers: h, cache, body: undefined }, done);
        });
        return;
      }
    }
    send(url, { method, headers: h, cache, body: method == "GET" || method == "HEAD" ? undefined : body }, done);
  },
  post: (url, headers, f, by, picked, keepalive, done) => {
    prefetchCache.clear();
    const formEl = at(f);
    const { h, cache } = headersOf(headers), all = [...new FormData(formEl, by < 0 ? undefined : at(by))],
      kept = picked.length ? all.filter((_, i) => picked.includes(i)) : all;
    let body;
    if (kept.some(([, v]) => typeof v != "string")) {
      body = new FormData();
      for (const [k, v] of kept) body.append(k, v);
    } else body = new URLSearchParams(kept);
    const ac = typeof AbortController === "function" && formEl.nodeType == 1 ? new AbortController() : null;
    if (ac) {
      const prev = formAborts.get(formEl);
      if (prev) prev.abort();
      formAborts.set(formEl, ac);
    }
    send(url, { method: "POST", headers: h, cache, body, keepalive, signal: ac?.signal }, (res) => {
      if (ac && formAborts.get(formEl) === ac) formAborts.delete(formEl);
      done(res);
    });
  },
  upload: (url, f, by, progress, done) => {
    prefetchCache.clear();
    const formEl = at(f);
    const x = new XMLHttpRequest();
    const finish = () => {
      if (formAborts.get(formEl) === x) formAborts.delete(formEl);
      done(answer(x.status, (n) => x.getResponseHeader(n), x.responseURL, x.responseText));
    };
    if (formEl.nodeType == 1) {
      const prev = formAborts.get(formEl);
      if (prev) prev.abort();
      formAborts.set(formEl, x);
    }
    x.open("POST", url);
    if (D.documentElement.dataset.v) x.setRequestHeader("x-giz", D.documentElement.dataset.v);
    x.upload.onprogress = (e) => e.lengthComputable && progress(e.loaded, e.total);
    x.onload = finish;
    x.onerror = finish;
    x.onabort = finish;
    x.send(new FormData(formEl, by < 0 ? undefined : at(by)));
  },
  beacon: (url, body) => navigator.sendBeacon(url, new Blob([body], { type: "application/json" })),
  // The page's client section answers its own actions (app/sys/client.vok register): an answer that went well (the kernel reads `ok`), no patches, no request.
  act: (name, body, done) => {
    if (globalThis.vokClient?.(name, body)) return done('{"ok":true}');
    // A client action that throws ends as one with no answer (the server is asked), never leaving the form busy.
    return client().then((w) => {
      const o = w && w.call("act", new TextEncoder().encode(name + "\n" + body));
      return o && o.length ? new TextDecoder().decode(o) : "";
    }).then(done, () => done(""));
  },
  socket: (url, event) => {
    const s = new WebSocket(url.replace(/^http/, "ws")), n = ++socketCount;
    sockets.set(n, s);
    s.onopen = () => event(0, "");
    s.onmessage = (m) => event(1, String(m.data));
    s.onclose = (m) => {
      sockets.delete(n);
      event(3, m.reason || "");
    };
    return n;
  },
  send: (n, text) => { const s = sockets.get(n); if (s && s.readyState == 1) s.send(text); },
  closeSocket: (n) => {
    const s = sockets.get(n);
    sockets.delete(n);
    if (s) {
      s.onclose = null;
      s.close();
    }
  },
};

// What an event says to the client (client/page.vok Event).
const eventOf = (e, type) => ({
  prevented: e.defaultPrevented,
  button: e.button || 0,
  modifiers: (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0) | (e.metaKey ? 8 : 0),
  key: e.key || "",
  composing: !!e.isComposing || e.keyCode == 229,
  x: e.clientX || 0,
  y: e.clientY || 0,
  submitter: e.submitter ? id(e.submitter) : -1,
  state: e.newState || "",
  related: e.relatedTarget ? id(e.relatedTarget) : -1,
  files: type == "dragover"
    ? (e.dataTransfer && e.dataTransfer.types.includes("Files") ? 1 : 0)
    : (e.dataTransfer || e.clipboardData) ? (e.dataTransfer || e.clipboardData).files.length : 0,
});

// Lightweight hover/pointerdown prefetch cache (max 8 entries, 15s TTL) so zero-hydration SSR links feel instant.
const PREFETCH_TTL_MS = 15000;
const PREFETCH_MAX = 8;
const prefetchCache = new Map();
let prefetchTimer = 0;

function prefetchable(a) {
  if (!a || a.hasAttribute("target") || a.hasAttribute("download") || a.hasAttribute("data-hard") || a.hasAttribute("data-frame")) return "";
  const raw = a.getAttribute("href");
  if (!raw || raw[0] == "#") return "";
  try {
    const u = new URL(raw, D.baseURI);
    if (u.origin != location.origin) return "";
    if (u.pathname == "/logout" || u.pathname == "/login" || u.pathname == "/signup" || u.pathname.startsWith("/auth/")) return "";
    if (u.pathname == location.pathname && u.search == location.search) return "";
    return u.href;
  } catch { return ""; }
}

function warmPrefetch(url) {
  const now = performance.now();
  const prev = prefetchCache.get(url);
  if (prev && now - prev.at < PREFETCH_TTL_MS) return;
  if (prefetchCache.size >= PREFETCH_MAX) prefetchCache.delete(prefetchCache.keys().next().value);
  const p = fetch(url, {
    method: "GET",
    headers: { accept: "text/html, application/xhtml+xml", "x-giz-prefetch": "1" },
    redirect: "manual",
  }).then(
    (r) => {
      if (r.type == "opaqueredirect" || r.status < 200 || r.status >= 300) {
        prefetchCache.delete(url);
        return null;
      }
      return r.text().then((t) => answer(r.status, (n) => r.headers.get(n), r.url, t), () => null);
    },
    () => {
      prefetchCache.delete(url);
      return null;
    },
  );
  prefetchCache.set(url, { at: now, p });
}

function takePrefetch(url) {
  const full = host.resolve(url, D.baseURI);
  const hit = prefetchCache.get(full);
  if (!hit) return null;
  prefetchCache.delete(full);
  return performance.now() - hit.at < PREFETCH_TTL_MS ? hit.p : null;
}

/** Starts the page client: MAKE makes it of this page and window; STALE names the header of a stale refusal. */
export function start(make, staleHeader) {
  stale = staleHeader;
  const k = make(page, host);
  // Speculative prefetch on hover (50ms intent) or immediate on pointerdown/touchstart for instant SPA-speed SSR transitions.
  addEventListener("pointerover", (e) => {
    const a = e.target && e.target.closest && e.target.closest("a[href]");
    const url = prefetchable(a);
    if (!url) return;
    clearTimeout(prefetchTimer);
    prefetchTimer = setTimeout(() => warmPrefetch(url), 50);
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest && e.target.closest("a[href]");
    const url = prefetchable(a);
    if (url) warmPrefetch(url);
  }, { passive: true });
  // Each event after the page's listeners, as a listener on the window hears it; a dialog's close and a toggle do not
  // bubble, so the window hears them first (capture).
  for (const type of ["click", "submit", "change", "input", "keydown", "contextmenu", "dragstart", "dragend", "dragover", "dragleave", "drop", "paste", "close", "toggle"]) {
    addEventListener(type, (e) => {
      if (type == "click") {
        const cancelBtn = e.target.closest && e.target.closest("[data-cancel]");
        const cancelForm = cancelBtn && cancelBtn.closest("form");
        if (cancelForm) {
          const inflight = formAborts.get(cancelForm);
          if (inflight) { formAborts.delete(cancelForm); inflight.abort(); }
        }
      }
      if (type == "toggle" && e.target.popover !== undefined && e.target.popover !== null) {
        open = open.filter((x) => x != e.target);
        if (e.newState == "open") open.push(e.target);
      }
      current = e;
      try {
        if (!k.on(id(e.target), type, eventOf(e, type))) e.preventDefault();
      } finally {
        current = null;
      }
    }, type == "close" || type == "toggle");
  }
  // A browser without the command attribute: the button opens its dialog.
  addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[commandfor][command=show-modal]");
    if (b && !("commandForElement" in b)) {
      const d = D.getElementById(b.getAttribute("commandfor"));
      if (d && d.showModal && !d.open) d.showModal();
    }
  });
  addEventListener("popstate", () => k.popped());
  addEventListener("visibilitychange", () => D.visibilityState == "hidden" && k.hide());
  addEventListener("pagehide", () => k.close());
  addEventListener("beforeunload", (e) => {
    if (k.leaving()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  addEventListener("online", () => k.online());
  addEventListener("offline", () => k.online());
  addEventListener("error", (e) => k.error(String(e.message), (e.filename || "").split("?")[0] + ":" + e.lineno + ":" + e.colno));
  addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    k.error(String(r && r.message || r), "");
  });
  const sw = D.documentElement.dataset.sw;
  if (sw && navigator.serviceWorker) navigator.serviceWorker.register(sw, { scope: "/" }).catch(() => 0);
  // A custom element's module and props (kernel/elements.js): its actions go through the client.
  elements(
    D,
    (a, b) => new Promise((ok, no) => k.send(a, b, (t) => t ? ok(JSON.parse(t)) : no(Error("The action was not answered.")))),
    (o) => {
      k.patched(JSON.stringify(o));
      return true;
    },
  );
  shadow(D);
  let resizeRaf = 0;
  addEventListener("resize", () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      k.on(id(D.documentElement), "resize", eventOf({}, "resize"));
    });
  }, { passive: true });
  const timing = ((performance.getEntriesByType("navigation")[0] || {}).serverTiming || []).map((x) => x.description).join();
  k.begin(timing);
  if (typeof IntersectionObserver === "function") {
    const seen = new WeakSet();
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.target.isConnected && entry.target.hasAttribute("data-autoload")) {
          k.on(id(entry.target), "reveal", eventOf({}, "reveal"));
        }
      }
    }, { rootMargin: "240px 0px" });
    const scanAutoload = () => {
      for (const el of D.querySelectorAll("[data-autoload]")) {
        if (!seen.has(el)) { seen.add(el); io.observe(el); }
      }
    };
    let lastToastKey = "";
    let lastToastAt = 0;
    const showToast = (text, tone) => {
      const msg = (text || "").trim();
      if (!msg) return;
      const key = (tone || "info") + ":" + msg;
      const now = Date.now();
      if (key === lastToastKey && now - lastToastAt < 4000) return;
      lastToastKey = key;
      lastToastAt = now;
      const root = D.documentElement;
      if (!root) return;
      let host = D.getElementById("vok-toast-host");
      if (!host) {
        host = D.createElement("div");
        host.id = "vok-toast-host";
        host.setAttribute("data-own", "");
        host.setAttribute("aria-live", "polite");
        root.appendChild(host);
      }
      const item = D.createElement("div");
      item.className = "vok-toast";
      item.dataset.tone = tone || "info";
      item.setAttribute("role", tone === "bad" ? "alert" : "status");
      const span = D.createElement("span");
      span.textContent = msg;
      const close = D.createElement("button");
      close.type = "button";
      close.className = "vok-toast-x";
      close.setAttribute("aria-label", "Dismiss");
      close.textContent = "×";
      const remove = () => { if (item.isConnected) item.remove(); };
      close.addEventListener("click", remove);
      item.append(span, close);
      host.appendChild(item);
      while (host.children.length > 3) host.firstElementChild.remove();
      setTimeout(remove, tone === "bad" ? 10000 : 6000);
    };
    const showProgress = (active, text, pct) => {
      const existing = D.getElementById("vok-progress-toast");
      if (!active) { if (existing) existing.remove(); return; }
      const root = D.documentElement;
      if (!root) return;
      let host = D.getElementById("vok-toast-host");
      if (!host) {
        host = D.createElement("div");
        host.id = "vok-toast-host";
        host.setAttribute("data-own", "");
        host.setAttribute("aria-live", "polite");
        root.appendChild(host);
      }
      let item = existing;
      if (!item) {
        item = D.createElement("div");
        item.id = "vok-progress-toast";
        item.className = "vok-toast vok-toast-prog";
        item.dataset.tone = "info";
        item.setAttribute("role", "status");
        const spin = D.createElement("span");
        spin.className = "ui-spinner";
        const body = D.createElement("div");
        body.className = "vok-toast-body";
        const label = D.createElement("span");
        label.className = "vok-toast-msg";
        const track = D.createElement("div");
        track.className = "vok-toast-bar";
        const fill = D.createElement("div");
        track.appendChild(fill);
        body.append(label, track);
        item.append(spin, body);
        host.prepend(item);
      }
      const msgEl = item.querySelector(".vok-toast-msg");
      if (msgEl) msgEl.textContent = text || "Working…";
      const track = item.querySelector(".vok-toast-bar");
      if (track) {
        const hasPct = typeof pct === "number" && pct >= 0;
        track.hidden = !hasPct;
        if (hasPct && track.firstElementChild) track.firstElementChild.style.width = Math.min(100, Math.max(0, pct)) + "%";
      }
    };
    window.addEventListener("message", (ev) => {
      if (ev.origin !== location.origin || !ev.data) return;
      if (ev.data.type === "vok:toast") showToast(String(ev.data.text || ""), String(ev.data.tone || "info"));
      else if (ev.data.type === "vok:progress") showProgress(!!ev.data.active, String(ev.data.text || ""), ev.data.pct);
    });
    const revealAlert = (el) => {
      if (!el || !el.isConnected || el.closest("#vok-toast-host") || !el.textContent || !el.textContent.trim()) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      let top = 0;
      let bottom = window.innerHeight || D.documentElement.clientHeight;
      for (let p = el.parentElement; p && p !== D.body; p = p.parentElement) {
        const oy = getComputedStyle(p).overflowY;
        if (oy === "auto" || oy === "scroll") {
          const pr = p.getBoundingClientRect();
          if (pr.top > top) top = pr.top;
          if (pr.bottom < bottom) bottom = pr.bottom;
          break;
        }
      }
      if (r.bottom <= top + 4 || r.top >= bottom - 4) {
        const tone = el.dataset && el.dataset.s === "ok" ? "ok" : (el.dataset && el.dataset.s === "bad") || el.classList.contains("ui-error") || el.getAttribute("role") === "alert" ? "bad" : "info";
        showToast(el.textContent, tone);
      }
    };
    const collectAlerts = (node, set) => {
      if (!node || node.nodeType !== 1 || (node.closest && node.closest("#vok-toast-host"))) return;
      const isAlert = (n) => n.getAttribute && (n.getAttribute("role") === "alert" || n.classList.contains("ui-error") || (n.classList.contains("ui-callout") && (n.dataset.s === "bad" || n.dataset.s === "ok")));
      if (isAlert(node)) set.add(node);
      if (node.querySelectorAll) {
        for (const a of node.querySelectorAll('[role="alert"], .ui-error, .ui-callout[data-s="bad"], .ui-callout[data-s="ok"]')) set.add(a);
      }
    };
    if (typeof MutationObserver === "function" && D.body) {
      let raf = 0;
      let needScan = false;
      const pendingAlerts = new Set();
      const flush = () => {
        raf = 0;
        if (needScan) { needScan = false; scanAutoload(); }
        if (pendingAlerts.size > 0) {
          for (const el of pendingAlerts) revealAlert(el);
          pendingAlerts.clear();
        }
      };
      const schedule = () => { if (!raf) raf = requestAnimationFrame(flush); };
      new MutationObserver((records) => {
        for (const rec of records) {
          if (rec.type === "childList" && rec.addedNodes.length > 0) {
            needScan = true;
            for (const node of rec.addedNodes) collectAlerts(node, pendingAlerts);
          } else if (rec.type === "characterData" && rec.target.parentElement) {
            collectAlerts(rec.target.parentElement, pendingAlerts);
          }
        }
        if (needScan || pendingAlerts.size > 0) schedule();
      }).observe(D.body, { childList: true, subtree: true, characterData: true });
    }
    scanAutoload();
  }
}
