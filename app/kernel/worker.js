// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The service worker of an installable app (App.offline). The shell puts four constants before this text:
// V (the name of its cache), A (eager assets), L (assets kept after use) and F (the page for a page never opened).
// It keeps the assets and the start page when it installs; assets come from the cache, framework paths (/_...) are left
// to the network, pages come from the network and are kept when they are HTML and not no-store, else from the cache.
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(V)
      .then((c) => c.addAll(A).then(() => fetch("/").then((s) => keep(s) && c.put("/", s)).catch(() => 0)))
      .then(() => self.skipWaiting()),
  ));
const keep = (s) =>
  s.ok && /html/.test(s.headers.get("content-type") || "") &&
  !/(?:^|,)\s*(?:no-store|private)(?:,|$)/i.test(s.headers.get("cache-control") || "");
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("vok-") && n != V).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ));
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method != "GET" || u.origin != location.origin || r.headers.has("range")) return;
  if (A.includes(u.pathname) || L.includes(u.pathname)) {
    e.respondWith(caches.open(V).then(async (cache) => {
      const kept = await cache.match(u.pathname);
      if (kept) return kept;
      const response = await fetch(r);
      if (response.status === 200) {
        const stored = cache.put(u.pathname, response.clone());
        // An optional cache write must not turn a successful asset download into a failed request.
        e.waitUntil(stored.catch(() => {}));
      }
      return response;
    }));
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
    }).catch(async () => {
      const cache = await caches.open(V);
      const saved = await cache.match(k);
      if (!saved) return (r.mode == "navigate" && await cache.match(F)) || Response.error();
      // Mark only a real cache fallback. A device without Internet may still reach the app over HTTP.
      const headers = new Headers(saved.headers);
      headers.delete("content-encoding");
      headers.delete("content-length");
      const body = (await saved.text()).replace("<html", "<html data-offline");
      return new Response(body, { headers });
    }),
  );
});
