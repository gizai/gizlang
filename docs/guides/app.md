---
description: Build a server-rendered web app with GizApp.
---
# Build web apps with GizApp

Start with a [Todo application](../labs/todo-app.md). The model, form and live page are in
[`examples/apps/todo`](https://github.com/gizai/gizlang/tree/main/examples/apps/todo).

```sh
giz init my-app --template todo
cd my-app
giz live app.ts
```

Open `http://127.0.0.1:8080` in two tabs. Add an item in one tab and check the other.

## Choose your authoring mode

GizApp supports three modes. Pick **one** for your project and do not mix `.ghtml` dialects inside the same app:

| Mode | Entry file | Model & `.ghtml` syntax | Best for |
| --- | --- | --- | --- |
| **Native Gizlang** (recommended) | `main.giz` | `@Model.Table` + `Pages.appOn(...)`; `.ghtml` uses `let q = "" @url;` and `table<T>("id desc")` | Production apps, embedded GizDB, Gate RBAC, custom actions, webhooks |
| **TypeScript** | `app.ts` | `schema<T>(name, { ... }, opts)` + `app(...)`; `.ghtml` uses `let q: string = url("");` and `table(Todo, "id desc")` | Quick TypeScript prototypes, Node/Bun/Deno interop |
| **Low-level HTTP** | `main.giz` | `Server.routes<C>()` + `Server.service<C>(config)` | Custom JSON APIs, proxies, streaming servers |

### Thread-safe custom actions (`app.actions`)

`app.actions(...)` runs its factory on each serving thread. Construct `Model.action(...)` values inside the factory function rather than capturing pre-built module-level `const` actions:

```giz
function appActions(): Vec<Model.AnyAction<Pages.Context>> {
    const publish = Model.action<Pages.Context, PublishIn, PublishOut>(
        "publish", "Publish an item", (ctx, input) => { ... }
    );
    return [publish.any];
}
const app = Pages.appOn(site, shapes, "data", store, undefined).actions(() => appActions());
```

### Switching from SQLite to embedded GizDB (`@giz/embedded`)

Install the embedded GizDB component non-interactively:

```sh
giz component add embedded --yes
```

Then replace `Sql.open(...)` + `Pages.appOn(...)` with `DbApp.app(...)` from `@giz/db/app` (the component package `@giz/embedded` provides the `@giz/db`, `@giz/db/local`, and `@giz/db/app` import namespaces):

```giz
import * as DbApp from "@giz/db/app";
import * as Model from "@giz/model/model";
import {site} from "./pages/.routes";

function main(): i64 {
    const app = DbApp.app(site, [Model.shape<Item>()], "./data");
    return app.listen(8080); // honors PORT and LISTEN/HOST environment variables
}
```

## Guides

- [Routing and components](app-routing.md)
- [Forms, actions and search](app-forms.md)
- [Live views and responses](app-live.md)
- [Sessions and access policies](app-access.md)
- [Testing and deployment](app-deploy.md)

## What GizApp is

Use `@giz/app` for web applications and `gizlang/NAME` for standard modules.

| Module | Use it for |
| --- | --- |
| `gizlang/http` | The HTTP server (`serve`), `Request`, `Response`, headers, streamed replies; routes (`router`, `Route`, `resolve`, `href`), CORS (`Cors`, `corsHeaders`, `withCorsHeaders`, `corsPreflight`), same-origin (`sameOrigin`, `crossSite`), extractors (`jsonReply<T>`, `jsonBody<T>`, `formBody`, `queryOf`), redirects, cookies, static files, URL encoding, gzip |
| `gizlang/html` | The `Html` type that markup compiles to, `each`, `when`, `Shadow` (declarative shadow DOM) |
| `@giz/app` | GizApp: what an app is written with: pages (`Pages`), components, forms, actions, live views, content and data views |
| `@giz/app/server` | The server under an app: the shell, fluent routes (`Server.routes<C>()`: `.get`/`.post`/`.put`/`.patch`/`.del`, `.nest`, `.merge`, `.before`, `.wrap`, `.protectOrigin`, `.cors`, `.limit`, `.cached`), server pipeline (`Server.service<C>(config)` with `compress`, `security`, `origin`, `protectOrigin`; `Compiled.handle`), `Server.SecurityHeaders`, `Server.renderCache`, extractors (`Server.jsonBody<T>`, `Server.jsonReply`, `Server.formBody`, `Server.queryOf`), static pages (`Server.prerender`), listening (`Serving.compress`, `Serving.security`) and sessions |
| `@giz/model/model` | The record model: annotations, `Shape`, input checks, `Rejection`, DDL and JSON ([Model your data](model.md)) |
| `@giz/model/data` | The app's database: `Data.open` gives a `Db` with every verb; `Engine` ([Data access](data-access.md)) |
| `@giz/model/query` | Typed reads: `Query.from<R>()` gives a `Query<R>` ([Data access](data-access.md#query-what-to-read)) |
| `gizlang/sql/sqlite` | An embedded SQLite database |
| `gizlang/security` | Signed session tokens and typed claim tokens (`Security.signClaims<T>`, `Security.verifyClaims<T>`) |
| `gizlang/tls` | HTTPS with your certificate |
| `gizlang/test` | vitest's `test` and `expect` for `X.test.giz` files (also as `vitest`) |

Pages and screens are `.ghtml` files ([GHTML](../reference/ghtml.md)). Markup in a `.giz` expression has the same
syntax as TSX; its descriptive name is GSX. Both compile to the writes of `gizlang/html`.

- A lowercase tag writes HTML.
- A capitalized tag calls a typed component function.
- `{value}` writes escaped text. Strings, integers, floats and `Html` values can be children.
- A markup expression has the type `Html`. Its bytes are in `.markup`.

## Explanation: how GizApp differs from Next.js

### Server HTML is the state

In Next.js, the server renders React components to HTML. Then the browser downloads the
component code and the serialized props, and hydrates the page: React builds its tree again
and attaches the event handlers.

In GizApp, a component is a function that writes escaped HTML bytes on the server. Nothing
goes to the browser except the HTML, and the scripts that you add yourself. There is no hydration
step, because there is no client tree to build. A page works before any script loads, and it
works with JavaScript disabled. Interaction is added at small boundaries, with native controls
and Web Components that use the DOM that the server sent.

The cost is that a page does not change in the browser without a new request, a stream or your
own script. GizApp keeps the authoritative state on the server, and the browser keeps only
local interaction state.

### Routes are data, and their targets are typed

A Next.js route is a file path. A Remix route is a module in a route config. A GizApp route
is a value: method, pattern and a typed target. The router compiles all declarations one time,
and refuses ambiguity. Thus:

- With `Http.Router<Endpoint>`, the compiler checks that `match (found.target)` handles each endpoint. With
  `Server.routes<C>()` and `Server.service<C>(config)`, routes compose fluently (`.get`/`.post`/`.put`/`.patch`/`.del`, `.nest`, `.merge`) around `Server.Handle<C>`.
- Links come from the same declaration (`route.href(params)` or `Server.link`), so a changed pattern changes each link.
- Policies, origin checks, CORS, rate limits, and render caching attach cleanly (`.before`, `.wrap`, `.protectOrigin`, `.cors`, `.limit`, `.cached`), while compression (`compress`) and security headers (`security`) apply once at the server edge (`Server.service` / `Server.Serving`).
- Extractors decode inputs and replies directly into typed records (`Server.jsonBody<T>`, `Server.jsonReply`,
  `Server.formBody`, `Server.queryOf`).
- 404, 405 with `Allow`, `OPTIONS` preflight, CORS on 404/405, and `HEAD` come from `Compiled.handle`, not from each handler.

### Actions are ordinary typed functions

A Next.js Server Action is a function that the framework calls through a generated endpoint. In
GizApp, the form posts to a declared route, and the handler is an ordinary function with
typed inputs and a typed `Response`. The form works without JavaScript. Validation stays on the
server, and the answer follows Post/Redirect/Get: `303` on success, `422` with the form on
failure.

GizApp goes one step further: an Action is derived from one record type, with its validation, its
form, its JSON answer and its agent tool description ([GizApp](https://gizstack.com/gizapp)).

### One process, native code

A GizApp app compiles to one native executable. The HTTP server, the router, the HTML
writer and the database driver are in the same program. There is no Node.js runtime and no
separate bundler.

## Where to go next

- [Design screens](design.md): the parts, tokens and themes that every screen is made of.
- [Command line guide](command-line.md): `check`, `test`, `build`, `live` and packages.
- [Start with Gizlang](../quickstart.md) to install the CLI and build your first program.
- [Packages](packages.md): split an app into modules with a pinned manifest.
- [GizApp](https://gizstack.com/gizapp): models, Actions, live views and the CMS.
- [Model your data](model.md): record declarations, validation, migrations and access policy.
- [Data access](data-access.md): the DAL, typed queries, external databases, transactions and live feeds.
- The official examples ([the examples index](https://github.com/gizai/gizlang/blob/main/examples/README.md)): `examples/apps/todo` (live app), `examples/apps/islands` (Web Component islands), and `examples/app/http` (HTTP routes and forms without a model).
