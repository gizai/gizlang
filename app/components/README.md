# Components

This document owns the component APIs and examples. It does not define another framework architecture.

| Topic | Owner |
| --- | --- |
| The complete web design and ownership contract | [the web internals](../../docs/internals/app.md) |
| How to design a screen: parts, tokens, themes, layers | [Design screens](../../docs/guides/design.md) |

## Contents

- [Markup](#markup)
- [Shadow DOM](#shadow-dom)
- [Native primitives](#native-primitives)
- [Data states](#data-states)
- [Time ranges and logs](#time-ranges-and-logs)
- [Documentation and site components](#documentation-and-site-components)
- [Interaction boundary](#interaction-boundary)
- [Library elements](#library-elements)
- [Verification](#verification)

## Markup

Components and screens are `.ghtml` files ([GHTML](../../docs/reference/ghtml.md)): a `<template fn="NAME(PARAMS)"
export>` is a typed server function that a `.giz` module imports and calls (`app/admin.ghtml` holds the Admin's screens).

- A capitalized tag calls a typed server function.
- A lowercase tag writes native HTML.
- Both use the existing compiler and `gizlang/html`.
- There is no second parser, virtual DOM, client component tree or hydration step.

```html
<template fn="notice(title: string, children: Html)" export>
  <section class="ui-card"><h3>{title}</h3><div class="in"><slot/></div></section>
</template>
```

Markup inside a `.giz` expression (GSX) is the same language for a value of a few tags, such as a test fixture; a
screen is a `.ghtml` template. A program kept as one `.giz` file writes its screens as GSX with the same parts.

## Shadow DOM

`Shadow` is declarative shadow DOM.

- The initial HTML parser makes its open root.
- Meaningful content stays in light DOM, and a slot projects it.
- It adds no script. It needs no custom-element registration only to render.
- Use it when a boundary needs style or DOM encapsulation. When encapsulation gives no benefit,
  ordinary semantic HTML is the smaller default.

## Native primitives

- `ui.ghtml` owns the native primitives: the style sheet of the design tokens of `app/theme/` (`style`), panel tabs, data region, time
  range, log view, and the documentation and site components. A control goes in when a product uses it.
- Panel tabs and folded menus use native browser behavior (radio inputs, `<details>`).
- The server owns record contents. The DOM transport keeps transient browser state separately.

## Data states

Every component that shows loaded data is in one of four states. `Load` names them, and `Region`
renders them. A Web Component (for example the grid or the chart) shows the same states with the same
markup.

| State | `Load` | Markup on the region | The content |
| --- | --- | --- | --- |
| Loading | `loading()` | `data-state="loading"`, `aria-busy="true"`, a `role="status"` text | Not shown |
| Empty | `empty(message)` | `data-state="empty"`, the message as `role="status"` | Not shown |
| Failed | `failed(message, retry)` | `data-state="failed"`, the message as `role="alert"`, a "Try again" link to `retry` when it is not empty | Not shown |
| Ready | `ready(shown, total, more)` | `data-state="ready"`, `data-shown`, `data-total` | Shown |

- Large data: the producer bounds the items that it sends (`shown`). When `shown < total`, the region
  says how many it shows of how many (`Labels.showing`) and links `more` (the next page) when it is not empty. Never send all items of
  an unbounded source. Pass `frame` to `Region` to morph the next batch in place (`data-frame` + `data-url` + `data-keep-scroll`), and optional `autoload` (`""` for continuous, or a cap such as `"2"` to keep the page footer reachable) to trigger it automatically as it enters the viewport.
- The server renders the state. A Web Component that loads by itself sets the same attributes and
  texts on its host element.

## Documentation and site components

These components render documentation and marketing pages. Content blocks (`> [!NOTE]`,
`:::tabs`, `:::code-group`, `:::steps`, `:::cards`) render through them. They use the tokens of
`style()` and work without script.

| Component | Props | Markup and behavior |
| --- | --- | --- |
| `Callout` | `kind` (one of `calloutKinds()`: note, tip, important, warning, caution), `title` (empty: no title) | `role="note"` and `data-kind`. Not an alert: it is part of the page, not an event |
| `HereLink` | `href`, `here`, `current` (the aria-current token when here; empty: "page"), the link's content as children | A link that is not current has no aria-current, so a style of `[aria-current]` never takes it. External `http://` and `https://` links open in a new tab with `rel="noopener noreferrer"` |
| `Tabs` | `name` (unique on the page), `label`, `selected` (a panel id; unknown: the first), `panels: Vec<Panel{id, label, content: Html}>`, optional `auto` | One radio of group `name` and one label for each panel. The browser keeps the choice, and the arrow keys move it. CSS shows the panel after the checked radio. A code group is `Tabs` with one fence in each panel |
| `steps(children)` | `children` is an ordered list | Numbered steps. The first line of each item is its title |
| `Flow` | `title`, `nodes: Vec<FlowNode{id, label, inputs, detail}>` in dependency order | A scrollable SVG dependency diagram with one labeled edge per input. The domain owns validation and execution; the page owns selection and editing. |
| `cards(children)` | `children` is a list | A grid of cards. Each item starts with its link, and the whole card follows that link |
| `Search` | `action` (the search page), `query`, `text` | A GET form, `role="search"`, field `q`. Its label has `data-hotkey="k"`: the kernel clicks it on Ctrl+K or ⌘K, and the label focuses the field |
| `SiteHeader` | `home`, `brand: Html`, `links: Vec<Link>`, `current` (path), `text`, `tools?: Html`; `children` (search, sign-in) | A sticky header. `aria-current="page"` on the link at the path or above it. Wide viewports automatically move overflowing tail links into a native `More` popover menu (`fitNavs`) so no link is ever clipped mid-word; without script, a scroll-driven edge fade indicates overflow. Below 900 px the links and `children` move into a full-screen sheet (a native popover) behind a menu button, while `tools` (a badge) stays beside it; the sheet locks the page scroll only while it is open |
| `SiteFooter` | `note`, `links: Vec<Link>`, `text` | A footer with its own navigation |
| `DocsLayout` | `sections: Vec<NavSection{title, links, folded}>`, `current`, `headings: Vec<Heading{level, id, text, line}>`, `previous`, `next` (`Link`; empty `href`: none), `text`; `children` is the article | Three columns: menu, article with `Pager`, and `toc` (levels 2 and 3). Below 1000 px the contents column goes. Below 700 px the menu is a bottom sheet (a native popover) that a button at the top of the page opens; a browser without popovers shows it after the article A `folded` section is a `<details>` that is open only on its own pages |
| `FeedLayout` | `sections: Vec<NavSection>`, `current`, `indexTitle`, `allHref?`, `allLabel?`, `toolbar?: Html`; `children` is the feed | Two columns for chronological feeds (changelogs, release notes, archives): optional filter toolbar and feed beside a sticky grouped index rail (`folded` sections collapse into `<details>`). Below 960 px the rail opens from a compact button as a native bottom sheet |
| `PageActions` | `markdown` (the source), `href` (absolute address of the `.md`), `prompt`, `assistants: Vec<Link>` (each `href` ends where the encoded prompt goes; `label` is the whole button text), `text` | Copy as Markdown (the kernel `data-copy`: it needs script), View .md, one link to each assistant |

The components hold no words. `text: Labels` gives the words of the page's language (menu,
documentation, onThisPage, neighbours, previous, next, search, hotkey, main, footer,
copyMarkdown, viewMarkdown, notAvailable). The site takes them from its message catalog
([localization](../../docs/internals/localization.md#3-catalogs)).

`Link{label, href}` is the one link record of menus, header, footer and pager. `Tabs` switches
panels on one page. For a selection that changes automatically, set `auto: true` to reserve the height of the tallest panel. The caller controls when the selection changes.

## Interaction boundary

A Web Component is the boundary for behavior that native HTML cannot give, for example a
spreadsheet editor. Its light DOM stays useful without enhancement. Use the existing page and action
transport, not an API or store specific to a component.

| Direction | Existing contract |
| --- | --- |
| Server to element | `data-props` contains JSON. The kernel assigns properties after the custom element is defined, and when a patch changes those props. |
| Element to server | A bubbling `CustomEvent` has scalar `detail` fields. `data-on="event:action,..."` maps the event to the same action that forms and agents call. |
| DOM ownership | `data-own` reserves a subtree that the client really owns. Do not put it on a server-rendered record or disclosure only to keep its open state. |
| Enhancement | Use an existing open shadow root again. Do not discard the tree of the server to make a client tree. |

- `Web.enhancement(shell, tag, script, style)` adds one Web Component. The kernel loads its module
  only on a page or patch that holds the tag.
- `app/app.giz` and `app/kernel.giz` own the load of each boundary, and the DOM acceptance of streamed pages.

## Verification

The tests are `tests/sdk/html/shadow.test.giz`, `tests/app/ui.test.giz`, `tests/app/app.test.giz`
(enhancements). Native controls, SSR with JavaScript disabled, shadow roots across
navigation, and real custom-element behavior need the final desktop and phone checks.

HTML behavior follows the HTML Standard for
[declarative shadow roots](https://html.spec.whatwg.org/multipage/scripting.html#attr-template-shadowrootmode).

## Form and interaction controls

`components/*.ghtml` holds the controls that need more than one element. Each works without script and takes its words
from the caller.

| Component | Elements | Notes |
| --- | --- | --- |
| `Field` | `div`, `label`, `small` | Label, hint and error slot. Repeated field names use a stable form scope in Field, controlId(name, scope) and describedBy(name, hint, scope). |
| `DateField` | `input type=date` | The browser's picker; `value`, `min` and `max` are `YYYY-MM-DD`. |
| `Check` | `label` around the page's `input type=checkbox` | A click on the text toggles the box; the page keeps its binding. |
| `Chip` | `span` | A short tag (a state, a kind); `tone` is `""`, `ok`, `warn` or `bad`. |
| `Combobox` | `input role=combobox`, `datalist`, `ul role=listbox` | Without script the `datalist` suggests the values. `giz-combobox` (`comboboxScript()`) narrows the list as a person types; arrow keys, Enter and Escape work; an IME composition is left alone. |
| `Level` | `progress` | The microphone's level, live. `giz-level` (`levelScript()`) asks for the microphone and moves the bar ten times a second while the page shows it; without script, or when the microphone is refused or missing, the `none` text shows. |
| `Dialog` | `dialog`, `button command=show-modal` | The browser traps focus and closes on Escape. The kernel opens the dialog where the browser has no `command` attribute. A dialog that the address names takes `shown` and `back` (and `open=""` for no button): the kernel opens it as the page comes in, and closing it goes to `back`. A form action that succeeds closes its dialog. |
| `Menu` | `button popovertarget aria-haspopup`, `div popover role=menu` (or `role=dialog` for a popover of fields) | Every menu of every product: `links` or children (`menuitem`, `menuitemradio`, a form's `button role=menuitem`), an `icon`, `compact` for an icon button (a text button without an icon shows a caret). The kernel moves with the arrow keys, Home and End, and focuses the first item when the menu opens. |
| `Chart` | `giz-chart` with `svg role=img` and a `table` | A bar, line, scatter or pie chart under its title; `x` and `y` name the axes. The same numbers are in a table for assistive technology. With the `giz-chart` enhancement, ECharts draws it. |

Tests: `tests/app/controls.test.giz`. The a11y style rules (`prefers-contrast`, `forced-colors`, `prefers-reduced-motion`, print) are in `ui.css`.

## Library elements

Each element enhances a table that the server wrote; without its module the table is the content.

- `giz-grid.js` is `giz-grid`, the client of a view (`app/view.giz`). It needs no client build: every Pages app serves it
  through `Table.gridScript()` (`Web.gridScript()` for another shell), which embeds `controls.css` in its shadow root.
  That sheet also supplies document controls through `uiComponents()`: buttons, fields, focus, disabled states and wrapping
  view toolbars share one owner. The grid reads the host's theme tokens for its controls and canvas; it has no private palette.
  With `data-src` (`/_view/TABLE`, or `/_view/NAME/…` of
  `Application.view`) it asks the database only for the window on screen, as binary columnar frames: every row of any count, sorted,
  filtered, grouped, pivoted, profiled and charted there. The database is the one engine: the element never sorts, filters or
  computes rows itself, and the light-DOM table (`Table.grid`, `Table.viewGrid`) is only the first rows for a browser without script. It draws on a canvas in its shadow root, with an ARIA grid of the visible
  window; it shows a grid, a pivot (with subtotals, totals and values shown as shares, running totals or ranks), a record form, a board,
  a timeline, a calendar, a gallery, a chart, or the rows turned on their side. The layouts are icon tabs, Ctrl+K or ⌘K opens a
  palette of every command (each word matches in any order), and each cell shows its column's kind: choices as colored pills of one
  hue in every layout, ratings as stars, percents as bars. A runner with `entry` (a form) shows only the new-row form. A person adds calculated columns, which the database
  computes, filters by values, by a condition in a date, number or range
  picker, or by an advanced filter in the same expression language, groups a time by year, quarter, month or day, and exports the view
  as CSV, Excel (also read-only), Parquet or a PDF report, saves it to the Drive, or imports a CSV or Excel file after a
  preview that maps its columns. A column may be renamed, put under a header band, merge its repeated values, or show a text of numbers as a
  sparkline; a pivot may add a trend column, and a double click on a pivot cell opens its rows in a drawer. A row may be pinned to the
  top; `data-detail` ("SRC FIELD=COLUMN") opens a row's detail rows in the same drawer (Shift+Enter). The grid scrolls or shows pages,
  copies JSON beside text, edits each type with its own picker, keeps the session's changes with a revert, says when it is loading,
  empty or failing, follows `dir="rtl"`, and drops its animations under reduced motion. With `data-order` naming an order column, rows
  of a view sorted by it are dragged to a new place by their numbers. With `data-edit` on a writable view, an edit, a
  paste, a fill, an insert or a delete is one transaction of the view, which checks each changed cell's old value. `data-spec` is the
  starting ViewSpec, `data-state` the id of a page field that keeps the current one, and `data-link` a group of elements whose picks filter
  one another (the `giz-link` event). Its decisions are plain functions, which `tests/app/components/giz-grid.test.mjs` covers.
- `src/chart.js` is `giz-chart`: ECharts draws the table that `Visual.figure` writes in the element,
  in its shadow root. Without the module, the server's SVG of the same table is the chart. A patch
  that changes the table draws the chart again. With `data-src` it draws a view instead: `data-mark`, `data-x`, `data-y`, `data-series`
  and `data-agg` choose a bounded reduction (bins, a 2D bin heatmap, time buckets, M4 lines or the top groups) that the database
  computes, so a chart of a billion rows reads a few thousand values. A click or a zoom is a pick that filters the elements of its
  `data-link`.
- `src/voice.js` is `giz-voice`: talking with a chat agent (GizStack). Pressed, it listens; a voice is recorded until
  a pause, sent through the element's file input and told with a `said` event (the page posts `Chat.spoken`). The
  sentences of the spoken answer (`<li data-url>`, Speech rows) play in order as they come. Talking over the answer
  stops the playing and fires `stop` (the page's `halt()`). Its decisions are plain functions in the same
  file, which `tests/app/components/voice.test.mjs` covers. It has no imports, so a page serves the
  file as it is, with no build.

To build, run `pnpm install --frozen-lockfile && pnpm build` in this folder. It writes `dist/chart.js`, `dist/desktop.js`,
`dist/terminal.js` and `dist/voice.js`. An app serves them with `Web.built(shell, DIST, NAMES)` or
`Application.built(DIST, NAMES)`, or one with `Web.enhancement(shell, TAG, script, style)`, where `script` and `style` are the bytes of its files.
The kernel loads an element only on a page or patch that holds its tag.

