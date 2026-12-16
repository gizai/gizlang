---
description: Routing and components in a GizApp application.
---
# Routing and components

[Build web apps with GizApp](app.md)

## Organize pages with file-system routing

GizApp organizes applications into a `pages/` directory where the file structure directly defines the application routes ([GHTML reference](../reference/ghtml.md#7-pages-a-folder-of-files-is-a-site)):

| Pattern | Route address | Description |
| --- | --- | --- |
| `pages/index.ghtml` | `/` | The root page of the directory |
| `pages/blog/[slug].ghtml` | `/blog/{slug}` | Dynamic single parameter; read via `params.get("slug")` |
| `pages/docs/[...path].ghtml` | `/docs/{path...}` | Catch-all segment; `docs/[...path].ghtml` matches `/docs/a/b/c` |
| `pages/(admin)/settings.ghtml` | `/settings` | Route group; scopes `_layout.ghtml` without adding to the URL |
| `pages/_layout.ghtml` | (none) | Nested layout wrapping descendant pages at `<slot/>` |
| `pages/_middleware.giz` | (none) | Route middleware; exports `before(props): Option<Http.Response>` |
| `pages/api/[id].giz` | `/api/{id}` | Endpoint handling any method: `export function handle(props)` |
| `pages/404.ghtml` | (none) | Custom not-found error page (status 404) |
| `pages/about.md` | `/about` | Markdown document rendered inside layouts |
| `components/Card.ghtml` | (none) | Capitalized component; auto-imported without explicit `import` |

Every page automatically accesses ambient bindings in its script and markup:
- `me`: The authenticated identity (`Option<Security.Identity>`), or `"public"`.
- `params`: Dynamic route parameters (`Http.Params`).
- `request`: The incoming `Http.Request`.
- `form`: Form-posted parameters (`Http.Params`).
- `locale` and `languages`: Current language and site language list.
- `error`: Form validation refusal message, displayed in `<output role="alert">{error}</output>`.
- `routed`: Whether the site has a page at a path, so a shared layout links only to the pages its site serves.
- `mount`: In a layout, its own address with the names filled in (`/{org}` gives `/acme`), so a layout that another
  site mounts below a path links from there.

A `.giz` page whose subject is gone or is not the person's calls `Pages.answer(props, response)`: the request gets that
answer (a 404, a 403 or a redirect) in place of the page and its layouts.

In `.ghtml` pages, use the syntax matching your project's entry language (never mix the two in one project):

| Dialect | Entry file | URL state in `.ghtml` | Table binding in `.ghtml` | Table access in `.giz` endpoints |
| --- | --- | --- | --- | --- |
| **Native Gizlang** (recommended) | `main.giz` | `let filter = "all" @url;` | `const todos = table<Todo>("id desc");` | `Table.table<Todo>(props.context, "id desc")` |
| **TypeScript** | `app.ts` | `let filter: string = url("all");` | `const todos = table(Todo, "id desc");` | `Table.table<Todo>(props.context, "id desc")` |

In standalone `.giz` API endpoints (`pages/api/*.giz`), `table` is not a keyword and `props.context` has no `.table` method; import `* as Table from "@giz/app/table"` and call `Table.table<Todo>(props.context, "id desc")`.

## Declare routes and read parameters

A route is `Http.Route(METHOD, PATTERN, TARGET)`. `TARGET` is any value. Usually it is a union
of endpoints.

| Pattern part | Meaning |
| --- | --- |
| `/users` | A literal segment |
| `/users/{id}` | `{id}` captures one segment |
| `/files/*path` | `*path` captures the rest of the path, with its slashes |

- A literal segment has priority over a capture. A capture has priority over a rest capture.
  The order of the declarations has no effect.
- Two equal routes are refused when you call `Http.router`.
- Each captured value is decoded one time. A bad escape such as `%ZZ` gets `400`.
- `found.params.get(name)` gives the text. `found.params.integer(name)` gives an `Option<i64>`.
- `route.href(Http.Params(names, values))` makes a URL from a declaration. It escapes
  each segment. A missing parameter is an error.
- `Http.query(request)` decodes the query one time to `Params`. `get(name)` gives the first value,
  or `""`. A malformed query is an error with status 400 ([Serve HTTPS](app-deploy.md#serve-https) has an example).

The how-to examples are in a folder `howto`, next to the app. Run them from the same folder as
the tutorial.

`howto/routes.giz`:

```typescript gizlang
import * as Http from "gizlang/http";

type Endpoint = | { kind: "readme"; } | { kind: "file"; } | { kind: "user"; };
function fileRoute(): Http.Route<Endpoint> { return Http.Route("GET", "/files/*path", Endpoint.file()); }
function main(): i64 {
    const routes = Http.router([
        Http.Route("GET", "/files/readme", Endpoint.readme()),   // a literal segment wins over a capture
        fileRoute(),                                             // *path captures the rest of the path
        Http.Route("GET", "/users/{id}", Endpoint.user()),       // {id} captures one segment
    ])!;
    console.log(fileRoute().href(Http.Params(["path"], ["docs/a b.txt"]))!);
    const listener = sys.listen("127.0.0.1", 61102)!;
    Http.serve(listener, (request: Http.Request): Http.Response => {
        try {
            const found = routes.resolve(request);
            match (found.target) {
                Endpoint.readme() => { return Http.text(200, "the readme"); }
                Endpoint.file() => { return Http.text(200, "file " + found.params.get("path")); }
                Endpoint.user() => { return Http.text(200, "user " + found.params.get("id")); }
            }
        } catch (response) {
            return response;   // 404, 405 with Allow, or 400 for a bad escape
        }
    })!;
    return 0;
}
```

```sh
giz howto/routes.giz
```

It prints the URL that `href` made, and then serves requests:

```text
/files/docs/a%20b.txt
```

```sh
curl http://127.0.0.1:61102/files/readme
curl http://127.0.0.1:61102/files/docs/a%20b.txt
curl http://127.0.0.1:61102/users/kim%2Fx
curl -i http://127.0.0.1:61102/users/%ZZ
curl -i -X DELETE http://127.0.0.1:61102/users/1
```

```text
the readme
file docs/a b.txt
user kim/x

HTTP/1.1 400 Bad Request
content-type: text/plain; charset=utf-8
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 28

Invalid path escape or UTF-8

HTTP/1.1 405 Method Not Allowed
content-type: text/plain; charset=utf-8
allow: GET, HEAD
date: Wed, 14 Oct 2026 02:01:14 GMT
content-length: 18

method not allowed
```

`%2F` in `{id}` stays in the one segment: the value is `kim/x`.

Parameters are text. Convert them with `params.integer` or your own check. With GizApp, a route
target is a typed record, so `{id}` is an `i64`, converted when the request comes.

## Name the parameters of a route in a record

A parameter named in a pattern is text that a handler reads by name, and a misspelled name is found when the route runs.
`Server.path<P>(method, pattern)` takes the parameters from a record `P` instead. The names in the pattern are
exactly the field names of `P`. The program stops at start-up, not at the first request, when they differ:

```typescript gizlang
import * as Http from "gizlang/http";
import * as Server from "@giz/app/server";

type Site = { name: string; };
type Thread = { target: string; page: i64; };

/** The route of a page of a thread. */
export function threadRoute(): Http.Route<Server.Handle<Site>> {
    const thread = Server.path<Thread>("GET", "/t/{target}/{page}");
    console.log(Server.link(thread, { target: "abc", page: 3 })!);   // /t/abc/3
    return Server.typed(thread, (site: Site, request: Http.Request, p: Thread): Http.Response => {
        return Http.text(Http.STATUS_OK, p.target + " " + string(p.page));
    });
}
```

- A field type is checked and converted like a form field: `page` is a number, and `/t/abc/x`, whose
  parameter does not convert, answers `404`.
- `Server.link(path, params)` makes the URL and escapes each segment. A misspelled field is a compile error
  (`E_FIELD`), and a link cannot name a parameter the route does not have.
- Use the same `path` value for the route and for its links.

## Compose an app of features

A feature is one value with everything a part of an app brings: its tables, actions, mounts, custom elements, data
upgrades and keepers. `Application.use` installs the tables, adds the rest, and runs each upgrade once (the table
`upgrades` records the ones done):

```giz
const notes: Pages.Feature = {
    name: "notes", shapes: [Model.shape<Note>()], actions: () => [share().any],
    upgrades: [{ id: "notes.titles", run: (app: Pages.Application): Vec<string> throws string => [] }]
};
const app = Local.app(site, [], "data").use([notes]);
```

An action is declared once (`Model.action`, or `Model.tool` for one whose run throws a reason) and serves pages, the
JSON API and agents alike; its input may be any record, list or option.

## Make layouts and components

A component is a function. It takes a props record, and, if it has children, an `Html` value.
It returns `Html`.

```typescript gizlang
import {Html} from "gizlang/html";

type LayoutProps = { title: string; };
export function Layout(p: LayoutProps, children: Html): Html {
    return <html lang="en">
        <head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>{p.title}</title></head>
        <body><header><a href="/">Notes</a></header><main>{children}</main></body>
    </html>;
}
```

- Call it as `<Layout title="Notes">…</Layout>`. A props value in braces is a typed expression:
  `<Counter start={3}/>`.
- A nested layout is a component that calls another component.
- Lists: `<li each={n of items}>{n.title}</li>`.
- Conditions: `<p if={condition}>…</p>`, then `else-if` and `else` on the next elements.
- A component has no state and no lifecycle. It runs on the server for each request.
- Text that you trust as HTML goes in with `raw(text)` from `gizlang/html`. Do not use it for
  user input.

## Use Web Components

Use a Web Component when a part of the page needs browser behavior. The `Shadow` component of
`gizlang/html` writes a declarative shadow root. The browser makes the shadow DOM from the HTML,
before scripts run. Keep the meaningful content in light DOM, and show it through a `<slot>`.

`howto/components.giz`:

```typescript gizlang
import * as Http from "gizlang/http";
import {Html, Shadow} from "gizlang/html";

type CounterProps = { start: i64; };
/** A Web Component rendered on the server: the shadow root is in the HTML. */
function Counter(p: CounterProps, children: Html): Html {
    return <note-counter>
        <Shadow delegatesFocus={false}><button type="button">+1</button> <output>{p.start}</output> <slot/></Shadow>
        {children}
    </note-counter>;
}
type Endpoint = | { kind: "home"; } | { kind: "asset"; };
function main(): i64 {
    const routes = Http.router([Http.Route("GET", "/", Endpoint.home()), Http.Route("GET", "/static/*path", Endpoint.asset())])!;
    const listener = sys.listen("127.0.0.1", 61104)!;
    Http.serve(listener, (request: Http.Request): Http.Response => {
        try {
            const found = routes.resolve(request);
            match (found.target) {
                Endpoint.home() => {
                    const view = <html lang="en"><head><meta charset="utf-8"/><title>Counter</title>
                        <script type="module" src="/static/counter.js"></script></head>
                        <body><Counter start={3}><span>clicks</span></Counter></body></html>;
                    return Http.Response(200, [Http.Header("content-type", "text/html; charset=utf-8")], b"<!doctype html>" + view.markup);
                }
                Endpoint.asset() => {
                    const dir = sys.directory("howto/public")!;
                    const response = Http.file(dir, request, found.params.get("path"), sys.time());
                    dir.dispose();
                    return response;
                }
            }
        } catch (refusal) {
            return refusal;
        }
    })!;
    return 0;
}
```

`howto/public/counter.js` is a plain JavaScript module in a static folder:

```js
// Upgrades the server-rendered <note-counter>. The shadow root already exists.
customElements.define("note-counter", class extends HTMLElement {
  connectedCallback() {
    const output = this.shadowRoot.querySelector("output");
    this.shadowRoot.querySelector("button").addEventListener("click", () => { output.value = String(Number(output.value) + 1); });
  }
});
```

Run `giz howto/components.giz`, and open <http://127.0.0.1:61104/>. The server sends:

```text
<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Counter</title><script type="module" src="/static/counter.js"></script></head><body><note-counter><template shadowrootmode="open" shadowrootclonable><button type="button">+1</button> <output>3</output> <slot></slot></template><span>clicks</span></note-counter></body></html>
```

In a Chromium browser, the element had its shadow root from the HTML. After two clicks, the output showed
`5`, and the light DOM `<span>` still said `clicks`.

- The script does not make the DOM again. It only adds behavior to the DOM that the server sent.
- With GizApp, register an island Web Component once on the shell with `Server.enhancement(shell, tag, script, style)`:
  the kernel loads its module and style only on pages or patches that contain that tag. Pass typed JSON state via
  `data-props`, map `CustomEvent`s to server actions via `data-on="event:action"` (optimistic UI with automatic server
  rollback on refusal), and mark client-owned subtrees with `data-own` so live morphs preserve them. See
  [`examples/apps/islands/main.giz`](https://github.com/gizai/gizlang/blob/main/examples/apps/islands/main.giz).
- Browser code can also be Gizlang: `client` compiles it to WebAssembly, and a live update replaces it in place.
