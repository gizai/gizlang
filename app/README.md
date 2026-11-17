# GizApp

GizApp (`gizapp`, `app/`) builds typed applications for the web, terminals and desktop windows. It replaces Next.js
(and React, Express, an ORM and a realtime service) on Gizlang, from the record type up.

Pages, components and the terminal and window front ends share one package. GizBrowser uses its client contracts and
kernel. `app-host` builds only the host and terminal and window front ends over the framework and GizBrowser, with no
separate package or import name. A web server does not build or load the renderer.

- One program serves pages, actions, static files, gzip and realtime on serving threads in one process,
  over SQLite or PostgreSQL.
- An optional browser kernel adds interaction to the pages that need it. Static pages do not need it.
- Kernel transfer size and application costs must name the measured revision.
- [bench/app](../bench/app/app/README.md) contains dated comparisons with other stacks.

| Topic | Owner |
| --- | --- |
| The complete web design and ownership rules | [the web internals](../docs/internals/app.md) |
| The public API (`gizapp`): what GizApp exports, and what stays private | [the web internals §2](../docs/internals/app.md#2-the-gizapp-public-api) |
| The private implementation files, their usage in this repository, and dated evidence | This README |

## Contents

- [Modules](#modules)
- [Offline apps](#offline-apps)
- [Terminal and window apps](#terminal-and-window-apps)
- [Node, Bun, Deno and giz](#node-bun-deno-and-giz)
- [The reference app](#the-reference-app)

## Modules

| Module | Owns |
| --- | --- |
| `html.giz` | HTML written into bytes, escaped by default (`gizlang/html` escape). Forms derived from a Shape. Patches for keyed elements (`data-k`). Pages are written as markup (TSX), compiled to `Html` of `gizlang/html`, as `orgPage` of `stack/view.giz` is: the same bytes as the writer written by hand, with no manual escapes. |
| `kernel.giz` | All the JavaScript of the page: one delegated submit listener (forms post to `/_a/ID` with their handler id), and one live channel (a WebSocket at `/_s`) that carries every subscribed element of the page and applies the patches. No hydration: the HTML of the server is the state. |
| `app.giz` | What the handler of every application shares: the page shell (`Shell`: lang, version, style, kernel) and ETag, buffered and progressive pages (`page`, `html`, with out-of-order regions: `slot`, `fill`), the route handlers (`route`, `serve`), HMAC-signed `__Host-s` session cookies and Bearer tokens, the cross-site rule of the serving loop, inputs from forms or JSON, action and subscription answers, `listen` (gzip, the port that it got); `enhancement` (Web Components, [components/](components/README.md)), `client` (a Wasm client), `offline` (below). |
| `markdown.giz` | Markdown (CommonMark blocks and inlines, GFM tables, task lists, strikethrough, autolinks, fenced code) to escaped HTML. Also the patches that bring a page from one rendering of a growing text to the next: a streamed answer renders only its last block again. `parse` is the one parse of a content page: frontmatter, GitHub alerts, `:::name{key="value"}` blocks and `{{path}}` values through `Hooks`, and a `Document` with the title, headings with unique ids, plain text, links, fences, blocks, values and problems. |
| `content.giz` | File collections checked by a model Shape. A site gives navigation, bindings, blocks, labels and a layout. `load` parses entries; `check` checks links through the program's router and reads bindings. `routes` and `handle` serve pages, resolved Markdown, llms.txt, llms-full.txt and sitemap.xml. Built-in blocks use the UI components. |
| `admin.giz` | The default app of stored Shapes: list, detail and create screens, made from the Shape values when the app runs (nothing is generated). Their forms post to the host's tools `add_T`, `update_T` and `remove_T`. Each screen is a slot that `override` replaces; `list`, `detail` and `create` are the defaults to call. A Pages app adds them with `Application.admin` (`examples/apps/atlas`). |
| `assets.giz` | The source graph: scripts (real imports, import map, lazy modules, minifier), style sheets (`@import`, layers, CSS modules, `var()` checks, source maps), content-named files, and the disclosure audit. `Web.sources` links a graph into a shell. Text modules (`import {text} from "./x.css"`) hold any file as a string. |
| `kernel/` | What the page client runs beside it: `elements.js`, `worker.js`, `fill.js` and `offline.css`. `kernel.giz` serves the client (`client/kernel.giz` linked for a browser, `client/.script`) after `fill.js` and `elements.js`. |
| `uploads.giz` | Multipart forms: the fields, the files (`Upload`) and their checks against a Shape's `@File` fields. |
| `jobs.giz` | `gizapp/jobs`: one durable job record for an app's queue, its recurring jobs and its long runs: `enqueue`, `schedule`, `claim` and `finish` with retries; `advance` and `serve` step a run within its time budget, with a renewed lease, checkpoints and `control` (pause, cancel, retry). A claim is the next generation of the job's lease, and every change is a compare-and-set on it, so a stale claim cannot settle a job. |
| `presence.giz`, `outbox.giz`, `files.giz`, `counters.giz` | `gizapp/presence`: who is in a room, by leases. `gizapp/outbox`: sent mail with its state, under a daily limit. `gizapp/files`: stored files, their bytes in a folder by SHA-256 and their records in the database, under a quota. `counters.giz` is the one count under a cap that the limit and the quota raise. |
| `contract.giz` | `contractRoute`: the app's routes, actions and files as one JSON document at `/_contract`. |
| `doctor.giz` | `doctor`, `doctorReport`, `weights`: the gaps of a setup as `Problem`s. |
| `components/*.ghtml` | `Field`, `DateField`, `Check`, `Chip`, `Combobox`, `Dialog`, `Menu`, `Palette`, `Chart`, `Terminal` and `Desktop` (noVNC), on native elements. |
| `pages.giz` | File-system routing: a folder of `.ghtml`, `.md` and `.html` files is a site (`site`, `handle`, `handler`, `shell`), a lower-case `.giz` file in it an endpoint of every method (`endpoint`, its `handle(props)`), and the host of its tables (`standalone`, `hosted`); `app` serves a site over its own database, with many people signed in by Auth (`Application.signIn`), and what answers beside the pages, streamed both ways (`Application.mount`). [GHTML](../docs/reference/ghtml.md) |
| `tailwind.giz`, `tokens.giz` | Tailwind v4 as a build step (the pinned, checked standalone compiler; the style sheet of the classes a site uses, kept by content) and DTCG design tokens as CSS custom properties or `@theme`, with `dark` and brand overlays. [GHTML §6](../docs/reference/ghtml.md#6-style) |
| `region.giz` | The live parts of a page: `range`, `list` and `title` render a part whole, or a row alone, when the live channel runs the page for a change (`Table.Focus`). [GHTML §5](../docs/reference/ghtml.md) |
| `table.giz` | The table of a `.ghtml` page: `table<T>(context, order)`, its rows, `where` (with an order and a limit), `count` and `removeWhere` queries, `create`, `set`, `remove`, the atomic change of one field and the live watch, all through the Gate. Its `Meter` keeps the first refusal or failure of a request and its reads and writes. |
| `theme/*.json` (`base`, `dark`, `light`, `ocean`, `emerald`, `amber`, `rose`) | The default theme and built-in project presets in DTCG tokens (`uiTheme`, `uiPreset`, `uiPresetNames`, `uiTokensFor`, `uiStyleFor`): every value of the built-in components, verified for WCAG AA contrast. A site switches presets in one call or overlays its own tokens. [GHTML §6](../docs/reference/ghtml.md#6-style) |
| `components/ui.ghtml`, `components/ui.css` | Native server components and the shared parts of every page (button, badge, card, table, page header, empty state, form, dialog), on the theme only (`uiStyle`, `uiComponents`); data regions, time ranges and log views. [components/README](components/README.md) owns their API and examples. |

The record model, the store and the feed are the data layer, in `db/`: `model/model.giz` (the meaning of a record type as a value, `Shape`: validation, SQL rows, DDL for SQLite and PostgreSQL, additive migration, JSON and agent tool schemas, `Rejection`), `model/store.giz` (the database of an app: GizDB by default, or PostgreSQL or SQLite) and `model/relay.giz` (realtime for external SQL stores). `gizapp` uses them and does not re-export them ([APP-ARCHITECTURE §2](../docs/internals/app.md#exports-of-the-data-layer)).

## Offline apps

One call makes an app installable and usable offline: `Web.offline(shell, name, theme, icon)`. It
gives a web manifest, an icon (the first letter of the name when no icon is given), and a service
worker that `Web.listen` writes from the finished shell.

- When the worker installs, it keeps the content-named assets of the shell and the start page.
- Pages go to the network first. The worker keeps only HTML explicitly marked public, and never private or
  no-store HTML. A response that cannot be kept removes an earlier copy at its address.
- Actions go to the server. Offline, a form says so, and keeps what was typed. A Wasm client
  (`Web.client`) still answers its own actions.
- The kernel marks the html `data-offline` (a note at the bottom of the screen), and fetches the page
  again when the connection comes back.
- A new shell version is a new worker, which drops the old copies.
- Auth's sign-out clears storage and caches with Clear-Site-Data.

Checked in Chrome on comments and on the rows client, with the server stopped (2026-10-10).

## Node, Bun, Deno and giz

An app is TypeScript (`.ts` and `.ghtml`); GizApp and the SDK are `.giz`, the one source on every host. The language is
[GHTML §10](../docs/reference/ghtml.md#10-on-node-bun-deno-and-giz). [examples/apps/todo](../examples/apps/todo) is the
reference app, and [tests/app/hosts](../tests/app/hosts/run.giz) runs it on each runtime.

- On giz the app compiles to native code (`giz app.ts`): `start.giz` is its `app` and `schema` over `pages.giz`, and
  the CLI gives `app` the site of the pages folder (`tools/cli/sources.giz` `gizappApp`).
- For Node (24 or later), Bun and Deno, `giz publish --npm OUT` generates the packages `gizlang` and `gizapp` from the
  checked `.giz` sources: ES modules and `.d.ts` files. The app then runs with no build: `node app.ts`, `bun app.ts`,
  `deno run -A app.ts`. A native of the SDK is a Node leaf in `sdk/node/`, on the runtime's standard APIs only; no
  algorithm is written twice ([COMPILER](../docs/internals/compiler.md)). The package carries the GHTML compiler as
  JavaScript: `app/node/index.js` is its `app`, whose `listen` compiles the pages folder to `.gizapp/`
  (`tools/cli/ghtml.giz` `javascriptSite`) and serves its site.

## The reference app

[Atlas](../examples/apps/atlas) is the complete app on GizApp: pages, live reads, an Action of its own, sign-in and
per-deal grants through the Gate. `bin/gizlang tests/app/run.giz` drives it end to end as a built server.

## Terminal and window apps

`gizapp/host` serves the app on a Unix socket of the run and starts its front end. The app does not know its front end;
the program's `main` joins the two.

```gizlang
import * as Host from "gizapp/host";
import * as Tui from "gizapp/tui";
import * as Pages from "gizapp/pages";
import * as Local from "gizdb/app";

function pages(): Pages.Site {
    return Pages.site([Pages.markdown("/", "# Notes")], [], []);
}
export function main(): i64 {
    return Host.run(() => Local.app(pages, [], "data"), "notes", "/", (at: Host.Site): i64 => Tui.show(at));
}
```

- `host.giz` owns the run: `run`, `close`, `socketOf` and `networkOf`.
- `tui.giz` lays pages out on the terminal cell grid (`@media (grid)`) and sends only changed cells.
- `window.giz` renders each view in its own process. `Host` holds views in layers; `Hooks` adds tabs and commands.

GizDesk (`giz desk --terminal`), GizBrowser (`browser-app/`) and `giz ai` use these front ends.
