---
description: "Repository package boundaries, dependency direction, module visibility rules, and code ownership."
---
# Repository Structure and Package Boundaries

The Gizlang monorepo is organized into strictly layered packages defined in `structure/packages` and enforced on every check by `bin/gizlang structure` ([Tools internals](tools.md)). Every `.giz` and `.ghtml` source file belongs to exactly one package by longest path prefix match.

## Structural Enforcement Rules

`bin/gizlang structure` verifies nine invariants across the checkout without compiling whole programs:

| Rule | Invariant Enforced | Configuration Source |
| --- | --- | --- |
| `reverse` | A package may import only packages listed in its `depends` clause | `structure/packages` |
| `private` | Cross-package imports may target only modules matching the target package's `public` globs (or white-box `mirrors`) | `structure/packages` |
| `layer` | Files in a package's `layer` list may never reach files in its `never` list through any transitive import chain | `structure/packages` |
| `cycle` | Package-level cycles, cross-package file cycles, and intra-package file cycles are forbidden | `structure/packages` |
| `concept` | Shared platform types and constructors may be declared or called only in their designated owner module | `structure/concepts` |
| `legacy` | Retired syntax and API forms listed in `structure/legacy` may never be introduced | `structure/legacy` |
| `duplicate` | Functions (3+ statements) and string literal tables (6+ items) may not be duplicated across or within packages | Token SHA-256 digest |
| `long` | A production function has at most 150 statements (each `;` and each control keyword counts) | Token count |
| `script` | A script of another language (`.py`, `.sh`, `.bash`, `.ipynb`, `.pl`, `.rb`) may exist only as a declared source of its package: the Python a Gizlang engine runs, an installer, a file another system's format sets. A tool is a Gizlang program | `structure/packages` `sources` |
| `data` & `unowned` | Test corpora under `tests/` and `bench/` must be pinned in `tests/data.lock`, and every path must match an `structure/owners` entry | `tests/data.lock`, `structure/owners` |

## Packages and Public Interfaces

The table below is generated and verified by `bin/gizlang structure --doc` from `structure/packages` and `structure/owners`.

<!-- structure:packages -->

