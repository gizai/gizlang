---
description: Testing and deployment in a VokApp application.
---
# Testing and deployment

[Build web apps with VokApp](app.md)

## Test a web app

A handler is a function from `Request` to `Response`. Call it in a test. No server, port or
browser is necessary. There are two kinds of test:

- A test file `X.test.vok` has functions that start with `test`. It checks what needs no
  `System`: a Shape (the checks of a form), a route table, a component. The compiler certifies a
  pure test, and a test that passed is not run again while its inputs are unchanged.
- A program with `main()` can open a temporary database and test a handler with requests.

The router can be tested alone:

```typescript vok title="router.test.vok"
import {expect, test} from "vok/test";
import * as Http from "vok/http";

test("equal routes are refused", () => {
    expect(() => Http.router([Http.Route("GET", "/users/{id}", 1), Http.Route("GET", "/users/{name}", 2)]))
        .toThrow("Ambiguous route");
});
test("href escapes each segment", () => {
    const route = Http.Route("GET", "/users/{id}", 1);
    expect(route.href(Http.Params(["id"], ["a/b c"]))!).toBe("/users/a%2Fb%20c");
    expect(() => route.href(Http.Params([], []))).toThrow("id");
});
test("an invalid pattern is refused", () => {
    expect(() => Http.router([Http.Route("GET", "/users/{id", 1)])).toThrow("Captures must occupy a complete segment");
});
```

The first run gives `✓ router.test.vok  3 passed`. A second run gives:

```text
✓ router.test.vok  3 cached
```

A test that passed before is not run again (`cached`) while its meaning and the inputs its run observed are unchanged.
A failed assertion shows the test, the values and the line.

For browser journeys, use a browser automation tool against the running server.

## Deploy a web app

Build a native executable, and run it on a server:

```sh
vok build notes/app.ts -o notes-server
./notes-server
```

```text
listening on http://127.0.0.1:61100
```

- The executable runs on any x86-64 Linux server, with no system C library: no build is for the CPU
  of the build computer.
- The data folder (`data` in the tutorial) is relative to the working directory. Run the executable
  from the folder that holds the data, and back up that folder.

### Compare package sizes

Build the same entry point for the same target in separate output directories.

```sh
vok build main.vok --release -o dist/server
vok build main.vok --release --single-binary -o bundled/server
VOK_BUILD_LEVEL=-Oz vok build main.vok --release --single-binary -o compact/server
```

Compare all files required at runtime, including any `.so` and `.program` files beside the server.
Keep the license notices with either package. A single executable can bundle the libraries and
extract them at startup. It still contains the database engine. On a source build, `-Oz` optimizes
for size. Measure throughput again before choosing that build. For a smaller SQLite app, import
`@vok/app` and use the SQL store. Import `@vok/db/app` when you need embedded VokDB features
such as indexed typeahead search.

### Serve HTTPS

`vok/tls` serves the same handler over TLS with your certificate. `Tls.credentials` reads the
PEM chain and the PEM private key from their paths.

For a local test, make a self-signed certificate in `tls/`:

```sh
mkdir -p tls
openssl req -x509 -newkey rsa:2048 -nodes -keyout tls/key.pem -out tls/cert.pem -days 1 -subj "/CN=localhost"
```

`howto/https.vok`:

```typescript vok
import * as Http from "vok/http";
import * as Tls from "vok/tls";

// vok howto/https.vok /absolute/cert.pem /absolute/key.pem
function main(): i64 {
    const args = sys.arguments();
    const credentials = Tls.credentials(args[0], args[1])!;   // PEM chain (own certificate first), PEM key
    const listener = sys.listen("127.0.0.1", 61105)!;
    Tls.serve(listener, credentials, (request: Http.Request): Http.Response => {
        try {
            const q = Http.query(request);
            return Http.text(200, "Hello over TLS. q=" + q.get("q"));
        } catch (e) {
            return Http.text(e.status, e.message);   // 400: a malformed query
        }
    })!;
    return 0;
}
```

```sh
vok howto/https.vok "$PWD/tls/cert.pem" "$PWD/tls/key.pem"
curl -k -i 'https://127.0.0.1:61105/?q=two+words'
```

