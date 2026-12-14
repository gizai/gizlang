---
description: Sessions and access policies in a GizApp application.
---
# Sessions and access policies

[Build web apps with GizApp](app.md)

## Sessions and sign-in

For accounts, teams, API tokens and sign-in with a provider, use [Accounts and sign-in](auth.md). The `Auth`
module keeps sessions as rows, and it still reads the signed token below until that token is 30 days old.

`gizlang/http` reads and writes cookies. `gizlang/security` signs a session token with HMAC-SHA256.
In `howto/server.giz` above:

- `POST /login` makes a token for `kim` with `Security.token(secret, principal, issuedMs)`. It
  sets it with `Http.setCookie`. The cookie has `Path=/`, `HttpOnly` and
  `SameSite=Lax`, and `Secure` when you pass `secure`; `giz doc Http.setCookie` gives the rules.
- `GET /me` reads the cookie with `Http.cookie`, and checks it with `Security.verified`. A token
  is valid for 30 days (`Security.SESSION_LIFE`). For typed claim payloads (such as custom passes or API tickets),
  `Security.signClaims<T>(key, claims)` and `Security.verifyClaims<T>(key, token)` encode and decode any Gizlang
  record `T` in the same wire format.

```sh
curl -i http://127.0.0.1:61103/me
curl -i -c jar.txt -X POST http://127.0.0.1:61103/login
curl -b jar.txt http://127.0.0.1:61103/me
curl -b 'session=kim.1.00' http://127.0.0.1:61103/me
```

```text
HTTP/1.1 401 Unauthorized
content-type: text/plain; charset=utf-8
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 13

Sign in first

HTTP/1.1 303 See Other
location: /me
content-type: text/plain; charset=utf-8
set-cookie: session=kim.1791805408905.8eb182c76ef99f65fc43c57dc879fc23f6c509eca36cead8ed57ce9b2d33a1f1; Path=/; HttpOnly; SameSite=Lax
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 3

/me

Signed in as kim

Sign in first
```

- The example makes a new random secret at each start. Thus a restart signs out all users. In a
  real app, keep the secret in your database or in a protected file.
- The example signs in without a password, to show the cookie flow only. Use
  `Crypto.argon2id` from `gizlang/crypto` if you store passwords (or the `@giz/app` auth module, which
  does it for you), or deploy to GizStack and use its sign-in.
- Add the `Secure` attribute to the cookie when you serve HTTPS.

## Protect routes with one policy

:::status{of="gizapp"}
:::

Compose routes top-down with `Server.routes<C>()` (`.get`, `.post`, `.put`, `.patch`, `.del`, `.nest`, `.merge`) and attach policies once (`before`, `wrap`, `protectOrigin`, `cors`, `limit`, `cached`). Pass the route tree into `Server.service<C>(config)` where `compress` (default `true`), `security` (`Server.SecurityHeaders`), `origin`, and `protectOrigin` live as server-wide config instead of per-route wrappers. Decode inputs with `Server.jsonBody<T>`, `Server.formBody`, and `Server.queryOf`, encode JSON answers with `Server.jsonReply`, and handle requests with `compiled.handle(context, request)`:

```typescript gizlang
import {Option} from "gizlang/core";
import * as Http from "gizlang/http";
import * as Server from "@giz/app/server";

type Site = { secret: bytes; version: i64; };
type NoteInput = { title: string; };

function signedIn(site: Site, request: Http.Request, _params: Http.Params): Option<Http.Response> {
    match (Server.principal(site.secret, request, sys.time())) {
        Option.some(_name) => { return Option.none(); }
        Option.none() => { return Option.some(Http.redirect(Http.STATUS_SEE_OTHER, "/login")); }
    }
}

export function buildService(): Server.Compiled<Site> {
    const cache = Server.renderCache<Site>((site) => site.version);
    const publicPages = Server.routes<Site>()
        .get("/", (_site, _req, _p) => Http.text(Http.STATUS_OK, "home"))
        .get("/login", (_site, _req, _p) => Http.text(Http.STATUS_OK, "sign in"))
        .cached(cache, 60, ["pages"]);
    const api = Server.routes<Site>()
        .get("/search", (_site, req, _p) => {
            const q = Server.queryOf(req);
            return Server.jsonReply({ query: q.get("q") });
        })
        .post("/notes", (_site, req, _p) => {
            try {
                const body = Server.jsonBody<NoteInput>(req);
                return Server.jsonReply({ title: body.title }, Http.STATUS_CREATED);
            } catch (err: Http.Response) {
                return err;
            }
        })
        .cors({ origin: "*", methods: "GET, POST, OPTIONS" });
    const account = Server.routes<Site>()
        .get("/account", (_site, _req, _p) => Http.text(Http.STATUS_OK, "account"))
        .post("/settings", (_site, req, _p) => {
            try {
                const form = Server.formBody(req);
                return Http.text(Http.STATUS_OK, form.get("theme"));
            } catch (err: Http.Response) {
                return err;
            }
        })
        .before(signedIn)
        .protectOrigin();
    return Server.routes<Site>()
        .merge(publicPages)
        .nest("/api", api)
        .merge(account)
        .wrap((site, req, params, next) => {
            const res = next(site, req, params);
            return Http.Response(res.status, res.headers.concat([Http.Header("x-app", "1")]), res.body);
        })
        .service({ compress: true, security: { denyFrame: true } })
        .build()!;
}
```

A GET handler that throws a `Model.Rejection` with status 401 sends a browser to `/login` through `Server.respond`.
A feature flag and a maintenance page are written the same way. For a rate limit see [Limit requests from one client](#limit-requests-from-one-client).

## Limit requests from one client

`.limit(max, windowMs, proxies)` answers `429 Too Many Requests` with `Retry-After` to a client
that makes more than `max` requests within `windowMs` milliseconds. Other clients are not affected:

```typescript gizlang
import * as Http from "gizlang/http";
import * as Server from "@giz/app/server";

type Site = { name: string; };

export function routes(): Server.Routes<Site> {
    return Server.routes<Site>()
        .get("/", (_site, _req, _p) => Http.text(Http.STATUS_OK, "home"))
        .get("/search", (_site, _req, _p) => Http.text(Http.STATUS_OK, "results"))
        .limit(600, 60000, ["203.0.113.1"]);
}
```

To limit a whole server, make a limiter once with `Server.limiter(limit, windowMs, proxies)` and call
`limiter.admits(request)` at the start of the handler. It gives `Option.some(response)` for a client over its limit.
The counts live in memory. To keep them over a restart, save `limiter.counted(wallMs, atLeast)` (the clients with at least `atLeast` requests in the window) and give them back with `limiter.restore(counts, wallMs)` at start.

- The client is the address of the socket. The server puts it in the request header
  `x-peer-address` (`Http.PEER_HEADER`) and removes a header with that name that the client sent.
- Behind a reverse proxy, every request comes from the proxy. List its address in `proxies`. For a connection
  from a listed proxy, the client is the last value of `X-Forwarded-For`: the proxy added it. The values before it
  are what the client wrote, and they can be forged. A client that is not a listed proxy cannot choose
  its address with this header.
- A refused request is not counted. A client that is quiet for one window is forgotten.
- The counts are in the memory of the process. A restart resets them.
