---
description: Build a server-rendered web app with VokApp.
---
# Build web apps with VokApp

Start with [the native Todo app](https://github.com/vok-sh/vok/tree/main/examples/apps/todo-vok).
For TypeScript, use the [Todo lab](../labs/todo-app.md). Run `vok doc --compact` for a short reference.

```sh
vok init my-app --template todo
cd my-app
vok live main.vok
```

Open `http://127.0.0.1:8080` in two tabs. Add an item in one tab and check the other.

## Choose your authoring mode

Choose an entry file and model declaration. The page parser accepts both URL and table spellings in either app.

| Mode | Entry file | Model & `.vhtml` syntax | Best for |
| --- | --- | --- | --- |
| **Native Vok** (recommended) | `main.vok` | `@Model.Table` + `Pages.appOn(...)`; `.vhtml` uses `let q = "" @url;` and `table<T>("id desc")` | Production apps, embedded VokDB, Gate RBAC, custom actions, webhooks |
| **TypeScript** | `app.ts` | `schema<T>(name, { ... }, opts)` + `app(...)`; `.vhtml` uses `let q: string = url("");` and `table(Todo, "id desc")` | Quick TypeScript prototypes, Node/Bun/Deno interop |
| **Low-level HTTP** | `main.vok` | `Server.routes<C>()` + `Server.service<C>(config)` | Custom JSON APIs, proxies, streaming servers |

### Thread-safe custom actions (`app.actions`)

`app.actions(...)` runs its factory on each serving thread. Construct `Model.action(...)` values inside the factory function rather than capturing pre-built module-level `const` actions:

```vok sketch
function appActions(): Vec<Model.AnyAction<Pages.Context>> {
    const publish = Model.action<Pages.Context, PublishIn, PublishOut>(
        "publish", "Publish an item", (ctx, input) => { ... }
    );
    return [publish.any];
}
const app = Pages.appOn(site, shapes, "data", store, undefined).actions(() => appActions());
```

### Switching from SQLite to embedded VokDB (`@vok/embedded`)

Install the embedded VokDB component non-interactively:

```sh
vok component add embedded --yes
```

Then replace `Sql.open(...)` + `Pages.appOn(...)` with `DbApp.app(...)` from `@vok/db/app` (the component package `@vok/embedded` provides the `@vok/db`, `@vok/db/local`, and `@vok/db/app` import namespaces):

```vok sketch
import * as DbApp from "@vok/db/app";
import * as Model from "@vok/model/model";
import {site} from "./pages/.routes";

function main(): i64 {
    const app = DbApp.app(site, [Model.shape<Item>()], "./data");
    return app.listen(8080); // honors PORT and LISTEN/HOST environment variables
}
```

### Move to PostgreSQL

Pass the same shapes and a PostgreSQL URL to `Sql.open` with `Pages.appOn` to omit the
embedded engine. If you keep `DbApp.app`, its store reads `DATABASE_URL` before the folder.
Use `pool=N` in the URL to limit connections per process. Budget for every replica and migration job.

1. Run `db.plan(shapes)` against the target. Review the SQL before `db.install(shapes)`.
2. Transfer the rows and grants separately. Compare keys, counts and restricted reads.
3. Test concurrent checkout, rejection rollback and searches with known result IDs.
   VokDB uses `@Model.Search` indexes for typeahead. SQLite uses substring matching.
   PostgreSQL needs its own search implementation for this feature.
4. Stop writes for the final sync. Switch the URL and check reads on each replica.
   Keep the old store until you can account for every new write on rollback.

## Guides

- [Routing and components](app-routing.md)
- [Forms, actions and search](app-forms.md)
- [Live views and responses](app-live.md)
- [Sessions and access policies](app-access.md)
- [Testing and deployment](app-deploy.md)

Start with `vok new notes --template todo` for native Vok or `vok new notes --template todo-ts`
for TypeScript. Both use the same templates as `vok init` and start on SQLite. The first build
compiles the libraries once and caches them. For embedded VokDB, use the native project and
replace the SQLite setup with `DbApp.app(site, [Model.shape<Todo>()]).threads(2).listen(8080)`
from `import * as DbApp from "@vok/db/app";`. Use a VokDB folder as `DATABASE_URL` and
remove the SQLite seed script if you start with an empty database.

## What VokApp is

Use `@vok/app` for web applications and `vok/NAME` for standard modules.

| Module | Use it for |
| --- | --- |
| `vok/http` | The HTTP server (`serve`), `Request`, `Response`, headers, streamed replies; routes (`router`, `Route`, `resolve`, `href`), CORS (`Cors`, `corsHeaders`, `withCorsHeaders`, `corsPreflight`), same-origin (`sameOrigin`, `crossSite`), extractors (`jsonReply<T>`, `jsonBody<T>`, `formBody`, `queryOf`), redirects, cookies, static files, URL encoding, gzip |
| `vok/html` | The `Html` type that markup compiles to, `each`, `when`, `Shadow` (declarative shadow DOM) |
| `@vok/app` | VokApp: what an app is written with: pages (`Pages`), components, forms, actions, live views, content and data views |
| `@vok/app/server` | The server under an app: the shell, fluent routes (`Server.routes<C>()`: `.get`/`.post`/`.put`/`.patch`/`.del`, `.nest`, `.merge`, `.before`, `.wrap`, `.protectOrigin`, `.cors`, `.limit`, `.cached`), server pipeline (`Server.service<C>(config)` with `compress`, `security`, `origin`, `protectOrigin`; `Compiled.handle`), `Server.SecurityHeaders`, `Server.renderCache`, extractors (`Server.jsonBody<T>`, `Server.jsonReply`, `Server.formBody`, `Server.queryOf`), static pages (`Server.prerender`), listening (`Serving.compress`, `Serving.security`) and sessions |
| `@vok/model/model` | The record model: annotations, `Shape`, input checks, `Rejection`, DDL and JSON ([Model your data](model.md)) |
| `@vok/model/data` | The app's database: `Data.open` gives a `Db` with every verb; `Engine` ([Data access](data-access.md)) |
| `@vok/model/query` | Typed reads: `Query.from<R>()` gives a `Query<R>` ([Data access](data-access.md#query-what-to-read)) |
| `vok/sql/sqlite` | An embedded SQLite database |
| `vok/security` | Signed session tokens and typed claim tokens (`Security.signClaims<T>`, `Security.verifyClaims<T>`) |
| `vok/tls` | HTTPS with your certificate |
| `vok/test` | vitest's `test` and `expect` for `X.test.vok` files (also as `vitest`) |

Pages and screens are `.vhtml` files ([VHTML](../reference/vhtml.md)). Markup in a `.vok` expression has the same
syntax as TSX; its descriptive name is GSX. Both compile to the writes of `vok/html`.

- A lowercase tag writes HTML.
- A capitalized tag calls a typed component function.
- `{value}` writes escaped text. Strings, integers, floats and `Html` values can be children.
- A markup expression has the type `Html`. Its bytes are in `.markup`.

## Explanation: how VokApp differs from Next.js

### Server HTML is the state

In Next.js, the server renders React components to HTML. Then the browser downloads the
component code and the serialized props, and hydrates the page: React builds its tree again
and attaches the event handlers.

In VokApp, a component is a function that writes escaped HTML bytes on the server. Nothing
goes to the browser except the HTML, and the scripts that you add yourself. There is no hydration
step, because there is no client tree to build. A page works before any script loads, and it
works with JavaScript disabled. Interaction is added at small boundaries, with native controls
and Web Components that use the DOM that the server sent.

The cost is that a page does not change in the browser without a new request, a stream or your
own script. VokApp keeps the authoritative state on the server, and the browser keeps only
local interaction state.

### Routes are data, and their targets are typed

A Next.js route is a file path. A Remix route is a module in a route config. A VokApp route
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
VokApp, the form posts to a declared route, and the handler is an ordinary function with
typed inputs and a typed `Response`. The form works without JavaScript. Validation stays on the
server, and the answer follows Post/Redirect/Get: `303` on success, `422` with the form on
failure.

VokApp goes one step further: an Action is derived from one record type, with its validation, its
form, its JSON answer and its agent tool description ([VokApp](https://vok.sh/vokapp)).

### One process, native code

A VokApp app compiles to one native executable. The HTTP server, the router, the HTML
writer and the database driver are in the same program. There is no Node.js runtime and no
separate bundler.

## Where to go next

- [Design screens](design.md): the parts, tokens and themes that every screen is made of.
- [Command line guide](command-line.md): `check`, `test`, `build`, `live` and packages.
- [Start with Vok](../quickstart.md) to install the CLI and build your first program.
- [Packages](packages.md): split an app into modules with a pinned manifest.
- [VokApp](https://vok.sh/vokapp): models, Actions, live views and the CMS.
- [Model your data](model.md): record declarations, validation, migrations and access policy.
- [Data access](data-access.md): the DAL, typed queries, external databases, transactions and live feeds.
- The official examples ([the examples index](https://github.com/vok-sh/vok/blob/main/examples/README.md)): `examples/apps/todo` (live app), `examples/apps/islands` (Web Component islands), and `examples/app/http` (HTTP routes and forms without a model).
