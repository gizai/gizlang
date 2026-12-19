---
description: "The VHTML markup language: pages, components, state, events, styles and languages in .vhtml files."
---
# VHTML

A `.vhtml` file is one page, one component or one library of functions, written as HTML with plain Vok in braces.
`tools/cli/vhtml.vok` turns it into a Vok module with the same line numbers, so a compile error names the line of the
`.vhtml` file. A program imports a `.vhtml` file as it imports a `.vok` file.

The page says what it shows, what it keeps and what it does. The compiler finds the rest: what is state, what is derived,
what each control changes, and which condition is a database query. There are no `$` functions, no stores and no `bind:`.

## 1. A page

```html
<script>
  import { Todo } from "./model.ts";

  let filter: string = "all";               // let is state
  const todos = table(Todo, "id desc");     // a table of the page: its schema and its order

  function clear(done: boolean) { for (const t of todos.where(t => t.done === done)) { todos.remove(t); } }
</script>

<h1>Todos ({todos.count(t => !t.done)} open)</h1>

<form create={todos}>
  <input name="text" placeholder="What next?"/>
  <button>Add</button>
</form>

<select value={filter}>
  <option value="all">All</option>
  <option value="open">Open</option>
  <option value="done">Done</option>
</select>

<ul>
  <li each={t of todos.where(t => filter === "all" || t.done === (filter === "done"))} key={t.id} class:done={t.done}>
    <input type="checkbox" checked={t.done}/> {t.text}
    <button onclick={todos.remove(t)}>Remove</button>
  </li>
</ul>
<p if={todos.length === 0}>Nothing to do.</p>

<style> .done { text-decoration: line-through; } </style>
```

`create={todos}` adds a row whose fields are the named inputs. `value={filter}` is two-way, and `checked={t.done}` writes the row.
The model is a schema value (examples/apps/todo/model.ts). Its `text({ min: 1, max: 80 })` holds the rules of the
form: a refusal is answered with status 422 and the reason in `<output role="alert">`.

## 2. Three kinds of file

| Kind | Name | Module |
| --- | --- | --- |
| Component | Capital first: `Card.vhtml` | `export type Props` from its `prop` lines, and `export function Card(_p: Props, children: Html = empty()): Html`: `_p` only when it has `prop` lines, `children` only when it has a `<slot/>`; a `Card` without a slot is called `Card({ title: "x" })` |
| Library | Only `<template fn>` at the top level, any name | One function for each template; `export` makes it public |
| Route | Lower case, `[` or `_` first: `index.vhtml`, `[slug].vhtml`, `_layout.vhtml` | `export function page(_p, children): Html` and `export const style`; see §7 |
| Endpoint | A `.vok` file, lower case or `[` first: `api/notes.vok`, `api/[id].vok` | `export function handle(props: Pages.Props): Http.Response`: every method of its address; a write is one transaction |

A file has at most one `<script>`, before the markup. Its statements are:

| Statement | Meaning |
| --- | --- |
| `import …`, `type …`, `export type …` | Module code. |
| `prop name: Type;` | A prop of a component. `prop size: string = "m";` has a default (a literal or an expression of the file) that a caller may leave out, in any package: the prop is an optional field of `Props`, and the component fills the default. |
| `let name = value;` | State: a string, `i64`, `f64` or `bool`, or with its type written (`let files: Vec<Pages.File> = [];`, a record, an `Option`) any type JSON carries. Route files only. `@url` after the value keeps it in the address (`?name=value`), `@local` in the browser, `@cookie` in a cookie; see §4. |
| `const t = table<T>("order");` | A table of the page: `T` is a `@Model.Table` type, the string is its `ORDER BY`. Route files only. In TypeScript files, `table(Todo, "order")` uses the schema value. In standalone `.vok` files (such as API endpoints), `table` is not a keyword; import `* as Table from "@vok/app/table"` and call `Table.table<T>(props.context, "order")`. |
| `const d = expr;` | Derived when `expr` uses a name of the page (it is computed again in each render), else a module constant. |
| `function f(…) { … }` | A function. One that assigns state or writes a table is an *action*: see §4. |

Any other statement is an error that says it belongs in a function. A component keeps no state, table or event: the page keeps
them and passes props. A layout keeps its own, beside its page's in the one form `#_g` (an app shell: a conversation beside every
page). Its state names differ from its pages' names. Its events run after the page has rendered, so a part of the page that
reads a table the event wrote shows the change with the live update.

The compiler provides ambient variables in route files and action functions:
- `me`: The authenticated identity (`Option<Security.Identity>`), or `"public"` when unauthenticated.
- `params`: Dynamic route parameters (`Http.Params`), with `get(name)` and `integer(name)`.
- `request`: The incoming HTTP request (`Http.Request`).
- `locale`: The negotiated language of the request (`Locale`), from `vok/locale`.
- `languages`: The supported languages of the site (`Vec<Locale>`).
- `routed`: Whether the site has a page at a path (`(path: string) => bool`), so a shell that another site mounts links
  only to what that site serves.
- `mount`: The address of the layout that renders, its names filled in (`/{org}` is `/acme`; "" at the root and for a page).
- `error`: The validation rejection message or action failure reason (`string`), displayed in `<output role="alert">{error}</output>`.