```text
HTTP/1.1 200 OK
content-type: text/plain; charset=utf-8
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 27

Hello over TLS. q=two words
```

- The test used a self-signed certificate, thus `curl -k`. Use a certificate from a certificate
  authority on a public server.
- The server speaks HTTP/1.1, and HTTP/2 when the browser asks for it in the TLS handshake (ALPN). With
  `TLS_DOMAINS` set, `Server.listen` also serves HTTP/3 (QUIC, UDP on the same port number) to a browser that has seen the
  `alt-svc` header. A handler does not change. Several requests of a browser share one connection and do not wait for each other.
  `vok/acme` gets certificates from an ACME authority such as Let's Encrypt.
## Share requests among servers

`Http.proxy(pool, upstream, request)` forwards a request to one server. `Http.balancer(pool, upstreams, holdMs)`
shares requests among several. `balancer.send(request)` answers like `Http.proxy`:

```typescript vok
import * as Http from "vok/http";

function main(): void {
    const pool = Http.pool(Http.poolDefaults());
    const servers = [Http.Origin(false, "10.0.0.2", 8080), Http.Origin(false, "10.0.0.3", 8080)];
    const balancer = Http.balancer(pool, servers, 5000);
    const listener = sys.listen("127.0.0.1", 61106)!;
    Http.serve(listener, (request: Http.Request): Http.Response => { return balancer.send(request); })!;
}
```

- The servers get requests in turn.
- A server that cannot be reached is not asked again for `holdMs` milliseconds. A request that is safe to
  repeat (`GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`) goes to the next server.
- A `POST` is never sent twice. The client gets `502`. `502` is also the answer when no server can be reached.
- An answer of the server with a status such as `500` is passed to the client as it is. It does not
  count as a server that cannot be reached.


## Publish content

:::status{of="vokapp"}
:::

VokApp has a CMS: Markdown collections checked by a model, menus from one `nav.md`, blocks such as
`:::cards` and `:::steps`, values bound from code, drafts and review, and `/llms.txt`,
`/llms-full.txt` and `sitemap.xml` for free. This site runs on it.

```typescript vok
import {Dir} from "vok/system";
import {Html} from "vok/html";
import * as Model from "@vok/model/model";
import * as Web from "@vok/app";
import {Content} from "@vok/app";

/** The pages under docs/ of ROOT, with the nav in nav.md: SHAPE types their frontmatter. */
export function docs(root: Dir, shape: Model.Shape, layout: (view: Content.View) => Html, labels: Web.Labels): Content.Loaded {
    const site = Content.Site("Docs", "https://example.com", "nav.md", "",
        [Content.Collection("docs", "/docs", shape, Content.Source.files("docs"))], [], [], layout, labels);
    return Content.load(root, site);
}
```

## Speak more than one language

A site of `.vhtml` pages is written in English. Each run of text a person reads is one message, together with its holes
and inline elements (`Hello <b>{name}</b>!`). A catalog `locales/TAG.json` beside the pages translates the messages:

```sh
vok i18n . --add ko      # create locales/ko.json with every message, untranslated
vok i18n .               # add new messages; --prune removes the ones no file uses
vok i18n . --check       # in CI: fail when a catalog is incomplete or a translation does not fit
```

- A catalog maps each message, written in Unicode MessageFormat 2 (`Hello {#b}{$name}{/b}!`), to its translation. An
  untranslated message shows in English. The build fails on a translation whose holes or elements do not fit.
- `<template plural={count}>` with a `<template case="one">` for each case (and `case="=0"` for an exact count) is one
  message. Each translation uses its own language's plural cases: Korean has one, Arabic six.
- Each language has its own address: `/ko/pricing` is Korean, and `/pricing` English. Links in a page keep the
  language. The language picker's links add `?hl=ko`, and a cookie keeps the choice for a year. A browser that opens an
  English address while its languages say otherwise is sent to its own language's address (307); a crawler is not. Each
  page carries its `hreflang` alternates.
- An application behind a sign-in keeps one address for every language with `byCookie(site)` (`@vok/app/pages`):
  the person's choice, then the browser's `Accept-Language`, picks the language.
