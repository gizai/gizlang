# @vok/browser

VokBrowser (`browser/`): the pure-Vok HTML5, CSS, layout, and software rasterization engine.

```ts
import * as Browser from "@vok/browser";
```

## Layout

- `browser/html.vok`, `browser/dom.vok`: HTML5 tokenizer, tree builder, and live DOM tree representation.
- `browser/css.vok`, `browser/style.vok`: CSS3 selector parser, cascade specificity resolution, computed style inheritance, and custom properties (`var(--token)`).
- `browser/layout.vok`: block, inline, flex, grid, and table layout algorithms.
- `browser/paint.vok`, `browser/svg.vok`, `browser/canvas.vok`: display-list construction, anti-aliased vector/SVG rasterization, 2D canvas context, and compositing to pixel buffers.
- `browser/main.vok`, `browser/script.vok`: page lifecycle, event dispatch, and JavaScript DOM bindings over `@vok/vm`.
- `browser/app/`: VokBrowser, the desktop browser (`bin/vok browser/app/main.vok`): a window of tabs on the engine.
  It is its own package (`browser-app`), because it runs on VokApp's window host (`app/window.vok`), which uses this
  engine.

## Architectural Invariants

- **Zero direct OS calls**: `browser` performs no operating system calls of its own; fonts, network responses, and window surfaces are supplied by its host (`app` or `tools/browser`).

## Documentation

- Guides: [VokApp guide](../docs/guides/app.md), [Design screens](../docs/guides/design.md)
- Internals: [Web internals](../docs/internals/app.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