## 3. Markup

- `{expr}` is escaped text; `html={expr}` on `<template>` is raw `Html`. A quoted attribute value is fixed text, as in
  TSX: a value with holes is ``title={`Item ${label}`}``.
- Directives are attributes, in `.vok` markup too ([LANGUAGE](language.md#directives)): `if={c}`, `else-if={c}`, `else`,
  `each={x of xs}` or `each={x, i of xs}` with `key={k}` (not written),
  `class:name={c}`. On one element `each` runs first and `if` runs for each item. An element is one branch: `if`,
  `else-if`, `else` and `case` do not combine on it, and `each` takes no `else`.
  A keyed iteration whose body is one element gives that element its DOM identity during live updates, including
  iterations over computed arrays. Changing the key replaces the element and its local input state.
- `<template>` groups without an element: `<template if={c}>`, `<template match={v}><template case={Pattern(x)}>…`,
  `<template const={x = expr}/>`, `<template html={expr}/>`, and `<template fn="name(a: T)" export>…</template>` (a function of the file).
- A capital name is a component: `<Card title="x">…</Card>`. `<slot/>` is the children. A child with `slot="title"` (`<h2 slot="title">…</h2>`) is the content of `<slot name="title"/>` in the component, and `<slot/>` then holds the rest. A component needs no `import`: `Card.vhtml` is found in the folder
  of the file or its `components/` folder, then in each folder above, up to the root of the package. An `import` in the script wins.
- `<meta>` and `<link>` tags in a page or a layout go to the head of the document, once each (`name`, `property` or `http-equiv` is the key; the innermost page wins), and the kernel swaps them when it opens another page.
- `<title>` in a page is the title of the document, once, with the page's values (`<title>Todos ({n} open)</title>`); without it the first `<h1>` is the title.
- Not vhtml, each with a message that names the line: `{#if}` blocks, `bind:`, `use:`, `$props()`, `$state()`, `$effect`.
- A screen reader must find a name for each element a person uses. It is an error, with the line, when an `<img>` has no `alt`
  (`alt=""` for an image that only decorates), when a `<button>` has no text or `aria-label`, or when an `<input>`, `<select>`
  or `<textarea>` is not in a `<label>`, has no `<label for>` and no `aria-label`. A hidden element, a hidden input, a
  submit button and a control inside a component (which may draw its label) need none.
- A color, radius or shadow in a `<style>` is a theme token. A rule that writes a color itself (`#ccc`, `rgb(...)`, `red`, in a
  custom property too), or a radius or shadow of its own lengths (`border-radius: 14px`), is an error with its line. A
  `color-mix()` of tokens is a tint, not a new color; `0` and a `50%` circle are not sizes.
- A nested rule (CSS nesting, `.row { .x { } }`) is scoped as an outer one is.
- A `style` attribute only passes values to the `<style>`, as custom properties: ``style={`--fill: ${n}%`}`` for
  `width: var(--fill)`. A declaration that is not `--name` is an error with its line.

## 4. Events, state and binding

A page is a function of its state. An event is a button of a form that carries the state; the server runs it and answers the
new page, and the kernel morphs it in. Without JavaScript the same page is a plain form post.

The generated page and its layouts declare one revision in the form. A mutation from an older revision is refused
with 409 before its event or bound field writes run. Scripted clients must send the revision from the served form.
The kernel takes the current page in place for that 409 (it carries `x-giz-stale`), keeping what the person typed,
and does not send the write again; a form without the kernel goes back to the page.
Route guards run for both ordinary and live rendering. The initial HTML opens no watch; the kernel requests its
live snapshot explicitly, so a browser with scripts disabled holds no watch lease.

- `<form action={a}>` (a form with no `method`) calls the app's own Action `a` (`Model.action`, listed by `.actions`) with
  the form's named controls as its input. The compiler checks each control's name and kind against the input record. The
  Action runs as the person of the page through the same handler as its tool, in the event's transaction.
- `removeWhere` and the other writes by a condition are calls of server code (an event or an Action's body), never a tool:
  a condition does not cross the wire. An app that wants one reachable by tools writes a named Action that calls it.
- `onclick` goes on a `<button>`; `onsubmit` and `create={table}` go on a `<form>`. The value is a call (`todos.remove(t)`), a
  function name or statements separated by `;`. A button inside an `each` knows its row.
- A function of the script that changes the page (a state, a table) gets the page values it uses as hidden arguments.
  A function that changes nothing reads no page value: pass what it needs as an argument, or the compiler names it.
  A write to a table inside a statement of an event (`if (c) todos.add(x)`) belongs in such a function.
- A function that assigns state or writes a table (or calls one) gets the names it uses as extra parameters and returns nothing.
  A table write returns a reason when the Gate or the model refuses; the function stops there and the page answers 422.
  The writes of one action are one transaction: a refused write undoes the writes before it too. A request that only sends
  state (no action, no field of a row) only reads, outside a transaction.
- `value` or `checked` on an `input`, `select` or `textarea` is two-way when it is a state name (`value={filter}`) or a field of
  the row of an `each` over a table, or over a constant of the page that reads one table (`checked={t.done}`, needs `key`). Such a control is named by the page; it has no `name`.
  A state is sent on change; a field is written to its row on change, through the same Gate as an action. A text area
  bound to a field also writes after a pause in typing and when the page is hidden; it carries `data-unsaved` until an
  answer confirms the text it sent, and the page asks before it is left while one does or a write is in flight.
- A component that renders a control takes the binding as props: `<ModelPicker value={model}/>` or `value={a.model}`
  passes `form`, `name` and `value`, and the component puts `data-b` on its control when `form` is set. `onclick` on a
  component (`ChatStop`) passes the `form`, `name` and `value` of its button the same way.
- State travels in the hidden form `#_g` (`_s.name`), so a server keeps no session.
- A state of another type than a string, a number or a flag travels as its JSON: `let compare: Pair = { a: "", b: "" };`.
  A control binds only a state of text, a number or a flag; a file input binds a list of files.
- `<input type="file" value={files} multiple>` over a state `let files: Vec<Pages.File> = [];` sends the chosen files at
  once; files dropped on its form (or on an element with `data-drop="_g"`) or pasted into it go there too. The app keeps
  each file in its folder (`/files/…`) and adds it to the list (name, type, size, url). Set the state to `[]` to clear it.
- A link is written from a typed record: `href={Pages.href("/", { chat: c.id })}` (a field that is none is left out), and
  a page or a view reads a record from its address with `Pages.queried<T>(query, initial)`.
- A component keeps no state or event; it calls the app's actions with `<Act action={…}>` forms (a row's rename, move
  or delete in a popover).
- `let q = "" @url;` is state that the address holds: `/?q=x` shows the page with `q` set, and a change of `q` is a step of the browser history.
  Typing into a search or text field of such a state replaces the current entry instead: Back leaves the search, not each letter.
  A state at its initial value is not in the address. `let tab = "a" @local;` is state the browser keeps for the next visit (`localStorage`, by
  address): the first render has the initial value, then the kernel restores the stored one. `let theme = "light" @cookie;` is state in the cookie `g.theme`
  (one year, `Path=/`, for every page that names it): the server reads it on a visit that the address does not set, so the first render already shows the person's choice.
  Without JavaScript none of the three is kept.
- A bound control of a row sends what it showed (`_o.…`) with its new value. The change is one `UPDATE` of that field; if another person changed the
  field meanwhile the change is refused (a 409 conflict): the page says "That Todo changed meanwhile. Read it again." and shows the new value. A control that shows what it
  posts did not change and is not written.

### The client section

`<script client>` is a second script of a file, which runs in the browser and keeps no server state. Its statements are imports,
types, `let` state (a string, `i64`, `f64` or `bool`), constants and functions. A prop, a table, or a state kept with `@url`,
`@local` or `@cookie` is an error: the server keeps those. A constant may not read the state; write a function for it.

Markup that reads the state is bound, and the server renders the same value first:

- `{expr}` in an element whose content is text and values only: the element's text is one binding.
- `name={expr}` on an element: a boolean attribute of a fixed list (`hidden`, `disabled`, `checked`, `readonly`, `required`,
  `selected`, `open`, `multiple`, `autofocus`, `inert`) is present when true; any other attribute takes the text of the value.
- `class:name={expr}`: the class is on when true.
- `ref={name}` on an element: `name` is that element of the section (`Element`, `@vok/app/section`). A component cannot take a ref.

An event names a function of the section: `onclick={save}` or `onclick={save()}`. `on:surface-error={failed}` names an event
of a custom element. The compiler writes `data-on="click:save"` on the element, and kernel/elements.js sends the action to the
kernel, which asks the host's `act`: the page's section answers it through its dispatcher (`register`, app/sys/client.vok)
and the answer is empty patches, so no request goes to the server. The function gets the event's detail as its body, the
form of its scalar fields (`message=...`). After each such turn the browser renders every binding again. A server `onclick` is
still a server action: an event whose name is not a function of the section is one.

The section's `start` is its entry: it binds the markup and renders it. The app imports the section as one script for a
browser, `import {text} from "./Page.vhtml.script";`, which runs `start` (tools/cli/browserscript.vok). The script links
the section alone (its imports, state, functions and `start`) and what it imports: the page's server markup and its
components stay on the server. A section imports browser modules only:
`@vok/app/section` (its runtime, and `surfaceIn` for a `Surface`: `save`, `load`, `call`, `render`, `fullscreen`, `mute`) and the SDK's
modules a browser runs. A server module (`@vok/app/surface`, `@vok/app/assets`) in a client script is an error of the link.

### Rich-client islands and local state

When part of a page needs rich local interaction (drag-and-drop, optimistic reordering, canvas or editor widgets, instant
client-side filtering), mount a Web Component island or a client-owned subtree inside the server-rendered document rather
than replacing the page with a client SPA:

- **Lazy Web Component islands (`Server.enhancement`)**: register a custom element tag, ES module, and optional stylesheet
  on the shell (`Server.enhancement(shell, "task-board", script, style)`). VokApp hashes both assets, serves them from
  `Server.served`, and loads them lazily only when `<task-board>` appears in the document or an incoming patch.
- **Server-to-island props (`data-props`)**: encode typed server state as JSON in `data-props` (for example
  `Json.encode(state)`). The kernel assigns every JSON property onto the element once it is defined and again whenever a
  patch or morph updates `data-props`.
- **Optimistic island actions with automatic rollback (`data-on`)**: `data-on="move:move"` listens for the element's
  `move` `CustomEvent`, encodes its scalar `detail` fields as form parameters, and posts them to `/_a/move`. On success,
  the server answers with `Forms.patch()` (`patch.answer()`) to update `data-props` and any server-rendered elements on
  the page. If the action fails or the server refuses it (for example a 422 validation error or 409 conflict), the kernel
  automatically re-applies the last authoritative `data-props` onto the element to roll back the optimistic client change.
- **Client-owned subtrees (`data-own`)**: put `data-own=""` on any element whose DOM belongs exclusively to the browser
  (a scratchpad, rich text editor, or canvas mount). Server morphs and patches skip the entire subtree so local state,
  focus, and unsaved input stay intact across updates.
- **Local Wasm client modules (`data-wasm`)**: pages that run a compiled Vok client module in the browser load it
  through `Server.client` (`data-wasm`), which intercepts local actions before they reach the server.

```html
<task-board data-k="board" data-props='{"version":1,"cards":[]}' data-on="move:move"></task-board>
<section data-own=""><textarea placeholder="Preserved across server morphs"></textarea></section>
```

See the runnable drag-and-drop Kanban island example in
[examples/apps/islands](https://github.com/vok-sh/vok/tree/main/examples/apps/islands/) (`vok examples/apps/islands/main.vok`).

## 5. Tables and queries

To compute a total for each render, declare a local accumulator immediately before a `for` loop.
The result is derived from the rows and stays out of the submitted form state.

```html
<script>
  import {Order} from "../model.vok";
  const orders = table<Order>();
  let total = 0;
  for (const order of orders.rows()) { total += order.cents; }
</script>
<p>{total} cents on this page</p>
```

Use a named hidden input such as `<input type="hidden" name="id" value={order.id}/>` to submit
a field without binding it for editing. Keep writes in events. Both inline conditions and page
functions stop on the first refused write.

`table<T>(order)` reads a `@Model.Table` type through the actor of the request (the Gate): the person sees and writes only what
the grants allow. With a named import from a `.ts` or `.vok` model, both `table(Todo, "id desc")`
and `table<Todo>("id desc")` use the imported model. A TypeScript model exports its schema value
under the same name as its type. `tbl.rows()` reads the page of rows (`each={t of todos}`),
`tbl.first(n)` the first N rows and `tbl.length`/`tbl.total()` the total.

`tbl.where(row => cond)` and `tbl.count(row => cond)` are queries. The condition is read at build time into the model's typed
query tree (vok/expr); each page value is a slot of its field's type, never SQL text. A condition has `row.field` compared with a value of the page
(`===`, `!==`, `<`, `<=`, `>`, `>=`), `&&`, `||`, `!`, a boolean field, and `row.field.includes(v)`, `.startsWith(v)`, `.endsWith(v)`, and `row.field.matches(v)` for a `@Model.Search` field: a
typeahead `match` (every word, prefixes, typos, Hangul initials, the other keyboard layout), best first unless the `where` has an `order`.
`a.matches(v) || b.matches(v)` with one value searches both fields as one (BM25F: each index's weight times its score).
Anything else is a build error that names the line; a silent scan of rows in memory is a slow path nobody sees.

**Single-pass render memoization.** When a page references identical count expressions multiple times during one render pass (such as in the `<title>`, header, and status chip), `Table.count` memoizes the result by its query key (`context.meter.counted`). The SQL query executes only once; subsequent evaluations return immediately from in-memory cache with zero query overhead.

**Query execution.** SQLite and PostgreSQL evaluate the filters and counts. Check the query plan to see which indexes the database uses.

**Database-to-server notification protocol.** The database notifies the application of committed mutations without external message brokers:
- **External stores (SQLite, PostgreSQL)**: Writes append change notices (`topic`, `key`, `gone`) to the durable `@Model.Table("feed")` table within the same transaction (`Relay.publish`). In-process subscribers wake immediately via `_pulse`. Multi-worker processes poll the lightweight log boundaries (`SELECT min(position), max(position) FROM feed`) every 25 ms (`POLL_MS`) without full table scans.

A table is live: the page carries `data-sub`, the page's live channel (one WebSocket at `/_s`) follows the table, and a change by anyone reaches
the page as the least that changed. The build puts a range (`<!--g:ID-->…<!--/g:ID-->`) around each part whose own code reads a table: a hole, an element with a reading
attribute, an `if`, a `match`, an `each`. Each poll of the channel (with the `_s.*` state of the page and its address) runs the page again for the
changed table and renders nothing but those ranges, so a count, a title and an empty note change with the row and nothing else is rendered or sent. An
`each` over a table whose body is one element that reads no other table is a list: only the rows of the changed keys are read (under the Gate, the
condition of the list and the state of the page), and the answer is those rows with their place and the keys that left. A list with a `limit`, or
whose rows read another table, is one range. The browser keeps the nodes that match (focus, selection, scroll) and changes the rest. A page that
cannot be told (the notice was lost, or a read failed) is fetched again.
`Pages.hosted(db, space, shapes, actor)` takes any `Data` database. Without one (`Pages.standalone`) a
table is empty and a write is refused.

`Local.app(site, shapes)` is one person's app: every page asks as its owner. `app.signIn(Pages.People(title, origin, password,
secret, owner, mail))` gives it many people: vokapp Auth signs them in at `/auth/sign-in` (its tables in schema `auth`), each page then
asks as the person of the session and the Gate judges each read and write, and a visitor who is not signed in is the public.
`mail(served)` makes, on each serving thread, the `Pages.Mailing` whose `send(to, link)` mails a sign-in link (with
`vok/mail`, for example).

`app.mount(m)` answers beside the pages: `m(own, context)` makes a serving thread's `Pages.Mount`, whose `answer(request, owner)`
gives a reply plan for a request it takes (none: the pages answer it) and whose `upload(request)` takes, from its head alone, a
request whose body it reads as it comes (`Pages.Upload` on the exchange). `owner` is true without sign-in, else for the owner's
session. A mount streams both ways, so its bytes have no size limit and are never held whole: VokCloud serves its Drive, its S3
gateway and its office engine's WOPI calls this way (`desk/drive.vok`).

`tbl.grid()` is the table as HTML: a `<vok-grid>` around a `<table>` with a head row of the field labels (`data-field` the name)
and a row for each of the first rows the person may read (`data-k` its key; `data-total` counts them all), with the text of
each cell escaped; the `vok-grid` element reads the rest from `data-src` as the person scrolls. `tbl.editableGrid()` is the same
table whose cells of the fields that are not the key are bound controls, as `value={t.field}` in an `each`: a change updates that
field through the Gate, and a field that another person changed meanwhile is a conflict. Without script the editable grid is a form;
with the `vok-grid` element, which every Pages app serves ([components](https://github.com/vok-sh/vok/blob/main/app/components/README.md#library-elements)),
the table is a view (`/_view/NAME`, app/view.vok): the database sorts, filters, groups, pivots and charts every row, and an edit, a
paste or a fill is one transaction of the view (the Atlas reference app `examples/apps/atlas` provides a full runnable showcase). A page with a design writes its own markup.

A page follows its tables only for a client that runs the kernel (a browser: `Sec-Fetch-Mode` or `x-giz` on the request). A crawler, a
`curl` or a link preview gets the page without a watch, so it holds nothing in the database. An engine watch is a cursor of one reader.
An engine holds 128 cursors (reads and watches). A page whose socket closes ends its watches at once (`db.unfollow`). A watch that is not
polled keeps its place for the 60 s lease, until a new cursor needs it: then the watch read longest ago goes, and a page still on it loads
again. A watch shared by pages with one query needs a feed in Data and is not built.

`tbl.where(row => cond, { order: "text desc", limit: 5 })` reads the first rows of that order (`order` is a literal of field names, `limit` a
value of the page). `tbl.removeWhere(row => cond)` deletes every row that the condition selects, as the person may, and stops at the first refusal.

`<form create={tbl}>` posts the fields named by its inputs (`name="text"` is the field `text` of `T`) to the table's add tool
`add_T`, as `<form action>` posts to its Action; the compiler checks each name against `T`. The key is made and sorts by
time. `add`, `set`, `remove`, the form and the tools `add_T`, `update_T` and `remove_T` take one write path.

A refused write keeps its own status: 422 for what the model refuses, 409 for a change that lost to another, 403 and 404 for the Gate. A read
that the database failed is not an empty list: the request answers 500 with the table and the reason. `server-timing` on each page answer
gives the time to render and the reads and writes it made, for the network panel of the browser. The live channel of a page tells a person of the
changes of rows that the person may read and of the removal of rows, and of nothing else (a row that the person may not read is never sent); it needs the tables of the host
(the `shapes` of `Local.app` or `Pages.hosted`).

**Tools for an agent.** The tables of the host are also actions: `GET /_tools` lists `list_T`, `get_T`, `add_T`, `update_T` and `remove_T` for each
table `T`, each with a JSON Schema of its input from the same Shape (so a limit of a field is the same limit), and `POST /_a/NAME` with a JSON
body runs one. A tool runs as the person of the request through the Gate, reads at most the rows a page reads, and refuses with the same
statuses and a JSON reason. A call must be `application/json`, so a form on another site cannot make it.

`T` is the stored table name in both languages. A record named `Todo` stored in `todos` uses `add_todos`.
Clients of older type-based routes should read the new name from `/_tools`. The same entries appear in
`/_contract` under `actions`. Each entry gives the HTTP method, path and access rules in `request`.
`output_schema` describes the value. `response_schema` covers success, redirection and rejection.

**An action by its contract.** A page's function calls an action of the app that hosts it by its name, input and answer types:
`Pages.call<I, O>(context, "listComputers", input)` (the context of any table of the page). It runs as the person of the request,
and a refusal is thrown as the action said it. So a page needs only the contract, and each app that hosts it provides the action:
as its own, or as `Pages.remote<I, O>(name, doc, at)`, which forwards each call to `POST BASE/_a/NAME` of another app with the
headers `at()` gives (its bearer). Each `.actions` and `.actionsIn` adds to the app's actions.

## 6. Style

`<style>` is scoped: the elements of the file get a class `g-HASH`, and the module exports the scoped CSS as `style`. An element
that a component writes does not get the class, so a rule reaches it with `:global(SELECTOR)`: `.bar > :global(.ui-menu)`,
`.bar > :global(.ui-menu):hover`.
A scoped rule whose tag, class or id no word of the file names reaches no element. It is an error, so `vok check` shows a
renamed class, or an element of a child written without `:global`.

**Tailwind v4.** `app/tailwind.vok` runs the official standalone compiler (no Node) over the files of the site and writes the style sheet of only the
classes they use. The version is pinned in the module with the SHA-256 of each platform's executable: it is fetched once into
`$VOK_CACHE/tools/tailwind-v4.3.3/`, checked, and run from there (`VOK_TAILWIND` names an executable of your own). The sheet is kept
(vok/kept) by the content of the files, the tokens and the version, so an unchanged site never starts the compiler.

```typescript vok
import * as Web from "@vok/app";
import * as Pages from "@vok/app/pages";
import * as Sql from "vok/sql";
import * as Tailwind from "@vok/app/tailwind";
import * as Tokens from "@vok/app/tokens";

/** The pages of the site. Each server thread makes its own. */
function site(): Pages.Site { return Pages.site([Pages.markdown("/", "# Home")], [], []); }

/** Serves the site on port 8080, with the style sheet of the Tailwind classes that its files use. */
export function serve(brand: string): i64 {
    const tokens = Tokens.css(Web.uiTheme().concat([{ name: "", json: brand }]), true)!;   // the default theme and the brand: @theme
    const css = Tailwind.stylesheet(["pages"], tokens, "")!;
    return Pages.appOn(site, [], "data", Sql.open("sqlite:app.db")!, undefined).theme(css).listen(8080);
}
```

- `class="p-4 text-brand-500"` and `class:font-bold={bold}` both work: the compiler cannot see a `class:` directive, so the module lists the names after
  `class:` in the `.vhtml` files as `@source inline(…)`.
- `app.theme(css)` puts the built-in design system in the `components` layer, so a utility on an element beats a component's default, and the scoped
  `<style>` of a component beats a utility. Without `.theme`, an app has the design system alone.
- `dark:` follows the colour scheme of the browser, and `data-theme="dark"` or `"light"` on the root forces it.

**On a terminal.** The same pages run on a terminal (`@vok/app/tui`, a front end of `@vok/app/host` `run`): the engine lays them out on a grid
of cells of 8 x 16 CSS pixels, where every text is one cell high and a border one cell thick, and `@media (grid)` holds, so a
page gives its terminal layout there (`1ch`, `1lh`). A box with a border is a frame of box-drawing characters, a picture is
drawn as the terminal can. A program picks its front end, not its pages: `vok desk --terminal` is the Vok workspace on a terminal.

**Design tokens and themes.** The parts, the tokens (`app/theme/`), brand and tenant themes, and the cascade layers are in
[Design screens with VokApp](../guides/design.md).

## 7. Pages: a folder of files is a site

A program imports `site` from the module `.routes` of a folder; the CLI writes that module from the files below the folder:

```
pages/
  _layout.vhtml        wraps every page below it
  index.vhtml          /
  about.md             /about        (Markdown, in the layout)
  raw.html             /raw          (sent as it is)
  404.vhtml            the page of an unknown address, status 404
  blog/
    _layout.vhtml      wraps the pages of /blog, inside the root layout
    index.vhtml        /blog
    [slug].vhtml       /blog/{slug}  (params.get("slug"))
  Card.vhtml           a component: no page
  api/
    [id].vok           /api/{id}, every method (an endpoint: `export function handle(props)`)
    Shared.vok         a module the endpoints import: no route
```

The module `.tables` of a folder is written the same way: `tables()` is the Shape of each exported `@Model.Table` type of the
`.vok` files below the folder (not a test, and not in `data/`, `node_modules/` or a folder whose name starts with `.`). An app
names no page and no table by hand:

```
import * as Pages from "@vok/app/pages";
import * as Sql from "vok/sql";
import {site} from "./pages/.routes";
import {tables} from "./.tables";

function main(): i64 {
    return Pages.appOn(site, tables(), "data", Sql.open("sqlite:app.db")!, undefined).listen(8080);
}
```

The module `.script` of a folder is its `main.vok` as one browser script: `export const text: string`, which runs that
module's `start()`. The CLI compiles the modules it reaches to JavaScript, its sys modules as their leaves
(`node/sys/AREA.js` beside each `sys/` folder), and links the declarations that `start` needs into one function, with
no import and no Node module (`tools/cli/browserscript.vok`). VokApp's page client is the `.script` of `app/client`.

`Pages.appOn` accepts an open SQL database. The folder holds application files. Apply these steps before `listen`.

| Step | What it adds |
| --- | --- |
| `.theme(css)` | A sheet of tokens over the default theme (§6, [Design screens](../guides/design.md)) |
| `.admin("/admin")` | The list, detail and create screens of each table, for the owner (`@vok/app/admin`); use `.adminWith(prefix, customize, allowNonOwner)` for widgets, detail slots, overrides, and delegated admins |
| `.signIn(Pages.People(…))` | Many people, signed in by vokapp Auth (§5); `app.account(email, name, password)` makes the owner's account |
| `.owned(owner)` | One owner who signs in with a password (`Pages.Owner`: address, name, password, secret); no link is mailed |
| `.actions(made)` | The app's own actions (`Model.action`, `Pages.remote`), beside the five tools of each table and the ones added before; `made` makes them on each thread |
| `.mount(m)` | Answers that stream beside the pages (§5) |
| `.view(name, views)`, `.built(dist, names)`, `.components(names)`, `.protectFiles()` | Data views, built Web Components (`components` finds app/components' build), owner-only files |
| `.listening(run)` | `run` once the port listens, before the first request: a program that opens a window on its own server |
| `.at(path)` | Serves on the Unix socket PATH instead of a port: a program's own front end reaches it there and no other program sees a port (`@vok/app/host`) |

`Http.whole(app.hosted().answer)` answers a request as `listen` serves it, for a test, with no server.

`listen` calls the rows of `.mount`, `.person` and `.actions` on each of its threads, so they hold no state of the
caller's thread. A server that hosts the app in its own one thread uses `app.hosting()`: its `.mount`, `.person` and `.actionsIn` may
hold that thread's state (a Ref, the server's records), and `.hosted()` gives the `answer`, `uploads` and `shell` to
serve.

A route folder establishes file-system routing:

| Pattern | Route address | Description |
| --- | --- | --- |
| `index.vhtml` | `/` | The root page of the directory |
| `[slug].vhtml` | `/{slug}` | Dynamic route parameter; read via `params.get("slug")` |
| `[...path].vhtml` | `/{path...}` | Catch-all route; `docs/[...path].vhtml` matches `/docs/a/b/c` |
| `(group)/` | (none) | Route group; scopes `_layout.vhtml` without affecting URL path |
| `_layout.vhtml` | (none) | Layout wrapping child pages; child renders at `<slot/>` |
| `_middleware.vok` | (none) | Route middleware; exports `before(props): Option<Http.Response>` |
| `api/[id].vok` | `/api/{id}` | Endpoint handling any method: `export function handle(props)` |
| `404.vhtml` | (none) | Custom not-found error page (status 404) |
| `about.md` | `/about` | Markdown document rendered within layouts |
| `raw.html` | `/raw` | Static HTML served as written |
| `Card.vhtml` | (none) | Component; imported automatically by capitalized name |

A folder's `_middleware.vok` exports `before(props): Option<Http.Response>`, which runs before each route below the folder (outer folders first) and answers in its place when it gives a response (a redirect or 403 status). A page is the body of the page shell (`listen` gives the design tokens, the kernel, ETags and HTTPS); the title is its first `<h1>`, and the scoped styles of the page and its layouts come first. A page that starts with `<!doctype` is sent as it is. Two files with one address, or a folder without a page, stop the build with a message that names the files. A name that starts with `.` or `_` (except `_layout.vhtml`), a capital letter first, and other file types are not pages.

## 8. Compiled by the CLI

Every command that builds a program (`run`, `live`, `check`, `build`, `test`) reads `.vhtml` imports. A library (`app/`) may
hold `.vhtml` files and import them from each other.

## 9. Languages

A site in several languages is written in English, with a catalog `locales/TAG.json` beside its pages for each other language
([localization](../internals/localization.md)). The text a person reads (a run of text, holes and inline elements, and
attributes such as `title`, `alt`, `placeholder` and `aria-label`) is a message keyed by itself in MessageFormat 2:

```
<p>Read the <a href="/terms">terms</a>, {user.name}.</p>   →   "Read the {#a}terms{/a}, {$name}."
```

- A page has the ambient `locale` (the request's language, a `Locale` of `vok/locale`) and `languages` (the site's). A component
  translates its text when it declares `prop locale: Locale;` (the shared components of `vokapp` default it to English), and a
  caller passes it: `<Card {locale}/>`.
- A string that a hole or a read attribute gives as its value is a message too: the whole expression, a branch of `?:`, or what
  parentheses hold (`{pinned ? "Unpin" : "Pin"}`). A string it only compares or passes on (`kind === "Drive"`, `f("x")`) is code.
  Text that is data (built in a `.vok` file) is not translated: say it in the markup.
- `<template plural={n}>` with `<template case="one">`, `case="other"` and exact counts (`case="=0"`) is one message whose translation
  names the plural categories of its own language.
- `translate="no"` and `pre`, `code`, `kbd`, `samp`, `var` and `textarea` keep their text.
- `vok i18n pages --add ko` starts a catalog, `vok i18n pages` adds the new messages to each catalog, and `--check` fails CI on
  a catalog that is behind. A translation that drops an element or names a missing placeholder stops the build at its line.
- `/ko/…` is the Korean address of a page, `?hl=ko` the person's choice, and a browser opens its own language;
  `<LanguagePicker {locale} {languages} path={request.path}/>` links the languages. A file with no catalog compiles as it did.

## 10. On Node, Bun, Deno and vok

An app in TypeScript runs from its sources on a JavaScript runtime, with no build: `node app.ts` (Node 24 or later),
`bun app.ts`, `deno run -A app.ts`, or `vok run --on node app.ts`. One source of VokApp serves it on each of them:
the `.vok` framework, which `vok publish --npm` generates as ES modules. `vok app.ts` runs the same files as native code
(below). [examples/apps/todo](https://github.com/vok-sh/vok/tree/main/examples/apps/todo/) is such an app:

```
app.ts          import { app } from "@vok/app"; import { Todo } from "./model.ts"; app({ tables: [Todo] }).listen(8080);
model.ts        export const Todo = schema<Todo>("todos", { id: key(), text: text({ min: 1, max: 80 }), done: flag() });
package.json    { "type": "module", "dependencies": { "vokapp": "*" } }
pages/          the site of §7: _layout.vhtml, index.vhtml, [slug].vhtml, about.md, 404.vhtml, api/[id].ts, …
components/     Card.vhtml and the other components of the app
```

The markup, the directives, events, binding, slots, scoped style and the folder of pages are those of §3 to §7. The
script is TypeScript, and these forms differ from Vok's:

| Vok | TypeScript |
| --- | --- |
| `let q = "" @url;`, `@local`, `@cookie` | `let q: string = url("");`, `local("")`, `cookie("")` |
| `let n = 0;` | `let n: number = 0;` (the type of a state is that of its value) |
| `const todos = table<Todo>("id desc");` | `const todos = table(Todo, "id desc");`: `Todo` is the schema value of `model.ts` |
| a `@Model.Table` type | `schema<T>(name, fields)` of `key()`, `text({ min, max, label, trim, search, multiline })`, `flag(label)`, `number({ min, max })` |
| `api/[id].vok`, `export function handle(props)` | `api/[id].ts`, `export async function GET(props)` (or `POST`, …, or `handle`): a `Promise<Response>` |
| `_middleware.vok`, `before(props): Option<Http.Response>` | `_middleware.ts`, `async before(props): Promise<Response \| undefined>` |
| `prop size: string = "m";` | the same; a prop needs a type or a literal default (`prop size = "m";`), and the file exports the props as `$Props` |

- The database is `DATABASE_URL`, else `data/app.db` beside the app: a SQLite file, `:memory:`, or
  `postgres://USER:PASSWORD@HOST:PORT/NAME` for PostgreSQL (`vok/sql`). A page makes the
  tables it shows when they are missing.
- `tbl.where(row => cond, { order, limit })`, `tbl.count(row => cond)` and `tbl.removeWhere(row => cond)` are queries,
  as on vok: the compiler makes the condition a typed tree, and the database filters, orders and limits, so a page reads only
  the rows it shows. The order may be any text of the page; `row.field.matches(value)` is `includes`.
- A rule of a field refuses a form with status 422 and the reason in the field's slot; a bound field that another tab
  changed meanwhile is a 409 conflict. A handler refuses the same way with `throw rejected(new Map([["text", "Too
  long."]]))` or `throw conflict("todos")`: an `Error` named `Rejected` or `Conflict` (`problems(error)` gives the
  fields back). A change of a table renders the page again in every tab that shows it.
- `<template match>` takes a Vok pattern (`Option.some(x)`, a variant): a TypeScript page chooses with `if` and
  `else-if`. A markup error names its line.
- `<title>`, `<meta>` and `<link>` go to the head from any file; the innermost file's win. A scoped `<style>` puts its
  class only on the elements a rule of the file can match; a component's style comes with the first use of it.
- A file of the app (`pages/`, `public/`, `data/`) is read through a granted directory: a `..`, an absolute path or a symlink on the way is refused (ELOOP, FS_PATH). Limit: unlike openat2 RESOLVE_BENEATH, a local writer can race a rename between this walk and the open; vok stays the confined host.
- `PORT` and `HOST` choose the address (8080 on 127.0.0.1). A page answers with `server-timing` (the render time, the
  reads, the rows read and the writes).
- With `NODE_ENV` other than `production`, a saved `.vhtml`, `.md` or `.html` file serves at once and the open tabs
  render again in place, keeping their input, focus and scroll. A page that fails shows its error over every open tab,
  at the line of its `.vhtml` file, until a save fixes it. A saved `.ts` file needs a new process
  (`node --watch app.ts`). In production a page goes out compressed (brotli or gzip), and the kernel and the style
  sheet at an address of their content, kept for a year.
- `listen` first compiles the `.vhtml` files and the routes of `pages/` with the VHTML compiler, which the `vokapp`
  package carries as JavaScript, to modules in `.vokapp/` beside the app; an app's `.gitignore` holds `.vokapp/`.
- `app({ tables, admin, owner })` takes the tables, the address of the admin screens and the owner who signs in with a
  password (`examples/apps/atlas`). The Gate, the agent tools and the catalogs are the same on every runtime: the
  framework is one source.

On vok, `vok app.ts` compiles the same files to native code (`vok build --release app.ts` for a binary). VokApp is
one source on every host: the `.vok` framework is native code on vok and generated JavaScript on the other runtimes.
The VHTML compiler (`tools/cli/vhtml.vok`) compiles each `.vhtml` file to its module, and the build gives `app` the
modules of the `pages/` folder beside it, so a saved page serves after the next build. The database is the same as on
the JavaScript runtimes: `DATABASE_URL`, else the SQLite file `data/app.db`,
so the app keeps its rows when it moves between runtimes.
