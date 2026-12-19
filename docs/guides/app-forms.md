---
description: Forms, actions and search in a VokApp application.
---
# Forms, actions and search

[Build web apps with VokApp](app.md)

## Handle forms and validate input

VokApp derives the whole pattern from one record type ([Todo lab](../labs/todo-app.md#bind-the-page-to-the-table)):
the form, its parser and its validation. Without a model, the pattern is:

1. A native `<form method="post" action={…}>`, with its URL from a route declaration.
2. A `POST` route. Its handler reads the fields from `request.body`.
3. Validation on the server. On failure, `422` and the same form, with the typed values and an
   error message. On success, `303` to the result page.

`examples/app/http` is a complete app of this kind.

- `Http.decode(text, true)` decodes one form value (`+` is a space). It gives none for a bad
  escape.
- `vok/http` limits a request body to `Http.MOST_BODY` bytes (16 MiB).
- A body may come compressed (`Content-Encoding: gzip`, `deflate` or `zstd`). `Http.content(request)` undoes it
  and `Http.contentText(request)` gives its UTF-8 text; every VokApp reader of a form, JSON or file body
  (`Server.inputs`, `Server.fields`, the tools, views and sign-in) reads through them. An unknown coding is 415.
  A streamed body takes `Http.decoding(headers)`: `feed` each piece, then `finish`. A handler that stores the
  bytes as sent (S3, a relay) does not call them and keeps the header.
- `Forms.form(shape, fields)` writes the form of a Shape, and `Server.inputs(request, shape)` reads and
  checks it. A file field (`@File`) makes the form multipart ([Take files in a form](#take-files-in-a-form)).

For routes that change data, protect them with `.protectOrigin()` on `Server.routes<C>()` (or `protectOrigin: true` on `Server.service<C>(...)`) so cross-site `POST`, `PUT`, `PATCH`, and `DELETE` requests are refused (`403`) before handlers run, and parse URL-encoded form fields with `Server.formBody(request)`. Cookies from `Http.setCookie` are `SameSite=Lax`, so other sites do not send them with a cross-site `POST`.

## Take files in a form

Mark a text field with `@File(accept, maxBytes, multiple)`. Its form control is then a file input, and the form is
`multipart/form-data`. The field holds the file name (a JSON list of names with `multiple`), so a Shape checks that a
file was chosen like any other value.

```typescript vok
import {Option} from "vok/core";
import {Submit, File} from "@vok/model/model";

@Submit("Send")
export type Attach = {
    note: string;
    @File("image/*,.pdf", 5000000, false)
    picture: string;
    @File("", 0, true)
    more: Option<string>;
};
```

- `Server.validatedInputs(request, shape)` reads the body once and returns `values` and `uploads`. It checks text
  values and each file against the Shape, including `accept` and `maxBytes`. A file in a field
  that takes none, or two files in a single-file field, is a `422` for that field.
- Each upload is `Upload { field, name, mediaType, size, bytes }`. Use `validatedInputs` when a handler needs both
  values and files. `Server.inputs` returns only values; `Server.uploads` checks and returns only files. Each call parses
  the body, so calling both separately repeats the parse.
- The kernel sends a form with a file input as `FormData`. A file dropped or pasted on the form fills its input. A form
  posted without script works the same.
- The body is read whole (`Http.MOST_BODY`). A larger upload is streamed through a mount's `upload` (or the listener's chooser); store the bytes
  with Storage.

## Keep styles and scripts in files

Write CSS and JavaScript as files and import them as text. `Assets.minifyStyle` and `Assets.minifyScript` make the
served form.

`site.css`:

```css title="site.css"
body { margin: 0; font-family: system-ui, sans-serif; }
```

`style.vok`:

```typescript vok
import {text as siteStyle} from "./site.css";
import {Assets} from "@vok/app";

export function style(): string { return Assets.minifyStyle(siteStyle); }
```

For an app with many files, `Assets.build(sources, roots, minify, maps)` reads the whole graph:

- a script imports another by its logical name (`import {a} from "app/a.js"`); `import()` makes a lazy module;
- a style sheet may `@import` another (inlined) or `layer()` it; its classes are global (a `.vhtml` file scopes its
  own `<style>`);
- `var(--x)` with no fallback and no declaration, an import cycle, an import of a file that is no source, and a source
  that no root reaches are problems, not silent output;
- `graph.audit(forbidden)` reads every served file for texts that must not leave the server (a secret, `/home/`).

`Server.sources(shell, graph, entries)` links the sheets, the import map, `modulepreload` and the entry scripts into every
page.

## See an edit at once

Under `vok live` on this machine, the host tells an open page at once when a new generation serves. It updates the
page in place, as a link does (the stylesheets sync, the form values stay); a changed kernel reloads it. If the new
generation cannot start, or an edit does not compile, its reason or the compiler's error covers the page until an
edit fixes it, while the generation before keeps serving. The terminal that runs `live` shows the same error.

`Web.doctor(shell, graph, forbidden)` lists what is wrong with the setup (an empty language or name, a graph problem, a
served file over `Web.HEAVY_BYTES`), `Web.doctorReport(found)` prints it, and `Web.weights(graph)` sizes each file.
Run them in a test so a regression fails the suite.

## Answer slow or broken calls

A handler call that runs longer than `Serving.limitMs` is cancelled and answers `504`; a fault answers `500`. A
browser gets a page and a program gets the JSON error that every refusal uses. A streamed reply (a large file, a
stream of events) may take longer: it is cut only when it writes nothing for `limitMs`.

## Update a page before the server answers

Put attributes on a form (`data-a`):

- `data-optimistic="KEY=FIELD KEY@ATTRIBUTE=FIELD"` shows the form's `FIELD` in the element keyed `KEY` (as its text, or
  as `ATTRIBUTE`) at once. If the action fails, the old value comes back; the server's patches replace it when it
  succeeds.
- A network failure never retries a mutation implicitly: its response may have been lost after the server committed.
- A `data-cancel` control in a busy form stops its request.
- `data-state` on the form is `busy`, `ok`, `error` or `cancelled`, for CSS.
- A rejected field gets `aria-invalid`, its message is in an `aria-live` slot that the control names with
  `aria-describedby`, and the first bad control takes the focus.

## Use the form and interaction components

The parts, tokens and themes of every screen are in [Design screens](design.md).

VokApp includes accessible components in `@vok/app` that render standard HTML controls with proper ARIA attributes:

```html
<script>
import {Field, Check, Chip, Dialog, controlId, describedBy} from "@vok/app";

let openDialog: bool = false;
</script>

<!-- Integrated field with label, hint, and error reporting -->
<Field name="title" label="Note title" hint="Keep it brief">
  <input id={controlId("title")} name="title" placeholder="Meeting notes" autocomplete="off" aria-describedby={describedBy("title", false)}/>
</Field>

<!-- Accessible checkbox bound to a table row field -->
<Check label={t.text}><input type="checkbox" checked={t.done}/></Check>

<!-- Status chips (tone: "ok", "warn", "bad", "neutral") -->
<Chip if={t.done} label="Done" tone="ok"/>

<!-- Native HTML dialog with backdrop and accessibility controls -->
<Dialog id="delete" open="Delete" title="Confirm delete" close="Cancel" look="danger">
  <p>Are you sure you want to delete this note?</p>
  <button class="ui-button pri" onclick={doDelete}>Confirm</button>
</Dialog>
```

`DateField`, `Combobox`, `Menu` and `Chart` use the native elements (`input`, `datalist`,
`dialog`, `popover`, `svg` with a table for assistive technology), so they work without script, and the browser
supplies the keyboard, the language and right-to-left layout. `Combobox` adds the `vok-combobox` element
(`Web.comboboxScript()`, register it with `Server.enhancement`): the arrow keys move, Enter chooses, Escape closes, and an
IME composition is left alone. `Web.uiStyle()` covers dark mode, `prefers-contrast`, `forced-colors`,
`prefers-reduced-motion`, right-to-left and print.

For site navigation and data lists:

- `SiteHeader` uses Priority+ overflow on wide viewports (`fitNavs` moves overflowing tail links into a native `More` popover menu) and collapses links into a full-screen sheet below 900 px.
- `FeedLayout` gives chronological feeds (changelogs, release notes, archives) a sticky grouped index rail (`sections`, optional `toolbar`) that opens as a bottom sheet on narrow screens.
- `Region` accepts optional `frame` (morphs "Show more" batches in place without a full navigation) and `autoload` (`""` for continuous or a cap such as `"2"` to trigger automatically near the viewport).

## Add search to a page

A search box, its results and the marks on them use one engine: the typeahead matcher. On **VokDB** (`@vok/db/app`),
`matches()` runs full BM25F over `@Model.Search` indexes with prefix matching, typos, Hangul initial consonants
(chosung, e.g. `ㅎㅇㄹ` -> `회의록`, `ㅋㅂㄷ` -> `키보드`), and keyboard-layout conversion.

In a `.vok` file, import `* as Search from "@vok/model/search"` to use the same
`string.matches` predicate. A table returns rows in relevance order unless you give
an order. A query can compose the filter with other operations.

```vok sketch
const rows = products.where(p => p.active && (p.name.matches(q) || p.description.matches(q)));
const total = db.from<Product>().filter(p => p.active && (p.name.matches(q) || p.description.matches(q))).count();
```

### Backend support matrix for `matches()`

| Backend | `matches()` implementation | Chosung, typos, BM25F ranking |
| --- | --- | --- |
| **VokDB** (`@vok/db/app`) | Full BM25F over `@Model.Search` indexes | Supported natively |
| **SQLite** (default for `app.ts` / `Sql.open`) | Case-insensitive `LIKE '%word%'` fallback | Not in SQL; use `Search.memory(docs, weights)` from `@vok/model/search` |
| **PostgreSQL** | Emits VokDB `match()`/`score()` dialect | Use VokDB or `Search.memory` |

If your app runs on SQLite and needs Korean chosung or typo-tolerant BM25F ranking, index rows in memory with
`Search.memory` (`@vok/model/search`):

```vok sketch
import * as Search from "@vok/model/search";

const index = Search.memory(items.map(p => [p.name, p.description]), [3.0, 1.0]);
const hits = index.find(query, 20, true); // typeahead: chosung + prefix + typo + BM25F
```

1. Mark the fields to search with `@Model.Search` (Vok) or `search: true` (TypeScript). On VokDB each gets a BM25 index:

   ```ts
   export type Note = { id: string; title: string; body: string };
   export const Note = schema<Note>("notes", { id: key(), title: text({ search: true }), body: text({ search: true }) });
   ```

2. Keep the query in the address and select with `matches` in the page:

   ```html
   <script>
   import {Marked} from "@vok/app";
   const notes = table<Note>("id desc");
   let q = "" @url;
   const sought = q.trim();
   const found = sought === "" ? notes.rows() : notes.where(n => n.title.matches(sought) || n.body.matches(sought));
   </script>

   <input type="search" value={q} aria-label="Search notes" autocomplete="off"/>
   <ul id="notes">
     <li each={n of found} key={n.id} data-filter-item>
       <a href={"/notes/" + n.id}><Marked text={n.title} query={sought}/></a>
       <small if={sought !== ""}><Marked text={n.body} query={sought} most={120}/></small>
     </li>
   </ul>
   <p if={sought !== "" && found.length === 0}>No note holds “{sought}”.</p>
   ```

   - `value={q}` binds the field to the state. Each change asks the server, and the page shows the new rows.
   - `/notes?q=plan` opens with the search done. Typing replaces the history entry, so Back leaves the search.
   - The results are best first, unless the `where` has an `order`. The person sees only rows that the grants allow.
   - `Marked` marks the whole `text`. With `most`, it shows at most that many characters around the first match.
   - Add `data-filter="notes"` to the field so that Enter opens the first result.

3. For a ⌘K search, give `Palette` a binding (`value`, and `name` and `form` when the state is not the page's own). Put
   the results in its children:

   ```html
   <Palette id="cmd" links={commands} value={ask} placeholder="Search or type a command">
     <li each={n of asked} key={n.id} data-filter-item>
       <a role="menuitem" href={"/notes/" + n.id}><Marked text={n.title} query={ask}/><small>Note</small></a>
     </li>
   </Palette>
   ```

   Here `asked` is `notes.where(n => n.title.matches(ask)).slice(0, 6)`. Without a binding, the palette narrows its
   `links` in the browser. With one, the server lists what the search found.

In SQL, `match(column, query, 'typeahead')` runs the same search. Use `highlight` to mark the matches.

## Give an agent the contract

`Web.contractRoute(shell, handlers, routes)` serves `/_contract`: the version, the routes, the actions (the same
list as the agent tools at `/_tools`), the subscription path and the served files. It is made from the declarations,
so it cannot disagree with them.

A site of pages (`@vok/app/pages`) answers `/_contract` from its router: each page and each endpoint with the methods
that the endpoint exports. A page event (`onclick`, a bound field) is not in the contract. It is a form action of a
rendered page and needs that page's revision. Give an agent an endpoint or an action for each operation it must do.

## Multi-table transactions and `422` / `409` form errors

Custom actions registered via `app.actions(() => [...])` automatically run inside a database transaction on both
`POST /_a/{name}` and `<form action={myAction}>`: if any table write rejects with `422` (`Model.invalid`), `403`,
or `409` (`@Model.Version` optimistic concurrency conflict), every write in the action rolls back together.

```vok sketch
function checkoutAction(): Model.Action<Pages.Context, CheckoutIn, CheckoutOut> {
    return Model.action<Pages.Context, CheckoutIn, CheckoutOut>(
        "checkout", "Create an order and decrement inventory atomically",
        (ctx, input): CheckoutOut throws Model.Rejection => {
            const db = ctx.scoped!;
            const product = db.from<Product>().filter(p => p.id === input.productId).first()
                ?? throw Model.missing("Product not found.");
            if (product.stock < input.qty) {
                throw Model.invalid("qty", "Insufficient stock."); // -> HTTP 422
            }
            db.save({ ...product, stock: product.stock - input.qty }); // @Model.Version -> HTTP 409 on race
            const orderId = Data.newKey();
            db.insert<Order>({ id: orderId, productId: product.id, qty: input.qty, status: "pending" });
            return { orderId };
        }
    );
}
```

In a `.vhtml` page, bind `<form action={checkout}>` with `<output if={error !== ""} role="alert">{error}</output>` (or
per-field `<small data-err data-for="qty"></small>` slots) to display `422` validation rejections and `409` conflict
messages inline.
