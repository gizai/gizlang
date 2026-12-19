---
description: Design the screens of any VokApp app with one design system of parts, tokens and themes.
---
# Design screens with VokApp

VokApp ships one design system. Every app uses it: a site of pages, an admin, an agent workspace, a data
studio. You write what a screen shows. The parts give it a look that works on a phone and on a desktop, in
light and dark, with a keyboard and a screen reader, and under every accessibility setting of the browser.

- The guide is for developers who build screens with VokApp. It assumes you can serve a page
  ([VokApp guide](app.md)) and write a `.vhtml` file ([VHTML](../reference/vhtml.md)).
- The quick start builds one screen and changes its brand. Each later section answers one question.
- Each example ran on the current toolchain. The screenshots are of that run.

## The model in one picture

```text
 tokens        app/theme/base.json, dark.json      --color-accent, --text-sm, --radius-lg, --spacing
   │           built-in presets (ocean, emerald, amber, rose) or a brand overlay of a few tokens
   ▼
 parts         app/components/{controls,ui}.css    .ui-card, .ui-table, .ui-button, <Dialog>, <Menu>
   │           cascade layer `components`
   ▼
 screens       your .vhtml files                   which parts, in which order, with what data
               scoped <style>: only the screen's own layout
```

Three rules follow from it:

1. **A screen uses parts.** A card is `class="ui-card"`, not a rule of your own that looks like a card.
2. **A value is a token.** A color, a size, a radius or a shadow is `var(--…)`. A raw `#5b5bd6` or `13px` is a
   defect.
3. **A missing part goes into VokApp.** Then every app gets it, with its dark mode, its focus ring and its
   phone layout.