| Package | Paths | Contents | Owner | May import | Public modules |
| --- | --- | --- | --- | --- | --- |
| `compiler` | `compiler/` | The compiler's core: lexer, parser, checker, code generation, outline, graph and meaning hashes | @gizai/compiler | none | `compiler/layout.giz`, `compiler/tokens.giz`, `compiler/libraries.giz` |
| `compiler-driver` | `compiler/driver/` | The compiler's driver on its core: entry, tool protocol, edit transactions, resident check, explain, inspection | @gizai/compiler | `compiler` | none |
| `runtime` | `runtime/`, `bin/`, `bootstrap/` | The runtime in C and in Gizlang (runtime/package.json): memory, tasks, system calls, the compiler driver; the Gizlang C library of static Linux programs | @gizai/runtime | `sdk` | none |
| `sdk` | `sdk/` | The standard library core (`gizlang/*`): language values, text, collections, system, tasks, time, JSON, crypto, compression, regex, locale, linear algebra, statistics | @gizai/sdk; `sdk/net/`: @gizai/net; `sdk/sql/`: @gizai/data | none | `sdk/core/*.giz`, `sdk/graphics/*.giz`, `sdk/wayland/*.giz`, `sdk/main.giz` |
| `sdk-format` | `sdk/format/` | File formats of the standard library: CSV, HTML, Jinja templates, PDF, images, protobuf, journal, erasure codes, MP4, safetensors, GGUF | @gizai/sdk | `sdk` | `sdk/format/*.giz` |
| `hw` | `hw/` | GizHW (`gizhw`), hardware: the machine (CPU, caches, memory nodes), devices and their readings, GPUs and GPU kernels, the GPUs' video codecs | @gizai/hardware | `sdk-format`, `sdk` | `hw/*.giz` |
| `sdk-net` | `sdk/net/` | Network protocols and services of the standard library: HTTP 1-3, TLS, gRPC, mesh, gateway, ACME, metrics, the model hub client, workers | @gizai/net | `sdk-format`, `sdk` | `sdk/net/*.giz` |
| `sdk-media` | `sdk/media/`, `sdk/window/` | Devices and windows of the standard library: sound, cameras, media playback, and desktop windows on Wayland, X11, Win32 and AppKit | @gizai/sdk | `sdk-net`, `sdk-format`, `sdk` | `sdk/media/*.giz`, `sdk/window/*.giz` |
| `sdk-sql` | `sdk/sql/` | The one SQL connection API of the standard library (`gizlang/sql`) and its drivers: PostgreSQL, SQLite, and ODBC on giz | @gizai/data | `sdk-net`, `sdk` | `sdk/sql/*.giz` |
| `ai-core` | `ai/tensor/`, `ai/tile/`, `ai/netops/`, `ai/video/decode.giz`, `ai/video/frames.giz`, `ai/video/wav.giz`, `ai/parts/store.giz`, `ai/parts/stack.giz`, `ai/parts/cache.giz`, `ai/parts/clip.giz`, `ai/quant.giz`, `ai/weights.giz`, `ai/lora.giz`, `ai/tokenizer.giz` | GizAI's lean GPU compute core: tensors, Tile kernels, network operations, quantization, weights, LoRA, tokenizer, video frames, and core model stack | @gizai/ai | `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/lora.giz`, `ai/quant.giz`, `ai/tokenizer.giz`, `ai/weights.giz`, `ai/tensor/core.giz`, `ai/tensor/lazy.giz`, `ai/tensor/linalg.giz`, `ai/tensor/stats.giz`, `ai/video/decode.giz`, `ai/video/frames.giz`, `ai/video/wav.giz` |
| `ai-ml` | `ai/ml/`, `ai/onnx/`, `ai/nn.giz`, `ai/grad.giz`, `ai/dist.giz` | GizAI's classical ML, ONNX/TFLite runtime, autograd, neural modules, and distributed training primitives | @gizai/ai | `ai-core`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/dist.giz`, `ai/grad.giz`, `ai/nn.giz`, `ai/ml/*.giz`, `ai/onnx/decode.giz`, `ai/onnx/encode.giz`, `ai/onnx/model.giz` |
| `ai-llm` | `ai/llm/`, `ai/serve.giz`, `ai/host.giz`, `ai/chat.giz`, `ai/models/qwen/chat.giz` | GizAI's LLMs: shapes and recipes, weights and engines, sampling, KV caches, chat, serving, host routing, and the text parts of other models | @gizai/ai | `ai-core`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/llm/convert.giz`, `ai/llm/engine.giz`, `ai/llm/kvformat.giz`, `ai/llm/model.giz`, `ai/llm/plan.giz`, `ai/llm/state.giz`, `ai/llm/encoders.giz`, `ai/llm/sample.giz`, `ai/serve.giz`, `ai/host.giz`, `ai/chat.giz`, `ai/models/qwen/chat.giz` |
| `ai-train` | `ai/llm/corpus.giz`, `ai/llm/learn.giz`, `ai/llm/score.giz`, `ai/written/` | GizAI's LLM pretraining, Parquet corpus packing, held-out scoring, and written-memory fact editing | @gizai/ai | `ai-llm`, `ai-ml`, `ai-core`, `model`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/llm/corpus.giz`, `ai/llm/learn.giz`, `ai/llm/score.giz`, `ai/written/*.giz` |
| `ai-agent` | `ai/agent.giz`, `ai/agent/` | Agent turns, tools and connections | @gizai/ai | `sdk-net`, `sdk-format`, `sdk` | `ai/agent.giz`, `ai/agent/research.giz`, `ai/agent/connections.giz`, `ai/agent/code.giz`, `ai/agent/coding.giz`, `ai/agent/mcp.giz`, `ai/agent/a2a.giz` |
| `ai-account` | `ai/account.giz` | The provider accounts of one owner, kept in the owner's own store (gizmodel): the agent itself needs no store | @gizai/ai | `ai-agent`, `model`, `sdk-net`, `sdk-format`, `sdk` | `ai/account.giz` |
| `ai` | `ai/parts/tune.giz`, `ai/render/`, `ai/video/interpolate.giz`, `ai/video/enhance.giz`, `ai/video/aac.giz`, `ai/` | GizAI (`gizai`) on its core and LLM units: models, tasks, video enhancement, 3D Gaussian rendering, and serving | @gizai/ai | `ai-agent`, `ai-train`, `ai-llm`, `ai-ml`, `ai-core`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/*.giz`, `ai/parts/tune.giz`, `ai/render/gaussians.giz`, `ai/models/resplat/model.giz`, `ai/models/pi3/model.giz`, `ai/models/depthanything/cameras.giz`, `ai/models/soma.giz`, `ai/models/ardy/model.giz`, `ai/models/ardy/text.giz`, `ai/models/motionbricks/model.giz`, `ai/models/zonos/model.giz`, `ai/models/nemotron/model.giz`, `ai/models/resplat/family.giz`, `ai/models/resplat/experiment.giz`, `ai/models/resplat/place.giz`, `ai/tasks/image.giz`, `ai/tasks/enhance.giz`, `ai/tasks/program.giz`, `ai/tasks/video.giz`, `ai/tasks/transcription.giz`, `ai/tasks/object.giz`, `ai/tasks/cutout.giz`, `ai/tasks/upscale.giz`, `ai/tasks/motion.giz`, `ai/tasks/face.giz`, `ai/tasks/dialogue.giz`, `ai/tasks/speech.giz`, `ai/world/world.giz`, `ai/world/scene.giz` |
| `vm` | `vm/` | The VM for JavaScript, TypeScript and Python: values, objects, GC, bytecode, interpreter, both realms | @gizai/vm | `sdk-sql`, `sdk-net`, `sdk` | `vm/main.giz`, `vm/wasm.giz`, `vm/wasmsimd.giz`, `vm/host.giz`, `vm/node/resolution.giz`, `vm/jsparse.giz`, `vm/ast.giz` |
| `vm-lua` | `vm/lua.giz` | Lua 5.1 to embed (`gizvm/lua`): a parser and an interpreter on the SDK only, so GizDB's KV scripts do not link the VM | @gizai/vm | `sdk` | `vm/lua.giz` |
| `cli` | `tools/cli/` | The command line (`gizlang`) and its package commands | @gizai/tools | `release`, `sdk-net`, `sdk-format`, `sdk`, `compiler` | `tools/cli/ar.giz`, `tools/cli/bare.giz`, `tools/cli/libraries.giz`, `tools/cli/repository.giz`, `tools/cli/files.giz`, `tools/cli/layout.giz`, `tools/cli/commands.giz`, `tools/cli/settings.giz`, `tools/cli/format.giz`, `tools/cli/slots.giz`, `tools/cli/compile.giz`, `tools/cli/sources.giz`, `tools/cli/buildstore.giz`, `tools/cli/toolchain.giz`, `tools/cli/unitlibs.giz`, `tools/cli/inputs.giz`, `tools/cli/python.giz`, `tools/cli/functions.giz`, `tools/cli/scriptinput.giz`, `tools/cli/nodelib.giz`, `tools/cli/build.giz`, `tools/cli/packages.giz`, `tools/cli/doc.giz`, `tools/cli/ci.giz`, `tools/cli/split.giz`, `tools/cli/ghtml.giz`, `tools/cli/bundle.giz`, `tools/cli/bench.giz`, `tools/cli/cloud.giz`, `tools/cli/init.giz`, `tools/cli/licenses.giz`, `tools/cli/machine.giz`, `tools/cli/frames.giz`, `tools/cli/main.giz` |
| `release` | `tools/distribution/release.giz`, `tools/distribution/native.giz`, `tools/distribution/install.giz`, `tools/distribution/targets.giz`, `tools/distribution/license.giz`, `tools/distribution/channels/channels.giz`, `tools/distribution/access.giz`, `tools/distribution/packages.giz`, `tools/distribution/changes.giz`, `tools/distribution/components.giz`, `tools/distribution/workspace.giz` | Release and package formats: identities, targets, licenses, channels, Mach-O, the archive, the signed envelope, the preview access token, the installed release and its parts, and the package registry's rules. The CLI reads them, distribution writes them, the site shows and serves them | @gizai/release | `sdk-net`, `sdk`, `compiler` | `tools/distribution/release.giz`, `tools/distribution/native.giz`, `tools/distribution/install.giz`, `tools/distribution/targets.giz`, `tools/distribution/license.giz`, `tools/distribution/channels/channels.giz`, `tools/distribution/access.giz`, `tools/distribution/packages.giz`, `tools/distribution/changes.giz`, `tools/distribution/components.giz`, `tools/distribution/workspace.giz` |
| `distribution` | `tools/distribution/build.giz`, `tools/distribution/builder.giz`, `tools/distribution/launcher.giz`, `tools/distribution/publication.giz`, `tools/distribution/reference.giz`, `tools/distribution/installer.giz`, `tools/distribution/channels/packages.giz` | Release builds, installers, publication | @gizai/release | `release`, `cli`, `sdk-net`, `sdk` | `tools/distribution/build.giz`, `tools/distribution/builder.giz`, `tools/distribution/publication.giz` |
| `assets-tool` | `tools/assets/` | `giz assets`, an app's pinned asset files and the tools that make, convert and look at them (a model as the game's engine draws it), as a program of its own | @gizai/tools | `cli`, `app-host`, `app-surface`, `game`, `ai-agent`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | none |
| `compute` | `compute/` | GizCompute (`gizcompute`): virtualization (KVM/VMM, containers, shared GPU bridge) and unified 60 FPS remote display, streaming, relay, and AI computer-use MCP | @gizai/runtime | `hw`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | `compute/*.giz`, `compute/vmm/*.giz`, `compute/remote/*.giz` |
| `vm-tool` | `tools/vm/` | `giz vm`, unified virtual machine, microVM, and container manager, as a program of its own | @gizai/runtime | `compute`, `cli`, `hw`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | none |
| `remote-tool` | `tools/remote/` | `giz remote`, unified single-port remote desktop, virtualization console, relay, and AI MCP server, as a program of its own | @gizai/runtime | `compute`, `cli`, `hw`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | none |
| `games-tool` | `tools/games/` | `giz games`, a cluster of game servers behind one gateway, and a game's page measured in a browser, as a program of its own | @gizai/tools | `cli`, `tools`, `game`, `sdk-net`, `sdk` | `tools/games/cluster.giz`, `tools/games/measure.giz`, `tools/games/flicker.giz` |
| `tools` | `tools/` | Developer tools: language server, REPL, codec, patch queue, test harness, hooks | @gizai/tools; `tools/cli/`: @gizai/tools; `tools/distribution/`: @gizai/release; `tools/vm/`: @gizai/runtime; `tools/remote/`: @gizai/runtime | `release`, `cli`, `ai`, `ai-train`, `ai-agent`, `ai-llm`, `ai-ml`, `ai-core`, `vm`, `hw`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk`, `compiler`, `fs` | `tools/harness.giz`, `tools/perf/format.giz`, `tools/conformance/wast.giz`, `tools/duckdb.giz`, `tools/odbc.giz`, `tools/fs/fixture.giz`, `tools/gizdb-node.giz`, `tools/browser/cdp.giz`, `tools/npm/resolve.giz`, `tools/npm/store.giz`, `tools/npm/cache.giz`, `tools/ai/registry.giz`, `tools/ai/train.giz` |
| `fs` | `fs/` | GizFS (`gizfs`): the global storage: disk I/O, codecs, consensus, file and object access | @gizai/storage | `sdk-net`, `sdk-format`, `sdk` | `fs/disk.giz`, `fs/bucket.giz`, `fs/fs.giz`, `fs/codec.giz`, `fs/ordered.giz`, `fs/raft.giz`, `fs/cli.giz`, `fs/object.giz`, `fs/volume.giz`, `fs/node.giz`, `fs/s3.giz` |
| `model` | `model/` | GizModel (`gizmodel`): the application data layer on gizlang/sql: record shapes, typed queries, sources, policies, live feeds, search, and the SQL tree with its dialects | @gizai/data | `fs`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `model/*.giz`, `model/core/*.giz`, `model/sql/*.giz`, `model/sql/types/*.giz`, `model/sql/catalog/*.giz` |
| `db` | `db/` | GizDB (`gizdb`): the engine: storage, SQL execution, protocols and the embedded database | @gizai/database; `db/ml/`: @gizai/ai | `model`, `fs`, `vm-lua`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `db/main.giz`, `db/rank.giz`, `db/access.giz`, `db/workbench.giz`, `db/migrate.giz`, `db/core/vector.giz`, `db/server/server.giz`, `db/local.giz`, `db/pg/cluster.giz`, `db/sql/source.giz`, `db/kv/local.giz`, `db/kv/state.giz` |
| `db-ml` | `db/ml/`, `db/pg/main.giz` | PostgresML in GizDB (`CREATE EXTENSION pgml`: training, embedding, generation in SQL) on gizai, and the `gizdb` program that links it | @gizai/ai | `db`, `model`, `fs`, `ai-llm`, `ai-ml`, `ai-core`, `hw`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `db/ml/pgml.giz`, `db/ml/embed.giz` |
| `db-app` | `db/app.giz` | A GizApp app's records in a GizDB folder that the app's own process serves (`gizdb/app`): the one unit that knows both | @gizai/database | `db`, `app`, `model`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `db/app.giz` |
| `app-client` | `app/client/`, `app/protocol.giz`, `app/sys/dom.giz`, `app/kernel/elements.js` | GizApp's page client: the one kernel of a page and its protocol with the server, for the web and for GizBrowser, which hosts it natively. An internal build unit of gizapp. | @gizai/apps | `sdk-net`, `sdk-format`, `sdk` | `app/protocol.giz`, `app/client/kernel.giz`, `app/client/page.giz`, `app/client/.script` |
| `app` | `app/` | GizApp (`gizapp`): typed pages, actions and live views, served on the web or run on a terminal or in a window. No product code. | @gizai/apps | `app-client`, `compute`, `model`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `app/main.giz`, `app/server.giz`, `app/state.giz`, `app/pages.giz`, `app/table.giz`, `app/jobs.giz`, `app/presence.giz`, `app/outbox.giz`, `app/files.giz`, `app/region.giz`, `app/chatui.giz`, `app/visual.giz`, `app/view.giz`, `app/auth/main.giz`, `app/section.giz`, `app/components/Surface.ghtml`, `app/components/Game.ghtml`, `app/components/Inspector.ghtml`, `app/components/Profiler.ghtml`, `app/components/Arcade.ghtml` |
| `game` | `game/` | Games: archetype and field-column storage, entity identity, fixed steps, systems, scenes, editor transactions, the Game and its view, online worlds, talk rooms and their minds | @gizai/apps | `ai-agent`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | `game/*.giz` |
| `app-surface` | `app/surface.giz`, `app/netplay.giz` | Surface programs in a page of GizApp (Canvas2D, WebGPU, WebGL) and the players of a networked game on its server: the one unit of gizapp that knows gizgame. An internal build unit of gizapp. | @gizai/apps | `app`, `app-client`, `game`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `app/surface.giz`, `app/netplay.giz` |
| `app-host` | `app/host.giz`, `app/tui.giz`, `app/window.giz`, `app/play.giz`, `app/arcade.giz` | GizApp's terminal and window front ends on its application host and GizBrowser, and surface programs in a window. An internal build unit of gizapp. | @gizai/apps | `browser`, `app`, `app-client`, `app-surface`, `game`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | `app/host.giz`, `app/tui.giz`, `app/window.giz`, `app/play.giz`, `app/arcade.giz` |
| `game-host` | `game/host/` | Universal data-driven game host and studio runtime: plays any world.json by genre with pure-data catalogs and cluster arcade server | @gizai/apps | `app-host`, `app-surface`, `game`, `ai-agent`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | none |
| `browser` | `browser/` | GizBrowser (`gizbrowser`): the browser engine. HTML, CSS, style, layout and paint to pixels, with no operating system call of its own | @gizai/browser; `browser/app/`: @gizai/apps | `vm`, `app-client`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | `browser/*.giz` |
| `browser-app` | `browser/app/` | GizBrowser, the desktop web browser: a window of tabs on the engine (gizapp/window), its own pages a GizApp app | @gizai/apps | `app-host`, `app`, `browser`, `db-app`, `model`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | none |
| `desk-tools` | `desk/feature.giz`, `desk/places.giz`, `desk/hosts.giz`, `desk/computers.giz`, `desk/drive/` | GizDesk's tool contracts, Drive, conversation folders, and computers | @gizai/desk | `app`, `compute`, `db`, `model`, `fs`, `ai-agent`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `desk/feature.giz`, `desk/places.giz`, `desk/hosts.giz`, `desk/computers.giz`, `desk/drive/*.giz`, `desk/drive/view.ghtml` |
| `desk` | `desk/` | GizDesk (`gizdesk`): the open-source agent workspace, durable runs, actions, connections and standalone app | @gizai/desk | `desk-tools`, `app-host`, `app`, `compute`, `db`, `ai-account`, `db-app`, `model`, `ai`, `ai-agent`, `ai-llm`, `ai-ml`, `ai-core`, `hw`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `desk/model.giz`, `desk/recall.giz`, `desk/studio.giz`, `desk/actions.giz`, `desk/agent.giz`, `desk/execution.giz`, `desk/media.giz`, `desk/runs.giz`, `desk/triggers.giz`, `desk/site.giz`, `desk/ml.giz`, `desk/character.giz`, `desk/data.giz`, `desk/remote.giz`, `desk/notices.giz`, `desk/push.giz`, `desk/surfaces.giz`, `desk/pages/(desk)/computers.ghtml`, `desk/pages/(desk)/_layout.ghtml`, `desk/pages/(desk)/index.ghtml`, `desk/components/*.ghtml` |
| `tests` | `tests/` | The specification: golden cases, test files and scenario suites | @gizai/maintainers | every package | `tests/db/stored.giz`, `tests/app/pages/.routes`, `tests/app/i18n/pages/.routes` |
| `bench` | `bench/` | Benchmarks against other languages and systems | @gizai/maintainers | every package | none |
| `examples` | `examples/` | Programs that must build and run | @gizai/docs | every package | none |

<!-- /structure:packages -->

## Dependency Direction

Packages form a strict directed acyclic graph (DAG) from the compiler and core SDK at the bottom to `app`, `desk`, `tests`, `bench`, and `examples` at the top:

<!-- structure:direction -->

```
compiler -> (nothing)
compiler-driver -> compiler
runtime -> sdk
sdk -> (nothing)
sdk-format -> sdk
hw -> sdk-format, sdk
sdk-net -> sdk-format, sdk
sdk-media -> sdk-net, sdk-format, sdk
sdk-sql -> sdk-net, sdk
ai-core -> hw, sdk-net, sdk-format, sdk
ai-ml -> ai-core, hw, sdk-net, sdk-format, sdk
ai-llm -> ai-core, hw, sdk-net, sdk-format, sdk
ai-train -> ai-llm, ai-ml, ai-core, model, hw, sdk-net, sdk-format, sdk
ai-agent -> sdk-net, sdk-format, sdk
ai-account -> ai-agent, model, sdk-net, sdk-format, sdk
ai -> ai-agent, ai-train, ai-llm, ai-ml, ai-core, hw, sdk-net, sdk-format, sdk
vm -> sdk-sql, sdk-net, sdk
vm-lua -> sdk
cli -> release, sdk-net, sdk-format, sdk, compiler
release -> sdk-net, sdk, compiler
distribution -> release, cli, sdk-net, sdk
assets-tool -> cli, app-host, app-surface, game, ai-agent, sdk-media, sdk-net, sdk-format, sdk
compute -> hw, sdk-media, sdk-net, sdk-format, sdk
vm-tool -> compute, cli, hw, sdk-media, sdk-net, sdk-format, sdk
remote-tool -> compute, cli, hw, sdk-media, sdk-net, sdk-format, sdk
games-tool -> cli, tools, game, sdk-net, sdk
tools -> release, cli, ai, ai-train, ai-agent, ai-llm, ai-ml, ai-core, vm, hw, sdk-media, sdk-sql, sdk-net, sdk-format, sdk, compiler, fs
fs -> sdk-net, sdk-format, sdk
model -> fs, sdk-sql, sdk-net, sdk-format, sdk
db -> model, fs, vm-lua, sdk-sql, sdk-net, sdk-format, sdk
db-ml -> db, model, fs, ai-llm, ai-ml, ai-core, hw, sdk-sql, sdk-net, sdk-format, sdk
db-app -> db, app, model, sdk-sql, sdk-net, sdk-format, sdk
app-client -> sdk-net, sdk-format, sdk
app -> app-client, compute, model, sdk-sql, sdk-net, sdk-format, sdk
game -> ai-agent, sdk-media, sdk-net, sdk-format, sdk
app-surface -> app, app-client, game, sdk-media, sdk-sql, sdk-net, sdk-format, sdk
app-host -> browser, app, app-client, app-surface, game, sdk-media, sdk-net, sdk-format, sdk
game-host -> app-host, app-surface, game, ai-agent, sdk-media, sdk-net, sdk-format, sdk
browser -> vm, app-client, sdk-media, sdk-net, sdk-format, sdk
browser-app -> app-host, app, browser, db-app, model, sdk-media, sdk-sql, sdk-net, sdk-format, sdk
desk-tools -> app, compute, db, model, fs, ai-agent, sdk-sql, sdk-net, sdk-format, sdk
desk -> desk-tools, app-host, app, compute, db, ai-account, db-app, model, ai, ai-agent, ai-llm, ai-ml, ai-core, hw, sdk-sql, sdk-net, sdk-format, sdk
tests -> every package (public modules; a mirrored package in full)
bench -> every package (public modules; a mirrored package in full)
examples -> every package (public modules; a mirrored package in full)
```

<!-- /structure:direction -->

## Code Ownership

Each path prefix in the repository is stewarded by the team listed in `structure/owners`:

<!-- structure:owners -->

| Path | Owner |
| --- | --- |
| `.` | @gizai/maintainers |
| `compiler/` | @gizai/compiler |
| `runtime/` | @gizai/runtime |
| `bin/` | @gizai/runtime |
| `bootstrap/` | @gizai/compiler |
| `sdk/` | @gizai/sdk |
| `sdk/net/` | @gizai/net |
| `sdk/sql/` | @gizai/data |
| `hw/` | @gizai/hardware |
| `ai/` | @gizai/ai |
| `vm/` | @gizai/vm |
| `tools/` | @gizai/tools |
| `tools/cli/` | @gizai/tools |
| `tools/distribution/` | @gizai/release |
| `fs/` | @gizai/storage |
| `model/` | @gizai/data |
| `db/` | @gizai/database |
| `db/ml/` | @gizai/ai |
| `app/` | @gizai/apps |
| `game/` | @gizai/apps |
| `compute/` | @gizai/runtime |
| `tools/vm/` | @gizai/runtime |
| `tools/remote/` | @gizai/runtime |
| `browser/` | @gizai/browser |
| `browser/app/` | @gizai/apps |
| `desk/` | @gizai/desk |
| `docs/` | @gizai/docs |
| `structure/` | @gizai/maintainers |
| `tests/` | @gizai/maintainers |
| `bench/` | @gizai/maintainers |
| `examples/` | @gizai/docs |

<!-- /structure:owners -->
