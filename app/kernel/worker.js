// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The service worker of an installable app (App.offline). The shell puts three constants before this text:
// V (the name of its cache), A (the paths of the assets it keeps) and F (the path of the page for a page never opened).
// It keeps the assets and the start page when it installs; assets come from the cache, framework paths (/_...) are left
// to the network, pages come from the network and are kept when they are HTML and not no-store, else from the cache.
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(V).then((c) => c.addAll(A).then(() => fetch("/").then((s) => keep(s) && c.put("/", s)).catch(() => 0)))
      .then(() => self.skipWaiting()),
  ));
const keep = (s) =>
  s.ok && /html/.test(s.headers.get("content-type") || "") && /(?:^|,)\s*public(?:,|$)/i.test(s.headers.get("cache-control") || "") &&
  !/(?:^|,)\s*(?:no-store|private)(?:,|$)/i.test(s.headers.get("cache-control") || "");
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("giz-") && n != V).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ));
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method != "GET" || u.origin != location.origin) return;
  if (A.includes(u.pathname)) {
    e.respondWith(caches.match(u.pathname).then((m) => m || fetch(r)));
    return;
  }
  if (u.pathname.startsWith("/_") || r.mode != "navigate" && !r.headers.has("x-giz")) return;
  const k = u.pathname + u.search;
  e.respondWith(
    fetch(r).then((s) => {
      if (keep(s)) {
        const c = s.clone();
        e.waitUntil(caches.open(V).then((x) => x.put(k, c)));
      } else e.waitUntil(caches.open(V).then((x) => x.delete(k)));
      return s;
    }).catch(() => caches.match(k).then((m) => m || (r.mode == "navigate" ? caches.match(F) : Response.error()))),
  );
});