This repository holds its own code to the same rule (the "One design system" line of
[the contributor guide](https://github.com/vok-sh/vok/blob/main/AGENTS.md)). VokApp's own sheets (`ui.css`) still
hold raw pixel sizes in their older parts; a part that is changed takes tokens.

## Quick start: a screen and a brand

A site of pages is a folder ([VHTML §7](../reference/vhtml.md#7-pages-a-folder-of-files-is-a-site)). This page
shows a list of projects, two figures and a form. It writes no style of its own except the one rule that puts
the two cards side by side.

`pages/index.vhtml`:

```html title="pages/index.vhtml"
<script>
  type Project = { name: string; owner: string; state: string; runs: i64; };
  const projects: Vec<Project> = [Project("Billing", "Mina", "live", 1204), Project("Search", "Jon", "building", 87)];
</script>

<main class="ui-page">
  <header class="ui-pagehead">
    <div><h1>Projects</h1><p>Every project of the team, and its last deploy.</p></div>
    <div class="ui-actions"><a class="ui-button pri" href="/new">New project</a></div>
  </header>

  <div class="ui-stats">
    <div><small>Projects</small><b>{projects.length}</b></div>
    <div><small>Runs today</small><b>1,291</b><span>+12%</span></div>
  </div>

  <div class="cols">
    <section class="ui-card">
      <h3>Projects</h3>
      <table class="ui-table">
        <thead><tr><th>Name</th><th>Owner</th><th>State</th><th class="num">Runs</th></tr></thead>
        <tbody>
          <tr each={p of projects}>
            <td><a href={"/p/" + p.name}>{p.name}</a></td><td>{p.owner}</td>
            <td><span class="ui-badge" data-s={p.state}>{p.state}</span></td><td class="num">{p.runs}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="ui-card">
      <h3>Invite</h3>
      <form class="ui-form in">
        <label>Email<input name="email" type="email" required/></label>
        <button class="ui-button pri">Send the invitation</button>
      </form>
    </section>
  </div>
</main>

<style>
  /* Only this screen's own layout: the two cards side by side when the page is wide enough. */
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr)); gap: calc(var(--spacing) * 4); }
</style>
```

`brand.json` overrides existing tokens. Each DTCG leaf contains a `$value`. For example,
`radius.lg` below sets `var(--radius-lg)` to `14px`. In a page, use `color: var(--color-fg)`,
`font-size: var(--text-sm)` and `border-radius: var(--radius-lg)`. Layout values such as
`padding: 14px` are allowed. The theme loader checks the names when it generates CSS.
For example, adding `radius.extra` fails with `--radius-extra is no token of the base`.
Choose a token from the [base theme](https://github.com/vok-sh/vok/tree/main/app/theme).

```json title="brand.json"
{
  "color": {
    "$type": "color",
    "accent": { "$value": "#0f766e" },
    "link": { "$value": "#0f766e" }
  },
  "radius": { "$type": "dimension", "lg": { "$value": "14px" } }
}
```

`main.vok` puts the brand over the default theme and serves the site:

```typescript vok title="main.vok"
import * as Web from "@vok/app";
import * as Pages from "@vok/app/pages";
import * as Sql from "vok/sql";
import * as Tokens from "@vok/app/tokens";
import {text as brand} from "./brand.json";
import {site} from "./pages/.routes";

/** The site on port 8080, in the default theme with the brand's tokens over it. */
function main(): i64 {
    const theme = Tokens.css(Web.uiTheme().concat([{ name: "", json: brand }]), false)!;
    return Pages.appOn(site, [], "data", Sql.open("sqlite:app.db")!, undefined).theme(theme).listen(8080);
}
```

On a desktop, and at 390 px:

![The projects screen at 1280 px: a header with its action, two figures, the table and the form side by side, in the teal brand](../images/design/projects.png)

![The same screen at 390 px: the action under the title, the table and the form one under the other](../images/design/projects-phone.png)

The screen did not choose a font, a color, a border, a padding or a breakpoint. Without `.theme`, the app serves the
same screen in the default theme.

## Parts

A part is a class on a native element, or a `.vhtml` component when it needs more than one element. A part has
no state and needs no script; the browser gives the behavior (`<details>`, `<dialog>`, `popover`, radio
inputs).

### Page structure

| Part | Markup | Notes |
| --- | --- | --- |
| `ui-page` | `<main class="ui-page">` | A page of a surface: parts one under another, as wide as reads well. |
| `ui-pagehead` | `<header>`: an `h1`, an optional `p`, then the actions | The actions go to the right; they wrap under the title when narrow. |
| `ui-card` | `<section>`: an `h3`, then the content; `.in` pads it | A titled section. A table or a list in a card goes edge to edge. It has no outer margin: the page or the grid that holds it sets the gap. |
| `ui-stats` | `<div>` of `<div><small>name</small><b>value</b><span>note</span></div>` | Figures in a row that wraps. |
| `ui-tiles` | a list of `ui-tile` | Apps, agents, files. `--tile-min` sets the least width; `aria-selected` marks the chosen one. |
| `ui-fold` | `<details class="ui-fold"><summary>` | A folded section; the mark turns when it opens. |
| `ui-crumbs` | `<nav>` of links, separators with `aria-hidden`, the current place as `b` | Names shrink with an ellipsis. |
| `ui-seg` | links, or a `Menu` of more; `aria-current` on the current one | A choice of views. It scrolls sideways; it never wraps. |
| `ui-empty` | a mark, a `b` title, one sentence, at most one action | Nothing to show yet. |

### Data

| Part | Markup | Notes |
| --- | --- | --- |
| `ui-table` | `<table>`; `th.num`, `td.num` for numbers | Hairline rows, a tint under the pointer. Numbers line up at their end and do not break. |
| `ui-list` | `<ul>`; each `li` is a name (`div` of `b` and `small`), then a badge or actions | What follows the end of a row takes the row's width. |
| `ui-badge` | `<span class="ui-badge" data-s="live">` | A state: a dot and a word. `data-s` is `live`, `building`, `failed`, `new`, `preview`, `rejected` or `replaced`. |
| `ui-chip` | the `Chip` component, `tone` `ok`, `warn` or `bad` | A short tag with a tone. |
| `ui-tag` | `<span class="ui-tag">` | A plain label beside a name. A state with a meaning is a badge. |
| meter | `<progress max="100" value={n} aria-label="Used">` | How much of a whole is done or used. A page sets only its width. |
| `ui-output` | head with `data-s="ok"` or `"failed"`, `h3` and `pre` panes | The output of a run. An empty `pre` shows its `data-empty` text. |
| Region | the `Region` component, a `Load` value | Loading, empty, failed and ready, with the same markup everywhere ([data states](https://github.com/vok-sh/vok/blob/main/app/components/README.md#data-states)). |

### Forms and actions

| Part | Markup | Notes |
| --- | --- | --- |
| `ui-form` | `<form class="ui-form">` of `<label>Name<input/></label>` | A stacked form. Every input, select and textarea gets the control look. |
| `inline` | `<form class="inline">` | A form on one line, for filters and search. It wraps when narrow. |
| `ui-field` | the `Field` component, or `<label class="ui-field">` | A label, a hint and the line for the field's problem. |
| `ui-control` | an input, select or textarea outside a form layout | The same native control as a form field. Excludes checkboxes, radios, ranges, files and colors. |
| `ui-toolbar` | a `div` of labeled controls and actions | View settings and record navigation; wraps at the available width. |
| `ui-check` | the `Check` component | A checkbox and its text on one line. |
| `ui-button` | `<button>` or `<a>`; `pri`, `ghost`, `danger`, `ic` (an icon only) | `aria-pressed="true"` makes a toggle. |
| `ui-actions` | a `div` or `nav` of buttons | A row of actions that wraps. |
| `[data-err]` | `<small data-err>` | The kernel writes a refusal there. It takes its own row, in the danger color, and is gone while empty. |

The components with more than one element are `Field`, `DateField`, `Check`, `Chip`, `Combobox`, `Dialog`, `Menu`
and `Chart`. Their props and markup are in [the components reference](https://github.com/vok-sh/vok/blob/main/app/components/README.md#form-and-interaction-controls).
Documentation and site parts (`Callout`, `Tabs`, `SiteHeader`, `DocsLayout`, …) are there too, and so are the
agent parts (`ChatWorkspace`, `ChatMessage`, the composer).

Document controls and the grid's shadow controls use the same `app/components/controls.css`.
`uiComponents()` includes it for pages; `gridScript()` embeds it for the grid. Both read the host's theme tokens.
Grid views use `ui-toolbar` for their settings and navigation, with the same focus, disabled and touch rules as forms.
Keep the grid at its container's width: its own scroller handles wide data, while its controls wrap.

The workspace example, in dark mode and at 390 px in light mode:

![Timeline settings use the page's control styles in dark mode](../images/design/grid-timeline.png)

![The same settings wrap within the phone viewport](../images/design/grid-timeline-phone.png)

## Tokens

The tokens are DTCG JSON in `app/theme/base.json`, with a `dark.json` overlay. Each group is a Tailwind v4 theme
namespace, so `color.accent` is `--color-accent` and, under Tailwind, `bg-accent`.

| Group | Tokens | Use |
| --- | --- | --- |
| `color` | `bg`, `surface`, `hover`, `fg`, `muted`, `line`, `line-strong` | Page, surfaces, text and edges. |
| | `accent`, `on-accent`, `link` | The one accent: the main action, focus, selection. |
| | `info`, `success`, `warning`, `danger`, `scrim` | States, and the shade behind a dialog. |
| | `code-*`, `term-*` | Code blocks and the terminal, dark in both themes. |
| `font` | `sans`, `mono` | |
| `text` | `2xs` 11, `xs` 12, `sm` 13, `base` 14, `lg` 16, `xl` 20, `2xl` 28 px | The body is `--text-base`. |
| `radius` | `md` controls, `lg` cards, `xl` dialogs, `2xl` large panels, `full` pills | |
| `shadow` | `sm` controls and cards, `pop` menus and dialogs, `float` a part over the page | |
| `spacing` | 4 px | Every gap and padding is `calc(var(--spacing) * N)`. |
| `control` | `h` 32 px | Buttons, fields and selects. |

Write a value as its token, and a tint as a mix of tokens:

```css
.note { color: var(--color-muted); font-size: var(--text-sm); border-radius: var(--radius-md); }
.picked { background: color-mix(in oklab, var(--color-accent) 12%, transparent); }
```

## Themes

`Tokens.css(themes, tailwind)` writes the CSS of a list of themes. The first is the base. Each later theme
names only the tokens it changes, and a token that the base does not have is an error that names the theme and
the token.
Text must read in every theme a page can show: the base after its brands, and each overlay over it. A text color on
what it is read on (`fg`, `muted` and `link` on `bg` and `surface`, `on-accent` on `accent`, the tones on `surface`,
the code colors) below 4.5:1 is an error that names the pair and the ratio. A color that is not hex is not checked.

| Theme name | Applies |
| --- | --- |
| `""` (after the base) | Everywhere: it changes the base. Use it for a brand. |
| `dark` | By the browser's color scheme, and by `data-theme="dark"` on the root. `data-theme="light"` turns it off. |
| any other | By `data-theme="NAME"` on the root: a tenant, a high-contrast variant. |

`Web.uiTheme()` is the default base and its dark overlay. Add your themes after it:

```typescript vok title="theme.vok"
import * as Web from "@vok/app";
import * as Tokens from "@vok/app/tokens";

/** The default theme with a brand over it: BRAND for light pages, BRAND_DARK over the default dark values. */
export function theme(brand: string, brandDark: string): string throws string {
    return Tokens.css(Web.uiTheme().concat([{ name: "", json: brand }, { name: "dark", json: brandDark }]), false);
}
```

Give the result to `app.theme(theme)`. The parts follow it, so one file of a few tokens changes every screen.
An app shell of its own takes the same sheet: `App.shell(lang, handlers, theme + Web.uiComponents())`.

**With Tailwind.** Write the tokens as Tailwind's `@theme` (`Tokens.css(…, true)`) and give them to
`Tailwind.stylesheet`; its sheet goes to `app.theme(css)`. A utility then reads the same tokens:
`class="text-muted rounded-lg"`. See [VHTML §6](../reference/vhtml.md#6-style).

## The cascade

VokApp's parts are in the cascade layer `components`, after `base`:

```css
@layer base, components;
@layer components { /* every part */ }
```

| Where a rule is | Wins over | Use it for |
| --- | --- | --- |
| `@layer base` | nothing | The app's element defaults: `a`, `svg`, `button`. |
| `@layer components` | `base` | VokApp's parts. |
| Tailwind utilities | `components` | One-off changes on one element. |
| A rule outside a layer, a scoped `<style>` | all layers, whatever their specificity | The screen's own layout. |

So a screen never raises a selector or writes `!important` to restyle a part. A plain `.cols .ui-card { box-shadow: none }`
in a page beats the part.

## A screen's own style

A `.vhtml` file's `<style>` is scoped. The compiler gives each element of the file a class `g-HASH` and adds it to
each selector. A part that a component writes is not an element of your file, so a scoped rule does not reach it.
Name it with `:global(…)`:

```css
.bar > :global(.ui-menu) { margin-inline-start: auto; }
```

A scoped rule that reaches no element is an error, so `vok check` shows a renamed class ([VHTML](../reference/vhtml.md#6-style)).

Keep in the screen's style only its own layout: a grid of its regions, an order, a gap. Leave colors, type,
edges and states to the parts and tokens.

**Size by the container.** A part that sits in a pane sizes by the pane, not by the window. The agent
workspace names two containers: `chat` (the conversation) and `surface` (the open surface). A rule for a narrow
pane is a container query:

```css
@container surface (max-width: 940px) { .board { grid-template-columns: 1fr; } }
```

Use `@media` only for what is the window's: the page header and the docs menu.

## Built in: you write none of it

Every part already answers these settings. A screen made of parts gets them without one line of its own.

| Setting | What the parts do |
| --- | --- |
| Dark mode | The `dark` tokens, by the browser's scheme or `data-theme`. |
| `prefers-contrast: more` | Solid edges, no translucent glass, underlined links. |
| `forced-colors: active` | System colors that keep each shape visible. |
| `prefers-reduced-motion: reduce` | No motion that is not needed. |
| Touch (`pointer: coarse`) | 44 px minimum targets, and 16 px text in fields so that a phone does not zoom. |
| Right to left | Every margin, padding and position is logical (`inline-start`, `inline-end`). |
| Print | No site header, footer, docs menus or actions. |
| Keyboard | A visible `:focus-visible` ring in `--color-accent` (`--ring-width`, `--ring-offset`); menus and dialogs move with the arrow keys and close on Escape. |
| Primitives & overlays | Built-in controls include `Field` (auto-wired `type` or custom slot), `Switch`, `Skeleton`, `Spinner`, `EmptyState`, `Toast`, `ConfirmDialog`, `Breadcrumb`, and `Avatar`. Theme overlays layer cleanly with `uiStyleOverlay` / `uiTokensOverlay` and semantic tokens (`--color-surface-raised`, `--color-accent-hover`, `--z-toast`, `--duration-fast`). |

## Add a part to VokApp

When no part fits, add one to VokApp, not to your app.

1. Search `app/components/ui.css` and `app/components/*.vhtml` for a part that is close. Extend it before you add
   one.
2. Write the rules in `ui.css`, after one comment line that says what the part is and its markup. Use only
   tokens. Use logical properties.
3. If the part needs more than one element, write a component in `app/components/NAME.vhtml` that takes its words
   from the caller.
4. Check it in dark mode, at 390 px, with the keyboard, and under `forced-colors`.
5. Test its markup in `tests/app/ui.test.vok` or `tests/app/controls.test.vok`, and add its row to this guide or to
   [the components reference](https://github.com/vok-sh/vok/blob/main/app/components/README.md).
6. Remove the copies that apps kept of it, in the same change.

## Review a screen

- Each section, table, list, form and button is a part.
- No raw color, size, radius or shadow. A `style=""` holds only custom properties. The compiler checks all but sizes.
- The screen's `<style>` holds only its layout, and each of its selectors reaches an element.
- Each image, button and control has a name a screen reader says (the compiler checks it).
- A pane's narrow layout is a container query.
- The screen reads well at 390 px and at 1280 px, in light and dark.

## Where to go next

- [VokApp guide](app.md): routes, actions, forms and live updates.
- [VHTML](../reference/vhtml.md): the markup language, scoped style and Tailwind.
- [Components reference](https://github.com/vok-sh/vok/blob/main/app/components/README.md): props and markup of each component, data states and Web
  Components.
- [Web architecture](../internals/app.md): how the shell, the kernel and the parts fit together.
