# @giz/browser

GizBrowser (`browser/`): the pure-Gizlang HTML5, CSS, layout, and software rasterization engine.

```ts
import * as Browser from "@giz/browser";
```

## Layout

- `browser/html.giz`, `browser/dom.giz`: HTML5 tokenizer, tree builder, and live DOM tree representation.
- `browser/css.giz`, `browser/style.giz`: CSS3 selector parser, cascade specificity resolution, computed style inheritance, and custom properties (`var(--token)`).
- `browser/layout.giz`: block, inline, flex, grid, and table layout algorithms.
- `browser/paint.giz`, `browser/svg.giz`, `browser/canvas.giz`: display-list construction, anti-aliased vector/SVG rasterization, 2D canvas context, and compositing to pixel buffers.
- `browser/main.giz`, `browser/script.giz`: page lifecycle, event dispatch, and JavaScript DOM bindings over `@giz/vm`.
- `browser/app/`: GizBrowser, the desktop browser (`bin/gizlang browser/app/main.giz`): a window of tabs on the engine.
  It is its own package (`browser-app`), because it runs on GizApp's window host (`app/window.giz`), which uses this
  engine.

## Architectural Invariants

- **Zero direct OS calls**: `browser` performs no operating system calls of its own; fonts, network responses, and window surfaces are supplied by its host (`app` or `tools/browser`).

## Documentation

- Guides: [GizApp guide](../docs/guides/app.md), [Design screens](../docs/guides/design.md)
- Internals: [Web internals](../docs/internals/app.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
