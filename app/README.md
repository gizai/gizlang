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
- `bench/app/app/README.md` contains dated comparisons with other stacks.

| Topic | Owner |
| --- | --- |
| The complete web design and ownership rules | [the web internals](../docs/internals/app.md) |
| The public API (`gizapp`): what GizApp exports, and what stays private | [the web internals §2](../docs/internals/app.md#2-the-gizapp-public-api) |
| The private implementation files, their usage in this repository, and dated evidence | This README |

## Contents

- [Modules](#modules)
- [GPU surfaces](#gpu-surfaces)
- [Offline apps](#offline-apps)
- [Terminal and window apps](#terminal-and-window-apps)
- [Node, Bun, Deno and giz](#node-bun-deno-and-giz)
- [The reference app](#the-reference-app)

## Modules

| Module | Owns |
| --- | --- |
| `html.giz` | HTML written into bytes, escaped by default (`gizlang/html` escape). Forms derived from a Shape. Patches for keyed elements (`data-k`). Pages are written as markup (TSX), compiled to `Html` of `gizlang/html`: the same bytes as the writer written by hand, with no manual escapes. |
| `kernel.giz` | All the JavaScript of the page: one delegated submit listener (forms post to `/_a/ID` with their handler id), and one live channel (a WebSocket at `/_s`) that carries every subscribed element of the page and applies the patches. No hydration: the HTML of the server is the state. |
| `app.giz` | What the handler of every application shares: the page shell (`Shell`: lang, version, style, kernel) and ETag, buffered and progressive pages (`page`, `html`, with out-of-order regions: `slot`, `fill`), HMAC-signed `__Host-s` session cookies and Bearer tokens, the cross-site rule (`sameOrigin`, `crossSite`) of the serving loop, inputs from forms or JSON, action and subscription answers, `listen` (default gzip + security headers via `Serving`, the port that it got); `enhancement` (Web Components, [components/](components/README.md)), `client` (a Wasm client), `offline` (below). |
| `router.giz` | Declarative HTTP routing and fluent service composition for `@giz/app/server`: `Handle`, `route`, `Routes`/`routes` (`.get`, `.post`, `.put`, `.patch`, `.del`, `.nest`, `.merge`, `.before`, `.wrap`, `.protectOrigin`, `.cors`, `.limit`, `.cached`), `Service`/`service` (`ServiceConfig`: `compress`, `security`, `origin`, `protectOrigin`; `Compiled.handle`), `SecurityHeaders`/`securityHeaders`/`applySecurity`, versioned `RenderCache` (`renderCache`, `route`, `invalidate` with pre-compression), and typed request/response extractors (`jsonBody<T>`, `jsonReply<T>`, `formBody`, `queryOf`). |
| `markdown.giz` | Markdown (CommonMark blocks and inlines, GFM tables, task lists, strikethrough, autolinks, fenced code) to escaped HTML. Also the patches that bring a page from one rendering of a growing text to the next: a streamed answer renders only its last block again. `parse` is the one parse of a content page: frontmatter, GitHub alerts, `:::name{key="value"}` blocks and `{{path}}` values through `Hooks`, and a `Document` with the title, headings with unique ids, plain text, links, fences, blocks, values and problems. |
| `content.giz` | File collections checked by a model Shape. A site gives navigation, bindings, blocks, labels and a layout. `load` parses entries; `check` checks links through the program's router and reads bindings. `routes` and `handle` serve pages, resolved Markdown, llms.txt, llms-full.txt and sitemap.xml. Built-in blocks use the UI components. |
| `admin.giz` | The default app of stored Shapes: list, detail and create screens, made from the Shape values when the app runs (nothing is generated). Their forms post to the host's tools `add_T`, `update_T` and `remove_T`. Each screen is a slot that `override` replaces; `list`, `detail` and `create` are the defaults to call. A Pages app adds them with `Application.admin` (`examples/apps/atlas`). |
| `assets.giz` | The source graph: scripts (real imports, import map, lazy modules, minifier), style sheets (`@import`, layers, CSS modules, `var()` checks, source maps), content-named files, and the disclosure audit. `Web.sources` links a graph into a shell. Text modules (`import {text} from "./x.css"`) hold any file as a string. |
| `surface.giz`, `components/Surface.ghtml`, `components/src/surface.js` | Reusable Canvas hosting, explicit WebGPU/WebGL/Canvas2D selection, device/context lifecycle, size and resolution, input batches, audio and the existing Wasm loader. No game state or simulation lives here. |
| `play.giz` | `gizapp/play`: the same surface program in a window of the desktop, natively: its exports get the page's JSON and give the same packets, which `gizlang/webgpu` runs on the machine's GPU. No game state or simulation lives here. |
| `components/Inspector.ghtml`, `components/src/inspector.js` | Schema projections rendered with `Field`. Opaque subject and field keys return to the application. The component retains no authoritative domain data. |
| `kernel/` | What the page client runs beside it: `elements.js`, `worker.js`, `fill.js` and `offline.css`. `kernel.giz` serves the client (`client/kernel.giz` linked for a browser, `client/.script`) after `fill.js` and `elements.js`. |
| `uploads.giz` | Multipart forms: the fields, the files (`Upload`) and their checks against a Shape's `@File` fields. |
| `jobs.giz` | `gizapp/jobs`: one durable job record for an app's queue, its recurring jobs and its long runs: `enqueue`, `schedule`, `claim` and `finish` with retries; `advance` and `serve` step a run within its time budget, with a renewed lease, checkpoints and `control` (pause, cancel, retry). A claim is the next generation of the job's lease, and every change is a compare-and-set on it, so a stale claim cannot settle a job. |
| `presence.giz`, `outbox.giz`, `files.giz`, `counters.giz` | `gizapp/presence`: who is in a room, by leases. `gizapp/outbox`: sent mail with its state, under a daily limit. `gizapp/files`: stored files, their bytes in a folder by SHA-256 and their records in the database, under a quota. `counters.giz` is the one count under a cap that the limit and the quota raise. |
| `contract.giz` | `contractRoute`: the app's routes, actions and files as one JSON document at `/_contract`. |
| `doctor.giz` | `doctor`, `doctorReport`, `weights`: the gaps of a setup as `Problem`s. |
| `desktop.giz`, `desktop/` | Modules of native programs only: `@giz/app/desktop` opens local windows and files (`dispatchWindow` at program entry), `@giz/app/desktop/tray` routes the events of the tray menu to the application, and `@giz/app/desktop/install` creates user launchers and controls start at login. |
| `components/*.ghtml` | `Field`, `DateField`, `Check`, `Chip`, `Combobox`, `Dialog`, `Menu`, `Palette`, `Chart`, `Terminal` and `Desktop` (noVNC), on native elements. |
| `pages.giz` | File-system routing: a folder of `.ghtml`, `.md` and `.html` files is a site (`site`, `handle`, `handler`, `shell`), a lower-case `.giz` file in it an endpoint of every method (`endpoint`, its `handle(props)`), and the host of its tables (`standalone`, `hosted`); `app` serves a site over its own database, with many people signed in by Auth (`Application.signIn`), and what answers beside the pages, streamed both ways (`Application.mount`). [GHTML](../docs/reference/ghtml.md) |
| `tailwind.giz`, `tokens.giz` | Tailwind v4 as a build step (the pinned, checked standalone compiler; the style sheet of the classes a site uses, kept by content) and DTCG design tokens as CSS custom properties or `@theme`, with `dark` and brand overlays. [GHTML §6](../docs/reference/ghtml.md#6-style) |
| `region.giz` | The live parts of a page: `range`, `list` and `title` render a part whole, or a row alone, when the live channel runs the page for a change (`Table.Focus`). [GHTML §5](../docs/reference/ghtml.md) |
| `table.giz` | The table of a `.ghtml` page: `table<T>(context, order)`, its rows, `where` (with an order and a limit), `count` and `removeWhere` queries, `create`, `set`, `remove`, the atomic change of one field and the live watch, all through the Gate. Its `Meter` keeps the first refusal or failure of a request and its reads and writes. |
| `theme/*.json` (`base`, `dark`, `light`, `ocean`, `emerald`, `amber`, `rose`) | The default theme and built-in project presets in DTCG tokens (`uiTheme`, `uiPreset`, `uiPresetNames`, `uiTokensFor`, `uiStyleFor`): every value of the built-in components, verified for WCAG AA contrast. A site switches presets in one call or overlays its own tokens. [GHTML §6](../docs/reference/ghtml.md#6-style) |
| `components/ui.ghtml`, `components/ui.css` | Native server components and the shared parts of every page (button, badge, card, table, page header, empty state, form, dialog), on the theme only (`uiStyle`, `uiComponents`); data regions, time ranges and log views. [components/README](components/README.md) owns their API and examples. |

The record model, the store and the feed are the data layer, in `model/`: `model/model.giz` (the meaning of a record type as a value, `Shape`: validation, SQL rows, DDL for SQLite and PostgreSQL, additive migration, JSON and agent tool schemas, `Rejection`), `model/store.giz` (the database of an app: GizDB by default, or PostgreSQL or SQLite) and `model/relay.giz` (realtime for external SQL stores). `gizapp` uses them and does not re-export them ([APP-ARCHITECTURE §2](../docs/internals/app.md#exports-of-the-data-layer)).

## Custom APIs, composable views and rich client islands

Apps that step outside CRUD rails stay declarative without dropping down to raw `if (path === ...)` loops or hand-built JSON:

- **Declarative routing & server config (`@giz/app/server`)**: compose fluent `Server.routes<C>()` (`.get` / `.post` / `.put` / `.patch` / `.del`, `.nest("/api/v1", ...)`, `.before`, `.wrap`, `.protectOrigin`, `.cors(config)`, `.limit`, `.cached(cache, seconds, tags)`) into `Server.service<C>({ compress, security, origin, protectOrigin }).build()` and handle requests via `compiled.handle(ctx, request)`. Gzip compression and security headers (`Server.SecurityHeaders`) are transport-level server defaults (`compress` defaults to `true`), applied once at the edge without route wrappers.
- **Typed extractors & compiler-native JSON**: `Server.jsonBody<T>(req)`, `Server.jsonReply(value, status)`, `Server.formBody(req)`, `Server.queryOf(req)`, `JSON.stringify(value)` / `Json.decode<T>(text)`, and `Security.signClaims<T>` / `Security.verifyClaims<T>` eliminate manual `Json.object(...)` assembly.
- **Modular `.ghtml` composition**: split large UIs across `.ghtml` modules with `<template fn="name(...)" export>` and `import * as Explorer from "./explorer.ghtml"`.
- **Rich local interactivity beyond server morphing**: mark client-owned DOM subtrees with `data-own`; mount interactive Web Component / React / Vue / Svelte islands via `Server.enhancement` (`data-props` JSON + `data-on="event:action"` with automatic rollback on server refusal); or attach a compiled Gizlang Wasm client (`Server.client`, `data-wasm`) whose `act` / `resume` handles zero-latency optimistic & offline interactions locally.

## GPU surfaces

`Surface.ghtml` and `gizapp/surface.sources()` host games, model viewers, CAD and other interactive graphics.
Add these sources to the existing Assets graph and import `giz/surface.js` from the page's entry module. Pass the
graph's content-addressed Wasm URL to `Surface`. `sources(true)` also supplies `giz/inspector.js` for the Inspector.

| Responsibility | Single owner |
| --- | --- |
| Wasm loading and host calls | `runtime/wasm.mjs` |
| Browser canvas, device, input, audio and persistence | `app/components/src/surface.js` |
| Resource declarations, handles, access graph and packets | `gizlang/render` |
| Physical GPU objects, reservations, retired bytes and pipeline compilation | The surface's `SurfaceDevice` in a page; `gizlang/webgpu` `Device` in a window |
| A window, its input, its sounds and saves | `gizapp/play` over `gizlang/window` and `gizlang/audio` |
| Quads, atlas, mesh drawing, transforms and keyframe sampling | `gizlang/draw`, `gizlang/meshdraw`, `gizlang/geometry`, `gizlang/animation` |
| Vector rasterization, OpenType shaping, placement and cached glyph coverage | Existing `gizlang/graphics`; `Canvas.bitmap` and `Font.layout`/`Font.bitmap` feed the same texture atlas |
| glTF/GLB, native KTX2 and image mip conversion | `gizlang/gltf`, `gizlang/ktx` and `gizlang/image` |
| Public asset catalogs, assets giz ai makes, and pinned asset files (`giz assets`) | `gizlang/catalog` |
| Browser event capture and GPU durations | Surface recording controls; event numbers and the reader belong to `giz profile` |
| Game entities, component storage, fixed simulation and scenes | `gizgame` |
| Asset reachability, content names, recipes and manifests | `app/assets.giz` |

In a window, `gizapp/play` runs the same program as a native one: `play({initialize, frame, snapshot, restore, cues},
options)` opens a `gizlang/window`, opens the machine's GPU through `gizlang/webgpu` (wgpu-native: Vulkan, Metal,
Direct3D 12 or OpenGL). Each frame is drawn straight into the window's surface and shown at the display's next refresh,
which paces the loop; no frame is read back. Keys come by the web's `KeyboardEvent.code` and the pointer as pointer
events from 0 to 1, as a page sends them; F5 saves the snapshot in the application's folder and F9 loads it.
`giz run` and `giz build` put wgpu-native beside the program (`tools/cli/libraries.giz`, pinned by SHA-256 for Linux,
macOS and Windows on x86-64 and ARM64). A window needs a backend of `gizlang/window` (Wayland, X11, Win32, AppKit);
without one the program says so and ends. Sounds play where `gizlang/audio` has an output (Linux, Windows, macOS);
elsewhere the game is silent. A game's program is one line, `host(play, site)`: the Play gives the title, the help
text and the sounds its Game declares; the site gives the app name, the port, the theme color, the text of its assets
lock (`import {text as lock} from "./assets.lock"`, so the game runs from any folder) and a `room`. It plays in a window, or with `--web` (on its port, or `--port N`) serves the one game page (`gizapp/surface`
`serve`, `app/components/Game.ghtml`: the surface alone, over the whole window; a finger takes the whole screen) with `build/APP.wasm`, offline
after the first visit. The page starts the program at once and gives it each file as its download arrives, so the
program's own loading screen shows the progress. With `--shot PNG` it draws one picture with no window (`gizlang/webgpu` `offscreen`, `picture`)
after `--frames N` frames 1/60 s apart with `--keys` held (as a phone shows it with `--ratio R` and `--touch X,Y`): the same picture each time, which an agent or a test looks
at. Each game of `examples/games` is one `game.giz` whose `main` is that line, and a `giz init --template` project.

API selection is explicit: `webgpu`, `webgl2`, `webgl` or `2d`. The latter three expose their browser context through
`surface-ready` and `surface-render`; they do not translate the WebGPU packet or switch renderers automatically.
A direct view calls `invalidate()` for one redraw or opts into `continuous`. Wasm views use the same animation-frame
host, while their application code decides how time advances. Surface resize also sets the WebGL viewport.
The canvas keeps the screen's own pixels. Unless `dynamic-resolution="off"`, a looping surface gives its program a scale each frame (`HostFrame.scale`, between `min-scale`, 0.5 by default, and 1) and the program draws its 3D scene at that share of the surface, so text and controls stay sharp. The scale falls when frames run late although the frame's own work on the page's thread fits the target (the GPU is the load; a frame that is late for its code keeps its scale), and rises a step after a calm run. A game on a phone of more than 2 pixels in a CSS pixel starts its scene at 2 of them, and the pacing raises it while the frames keep time. Below a scale of 0.9, a game's scene reads half the directions of the ambient light. The pacing's target is `target-fps` when set (a game page: 60), else the display interval estimated from frame gaps, so a surface that is late from its first frame needs `target-fps`. `renderScale` reads the scale, and a profile records it as `surface.render.scale.percent`.

A looping surface whose own work for a frame does not fit one interval of the display draws every second frame: an
even half rate reads better than a rate that goes between the two, and heats a phone less. It draws each frame again
after its work is light for five seconds.

A packet names its list of passes (`Packet.order`). The host keeps each pass's commands under that name, of the last
two orders, and a later packet of the order carries only the commands that changed (`Pass.kept`); a page runs a
render pass's kept commands as one render bundle. A window's device follows the same rule (`gizlang/render` `Orders`).

A frame that fails (a fault of the program, with the call path it came from) shows in the surface's status and in the
console, and the frames go on: the status clears at the next frame that runs.

Wasm modules export `initialize(input: bytes): bytes`, `frame(input: bytes): bytes`, `snapshot(input: bytes): bytes`
and `restore(input: bytes): bytes`, and may export `cues(input: bytes): bytes`: the sounds a frame asks for, as
`[{"sound": NAME, "gain": G}]`, which the host plays from the `sounds` it was given (the `Surface` prop, a JSON object
of names and URLs; `gizapp/play`'s WAV files). Initialization receives dimensions, format, features and device limits. A frame
receives monotonic time, dimensions and a batch of input events and current keys/gamepads. Render results use the
single binary packet from `gizlang/render`; state results contain application-owned bytes. The current compiler
target is wasm64, and the build lowers the linked module to a 32-bit memory (`tools/cli/wasm32.giz`), so it runs in every browser, Safari included; a program whose memory needs more than 4 GiB does not build for the web.

`call(name, input)` returns owned result bytes at an operation boundary. `render(name, input)` submits a render result
through the same manager. `replace(url)` stages new declarations in that manager, transfers the CPU snapshot and
commits only after initialization succeeds. Pending GPU destruction stays in the physical reservation budget.
Schema or rate mismatches refuse state transfer. A failed frame reports `surface-error` and stops requesting frames;
the host does not silently discard a shader or retry an invalid packet.

`Resources` owns descriptors and the publication state; its references determine resource dependencies. `Graph`
orders render, compute and copy passes and checks declared accesses before packet publication. The host supports
explicit layouts, query sets, copies and mapping declared MAP_READ buffers through `SurfaceDevice.read`. Texture
reservations include mips, layers, samples and compressed blocks. The SDK owns the format table served to the host.
Uploads accept packed regular, BC, ETC2/EAC and ASTC blocks, with complete mip/layer initialization required before
sampling. `gizlang/ktx` reads native-format KTX2, including Zstandard and zlib payloads. Basis transcoding remains
unimplemented and is refused. `gizlang/image` builds bounded mip chains in premultiplied linear light or normal space.
Pass writes declare complete output content; partial updates must load existing initialized content. A compute
buffer may be both read and written, with its earlier contents initialized. Texture feedback in a pass is refused.

`Atlas.text` uses the existing OpenType shaper and glyph coverage cache. It packs each glyph as a signed distance field of
one reference size (64 pixels, 4 pixels of spread), and its quads draw at the requested size with `sdf` 1: the fragment
shader smooths the edge one screen pixel wide, so text stays sharp at any scale. The quads need a linear sampler
(`Batch2D` with `nearest` false). It does not decode or shape fonts again. `Batch2D.update` invalidates changed atlas
pixels through the resource owner so the next packet uploads them. MSDF is not implemented.

`Resources.transaction` rolls declaration edits back on a failure without reusing an abandoned handle's identity.
`Graph.transaction` also rolls back uploads and passes. Publication and device recovery cannot occur within these
transactions. A packet leaves out an upload of the bytes a buffer already holds from an earlier upload (until a pass
writes that buffer), so static instances and unchanged uniforms cost no bytes a frame. Mesh geometry is uploaded once;
materials reference its buffers and do not release them. The asset
owner releases shared geometry after closing its users. Model replacement preserves the previous asset on a CPU
conversion or declaration failure. This is separate from GPU submission acknowledgement and device recovery.

A mesh's morph targets and its skin bend it where it is drawn, with the same Resources and Graph as static meshes; a
mesh with morph targets and no skin is a rig of one joint at rest (`Mesh.face` sets its weights).
A `Mesh` made with a rigging holds each vertex's four normalized joint influences once,
and its vertex stage, and its shadow's, bends each instance by that instance's joint matrices (`Mesh.pose`), so the
characters of one rig are instances of one mesh and one draw. glTF packing, mesh-space skin palettes and derived node
poses belong to the format SDK. Existing keyframe sampling remains their one interpolation implementation. A morphed
or skinned mesh skips static-bound culling; animated bounds and tighter visibility need separate extraction.

`gizlang/meshdraw.Stage` draws a 3D scene frame by frame: named models declared once, each part one instanced draw of
the frame's `put` or `place` calls, under one sun with a 3x3-filtered shadow map (`ShadowMap`, a depth pass per casting
mesh), up to eight point lights nearest the camera's target, and exponential-squared fog toward the sky color, which
is also the clear color; an environment with a `zenith` color draws a sky instead (a gradient from the horizon and a
sun disc), and surfaces reflect that gradient along their mirror direction (Schlick Fresnel, less when rough). Meshes
and the sky draw linear radiance into a `Post`'s HDR targets (`rgba16float`, with depth); its
`present` resolves the frame against its history (temporal antialiasing: the camera that `jittered` gives moves by a
sub-pixel Halton step each frame, and each pixel reprojects through its depth, clamped to its neighborhood), adds a
bloom chain (a soft bright-pass, then dual-filter levels down and added back up) and one composite of
Unreal's grade and film curve and sRGB encoding onto the surface. It is the one path of every 3D frame: the Stage, the
viewer and Collect use it, and `radiance` turns an authored sky or fog color into the radiance that shows as that
color. `draw` returns its last pass for a 2D overlay. `add` declares one geometry and material with
its `Maps` (color, metal-roughness, normal, occlusion and emissive image files); `model` declares the parts that
`gizlang/gltf.model` reads from a glTF or GLB file (its scene's triangles with each node's transform applied, their
materials and maps), with `far` distances from which each part draws a simplified level of a quarter of the triangles
of the one before, and `bounds` gives a model's size, to scale it to meters. `gizlang/gltf.rig` reads a skinned,
animated model: `model` declares its parts (one instance), and `pose` draws it bent by `Rig.palettes`, the joint
matrices of a moment of a looping clip. A `Texture` is decoded mip levels:
`gizlang/image` `texture` reads a KTX2 file as it is and decodes any other picture with its mipmaps (`textures` decodes
a batch on the process's threads, as `gizlang/gltf` does for a scene's maps), and
`uploadTexture` is the one upload of a map. A Stage uploads a texture once per name, so a model's parts share their
images. A `Sight` is a frame's camera and `Lighting` (`sky`, `fog`, `lights`) on the GPU, set once a frame, with a `ShadowMap`; a `Mesh` takes its sight
at construction, and a frame that places its instances as the last one did sends none of them again. Its generators make unit geometry: `box`, `sphere`, `plane`, `cylinder` (a cone with top 0),
`heightfield` (with texture coordinates that repeat a tiled material), and `faceted` for flat-shaded low-poly art.
`ground` declares a terrain of three material layers (sand, grass, rock) that its `Ground` rules blend per pixel by
height and slope, with no seams between materials. `simplify` collapses edges by their quadric error toward a triangle
count for a far level of detail, with open edges and UV seams held.
`gizlang/draw.Canvas2D` draws one frame's 2D sprites and glowing dot-matrix text in logical units, letterboxed, with
a camera shake. Its `camera` and per-layer `parallax` (1 moves with the world, 0 stays fixed) place sprites and `tiles`.
Its `pointLight`, `wall` and `box` make point lights with hard shadows, which a `Lights2D` pass of the render graph
multiplies over the scene drawn before it. `picture`, `inside`, `glow`, `disc` and `ring` draw atlas images in code.

`Profiler.ghtml` supplies shared capture controls for games, CAD views and model viewers. It selects the surface in
the same `main`, or a surface ID through its `target` prop. `startProfile({gpu:false,maximum:16777216})` begins a
bounded event capture; `stopProfile()` returns its bytes. Save them as `surface.profile` and use the ordinary
`bin/gizlang profile explain surface.profile`. There is no browser-specific profile reader or viewer.

Elapsed spans include waits; they are not sampled CPU time. The file records no CPU samples or hardware counters.
For GPU capture, the device must enable `timestamp-query`, and Wasm frames must pass their input's `measureGPU`
flag to `Graph.packet(resources, measureGPU)`. Query sets, resolve buffers and map buffers use the same resource
owner and budget as rendering. The surface reads their results before another measured frame. Readback affects
frame pacing, so this mode is for pass timings rather than an uninstrumented FPS claim. Device durations appear
as `webgpu.duration.ns:PASS` counters; no CPU-to-GPU clock alignment is invented. A disconnected surface emits
`surface-profile` with the finished bytes. The frame event reports `elapsedMs`, `waitMs` (the part of it spent waiting for
the device's answers: the validation of the frame's commands and a timing readback), declared live GPU bytes and any
GPU pass durations. Browser and physical-device accuracy still require execution verification.

Collect (`examples/games/collect`), Nebula Drift (`examples/games/nebula`), Skyshard (`examples/games/skyshard`) and
Emberwood (`examples/games/emberwood`) use this host with a game World. Model viewer (`examples/apps/viewer`)
uses it without importing `@giz/game`. Neither creates another server, loader, asset graph or browser runtime.

## Offline apps

One call makes an app installable and usable offline: `Web.offline(shell, name, theme, icon)`. It
gives a web manifest, an icon (the first letter of the name when no icon is given), and a service
worker that `Web.listen` writes from the finished shell.

- When the worker installs, it keeps eager content-named assets and the start page. Lazy resources, pictures and
  optional enhancements are cached after use. A resource required for complete offline use must be eager or used first.
- Pages go to the network first. The worker keeps only HTML explicitly marked public, and never private or
  no-store HTML. A response that cannot be kept removes an earlier copy at its address.
- Actions go to the server. Offline, a form says so, and keeps what was typed. A Wasm client
  (`Web.client`) still answers its own actions.
- The kernel marks the html `data-offline` (a note at the bottom of the screen), and fetches the page
  again when the connection comes back.
- A new shell version is a new worker. It waits for the old worker's clients to close before activation drops old
  caches. An offline page reads only its active version's cache. First installation controls the page on its next load.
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

Atlas (`examples/apps/atlas`) is the complete app on GizApp: pages, live reads, an Action of its own, sign-in and
per-deal grants through the Gate. `tests/app/run.giz` drives it end to end as a built server.

## Terminal and window apps

`@giz/app/host` serves the app on a Unix socket of the run and starts its front end. The app does not know its front end;
the program's `main` joins the two.

```gizlang
import * as Host from "@giz/app/host";
import * as Tui from "@giz/app/tui";
import * as Pages from "@giz/app/pages";
import * as Local from "@giz/db/app";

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

The GizStack workspace (`giz desk --terminal`), GizBrowser (`browser/app/`) and `giz ai` use these front ends.
