---
description: Live views and responses in a GizApp application.
---
# Live views and responses

[Build web apps with GizApp](app.md)

## Serve HTML without hydration

Each page in this guide is complete HTML from the server. The pages in the tutorial have no
`<script>` element. There is no client component tree, no serialized props and no hydration
step.

- A link is a normal `<a href>`. A form is a normal `<form>`. The tutorial pages contain no
  script, thus they work the same with JavaScript disabled.
- Add browser behavior only where it is necessary, as a Web Component
  ([Use Web Components](app-routing.md#use-web-components)).
- Static content is static bytes. A component does not go to the browser.

## Stream a response

A handler can return `Http.progressive(render, release)` in place of a `Response`. The server sends the
head and each piece when you write it. Use it to send the start of a page before slow work ends.

`howto/server.giz` (this file is also used for static files and sessions below):

```typescript gizlang
import {Option} from "gizlang/core";
import * as Http from "gizlang/http";
import * as Task from "gizlang/task";
import * as Security from "gizlang/security";

type Endpoint = | { kind: "asset"; } | { kind: "login"; } | { kind: "me"; } | { kind: "clock"; };
type Site = { routes: Http.Router<Endpoint>; secret: bytes; };

function handle(site: Site, request: Http.Request): Http.ReplyPlan {
    try {
        return serve(site, request, site.routes.resolve(request));
    } catch (response) {
        return response.plan();
    }
}
function serve(site: Site, request: Http.Request, found: Http.Routed<Endpoint>): Http.ReplyPlan {
    match (found.target) {
        // Static files: ETag, Last-Modified, ranges and HEAD come from Http.file.
        Endpoint.asset() => {
            const dir = sys.directory("howto/public")!;
            const response = Http.file(dir, request, found.params.get("path"), sys.time());
            dir.dispose();
            return Http.withHeader(response, "cache-control", "public, max-age=3600").plan();
        }
        // Sessions: a signed token in an HttpOnly cookie.
        Endpoint.login() => {
            const token = Security.token(site.secret, "kim", sys.time());
            return Http.withHeader(Http.redirect(Http.STATUS_SEE_OTHER, "/me"), "set-cookie", Http.setCookie("session", token, Option.none<i64>(), false)!).plan();
        }
        Endpoint.me() => {
            match (Security.verified(site.secret, Http.cookie(request, "session") ?? "", sys.time())) {
                Option.some(signed) => { return Http.text(200, "Signed in as " + signed.who).plan(); }
                Option.none() => { return Http.text(401, "Sign in first").plan(); }
            }
        }
        // Streaming: the head and each piece go to the client when they are written.
        Endpoint.clock() => {
            return Http.progressive((exchange: mut Http.Exchange): bool throws Http.HttpError => {
                exchange.respond(200, [Http.Header("content-type", "text/html; charset=utf-8")], Http.UNKNOWN_LENGTH);
                exchange.write(<p>Loading…</p>.markup);
                for (const n of range(1, 4)) {
                    Task.sleep(500);
                    exchange.write(<p>Tick {n}</p>.markup);
                }
                return exchange.finish();
            });
        }
    }
}
function main(): i64 {
    const routes = Http.router([Http.Route("GET", "/static/*path", Endpoint.asset()), Http.Route("POST", "/login", Endpoint.login()),
        Http.Route("GET", "/me", Endpoint.me()), Http.Route("GET", "/clock", Endpoint.clock())])!;
    const site: Site = { routes: routes, secret: sys.randomBytes(32)! };
    const listener = sys.listen("127.0.0.1", 61103)!;
    Http.serve(listener, (request: Http.Request): Http.ReplyPlan => { return handle(site, request); })!;
    return 0;
}
```

Run `giz howto/server.giz`. `Http.serve` accepts a handler that returns `Response` or `ReplyPlan`. A
buffered response becomes a plan with `.plan()`.

```sh
curl -N --trace-time --trace-ascii - -o /dev/null http://127.0.0.1:61103/clock
```

```text
0000: HTTP/1.1 200 OK
0000: content-type: text/html; charset=utf-8
0000: date: Wed, 14 Oct 2026 02:01:14 GMT
0000: transfer-encoding: chunked
20:43:38.793436 <= Recv data, 17 bytes (0x11)
0000: <p>Loading...</p>
20:43:39.294065 <= Recv data, 13 bytes (0xd)
0000: <p>Tick 1</p>
20:43:39.794659 <= Recv data, 13 bytes (0xd)
0000: <p>Tick 2</p>
20:43:40.295156 <= Recv data, 13 bytes (0xd)
0000: <p>Tick 3</p>
```

The pieces arrive 500 ms apart. (`curl --trace-ascii` shows the non-ASCII `…` as `...`.)

- Make all decisions that change the status or the headers before `respond`. After `respond`,
  the status is sent.
- Call `exchange.finish()` to end the response.

## Live updates

:::status{of="gizapp"}
:::

A GizApp page follows the rows that it shows. When a row commits, the server sends keyed DOM
patches for the changed elements only, and the page keeps typed text and focus.

A Pages app does this for each table read of a page: it follows the rows before it reads them, and the page kernel
takes the patches of the changed rows at `/_s`.

See [Data access live changes](data-access.md#live-changes)
for SQL change feeds and their limitations.
With `gizlang/http` alone, use a streamed response ([Stream a response](#stream-a-response)) for a page
that changes while it is open.

## Serve static files

`Http.file(dir, request, path, nowMs)` serves a file below a directory, as nginx serves `root`.
In `howto/server.giz` above, the route `GET /static/*path` serves the folder `howto/public`. For
this example, `howto/public/site.css` contains `body { font-family: system-ui; }`.

```sh
curl -i http://127.0.0.1:61103/static/site.css
curl -i -H 'If-None-Match: "6accc7c7-21"' http://127.0.0.1:61103/static/site.css
curl -i http://127.0.0.1:61103/static/%2e%2e/routes.giz
```

```text
HTTP/1.1 200 OK
content-type: text/css; charset=utf-8
last-modified: Mon, 12 Oct 2026 11:43:03 GMT
etag: "6accc7c7-21"
accept-ranges: bytes
cache-control: public, max-age=3600
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 33

body { font-family: system-ui; }

HTTP/1.1 304 Not Modified
content-type: text/css; charset=utf-8
last-modified: Mon, 12 Oct 2026 11:43:03 GMT
etag: "6accc7c7-21"
accept-ranges: bytes
cache-control: public, max-age=3600
date: Wed, 14 Oct 2026 02:01:14 GMT

HTTP/1.1 400 Bad Request
content-type: text/plain; charset=utf-8
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 22

Forbidden path segment
```

- `Http.file` sets the media type, `ETag` and `Last-Modified`. It answers conditional requests,
  `HEAD` and one byte range.
- A path cannot leave the directory or follow a link.
- `Http.withHeader` adds a header, for example `cache-control`.
- `Http.asset` gives a file a content-hashed name, so it can be cached for a year.

## Pictures and fonts

A picture or a font is a file of the program: `import {bytes as heroBytes} from "./hero.jpg";`.
`Web.Assets.picture` makes its variants once, at start: a WebP for each width you list that is
no wider than the picture (a PNG when it is transparent). `Web.Assets.font` takes a WOFF2 face.
`Server.media` serves them under their content's names, for a year.
Every page then preloads the fonts and links their faces, with `font-display: swap`.

```giz
const hero = Web.Assets.picture(heroBytes, [480, 960, 1600])!;
const inter = Web.Assets.font("Inter", "100 900", "normal", interBytes)!;
const shell = Server.media(Server.shell("en", handlers, style), [hero], [inter]);
// In a page (`import {Picture} from "@giz/app"`): the browser takes the file that `sizes` and the screen need.
<Picture picture={hero} alt="The dashboard" sizes="(min-width: 60rem) 50vw, 100vw" eager={true}/>
```

The `<img>` has the picture's width and height, so the page does not move as it loads.
It loads when it nears the view; `eager` loads the first picture a person sees at once.

## Build static pages

`Server.prerender(answer, paths, dir)` asks `answer` for each path with a `GET`, as a browser does,
and writes the answers to `dir`. The same routes and the same HTML writer make the pages. Run it when you deploy:

```typescript gizlang
import * as Http from "gizlang/http";
import * as Server from "@giz/app/server";

/** The function that your server passes to `Http.serve`. */
function handle(request: Http.Request): Http.Response { return Http.text(Http.STATUS_OK, "a page"); }

function main(): void {
    sys.files()!.makeDirectories("public")!;
    const written = Server.prerender(handle, ["/", "/about", "/blog/first", "/feed.xml"], sys.directory("public")!)!;
    console.log(`${written.length} files`);
}
```

- `/about` becomes `about/index.html` and `/` becomes `index.html`. A path with a file extension keeps its name.
- A path that does not answer `200` stops the build with the path and the status in the error. A page that is
  missing never goes to production by chance.
- The result is the list of the names written.
- Serve the folder with `Http.fileReply` ([Serve static files](#serve-static-files)). No route handler runs and
  no context is needed. The pages have the bytes of the live pages.
- Only static pages belong here. A page that depends on the person who asks (the session, the query) is
  served by its route.
- GizStack does this for the content pages of its own site: it writes `Content.staticPaths` after each deploy and
  answers those paths from the files with `public, no-cache`.

## Scaling live views and feed polling

- **Embedded GizDB watches**: GizDB tracks live queries over its WAL journal (`maxWatches = 1024`, `leaseMs = 60000`) and deduplicates identical live queries per principal/tenant, so thousands of visitors viewing the same catalog or flash-sale query share a single underlying watch slot while keeping independent cursor positions.
- **SQLite / PostgreSQL `feed` polling**: On SQL stores without an embedded GizDB engine, `Relay` wakes same-worker subscribers immediately on commit and polls `SELECT min/max(position) FROM feed` every 25 ms only while at least one subscriber is connected (`_waiting > 0`). For high fan-out across multiple workers or write-heavy workloads, switch to embedded GizDB (`@giz/db/app`) or keep live-watched tables focused on high-signal rows rather than high-frequency audit logs.
