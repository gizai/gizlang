---
description: "Repository package boundaries, dependency direction, module visibility rules, and code ownership."
---
# Repository Structure and Package Boundaries

The Vok monorepo is organized into strictly layered packages defined in `structure/packages` and enforced on every check by `bin/vok structure` ([Tools internals](tools.md)). Every `.vok` and `.vhtml` source file belongs to exactly one package by longest path prefix match.

## Structural Enforcement Rules

`bin/vok structure` verifies nine invariants across the checkout without compiling whole programs:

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
| `script` | A script of another language (`.py`, `.sh`, `.bash`, `.ipynb`, `.pl`, `.rb`) may exist only as a declared source of its package: the Python a Vok engine runs, an installer, a file another system's format sets. A tool is a Vok program | `structure/packages` `sources` |
| `data` & `unowned` | Test corpora under `tests/` and `bench/` must be pinned in `tests/data.lock`, and every path must match an `structure/owners` entry | `tests/data.lock`, `structure/owners` |

## Packages and Public Interfaces

The table below is generated and verified by `bin/vok structure --doc` from `structure/packages` and `structure/owners`.

<!-- structure:packages -->

| Package | Paths | Contents | Owner | May import | Public modules |
| --- | --- | --- | --- | --- | --- |
| `compiler` | `compiler/` | The compiler's core: lexer, parser, checker, code generation, outline, graph and meaning hashes | @vok-sh/compiler | none | `compiler/layout.vok`, `compiler/tokens.vok`, `compiler/libraries.vok` |
| `compiler-driver` | `compiler/driver/` | The compiler's driver on its core: entry, tool protocol, edit transactions, resident check, explain, inspection | @vok-sh/compiler | `compiler` | none |
| `runtime` | `runtime/`, `bin/`, `bootstrap/` | The runtime in C and in Vok (runtime/package.json): memory, tasks, system calls, the compiler driver; the Vok C library of static Linux programs | @vok-sh/runtime | `sdk` | none |
| `sdk` | `sdk/` | The standard library core (`vok/*`): language values, text, collections, system, tasks, time, JSON, crypto, compression, regex, locale, linear algebra, statistics | @vok-sh/sdk; `sdk/net/`: @vok-sh/net; `sdk/sql/`: @vok-sh/data | none | `sdk/core/*.vok`, `sdk/graphics/*.vok`, `sdk/wayland/*.vok`, `sdk/main.vok` |
| `sdk-format` | `sdk/format/` | File formats of the standard library: CSV, HTML, Jinja templates, NumPy arrays, PDF, images, protobuf, journal, erasure codes, MP4 | @vok-sh/sdk | `sdk` | `sdk/format/*.vok` |
| `hw` | `hw/` | VokHW (`vokhw`), hardware: the machine (CPU, caches, memory nodes), devices and their readings, GPUs and GPU kernels, the GPUs' video codecs | @vok-sh/hardware | `sdk-format`, `sdk` | `hw/*.vok` |
| `sdk-net` | `sdk/net/` | Network protocols and services of the standard library: HTTP 1-3, TLS, gRPC, mesh, gateway, ACME, metrics, asset catalogs, OAuth sign-in | @vok-sh/net | `sdk-format`, `sdk` | `sdk/net/*.vok` |
| `sdk-media` | `sdk/media/`, `sdk/window/` | Devices and windows of the standard library: sound, cameras, media playback, and desktop windows on Wayland, X11, Win32 and AppKit | @vok-sh/sdk | `sdk-net`, `sdk-format`, `sdk` | `sdk/media/*.vok`, `sdk/window/*.vok` |
| `sdk-sql` | `sdk/sql/` | The one SQL connection API of the standard library (`vok/sql`) and its drivers: PostgreSQL, SQLite, and ODBC on vok | @vok-sh/data | `sdk-net`, `sdk` | `sdk/sql/*.vok` |
| `vm` | `vm/` | The VM for JavaScript, TypeScript and Python: values, objects, GC, bytecode, interpreter, both realms | @vok-sh/vm | `sdk-sql`, `sdk-net`, `sdk` | `vm/main.vok`, `vm/cli.vok`, `vm/wasm.vok`, `vm/wasmsimd.vok`, `vm/host.vok`, `vm/node/resolution.vok`, `vm/jsparse.vok`, `vm/ast.vok` |
| `vm-lua` | `vm/lua.vok` | Lua 5.1 to embed (`vokvm/lua`): a parser and an interpreter on the SDK only | @vok-sh/vm | `sdk` | `vm/lua.vok` |
| `cli` | `tools/cli/` | The command line (`vok`) and its package commands | @vok-sh/tools | `release`, `sdk-net`, `sdk-format`, `sdk`, `compiler` | `tools/cli/ar.vok`, `tools/cli/bare.vok`, `tools/cli/libraries.vok`, `tools/cli/repository.vok`, `tools/cli/files.vok`, `tools/cli/layout.vok`, `tools/cli/commands.vok`, `tools/cli/settings.vok`, `tools/cli/format.vok`, `tools/cli/slots.vok`, `tools/cli/compile.vok`, `tools/cli/sources.vok`, `tools/cli/buildstore.vok`, `tools/cli/toolchain.vok`, `tools/cli/unitlibs.vok`, `tools/cli/inputs.vok`, `tools/cli/python.vok`, `tools/cli/functions.vok`, `tools/cli/scriptinput.vok`, `tools/cli/nodelib.vok`, `tools/cli/build.vok`, `tools/cli/packages.vok`, `tools/cli/doc.vok`, `tools/cli/ci.vok`, `tools/cli/split.vok`, `tools/cli/vhtml.vok`, `tools/cli/bundle.vok`, `tools/cli/bench.vok`, `tools/cli/cloud.vok`, `tools/cli/init.vok`, `tools/cli/licenses.vok`, `tools/cli/machine.vok`, `tools/cli/frames.vok`, `tools/cli/main.vok` |
| `release` | `tools/distribution/release.vok`, `tools/distribution/native.vok`, `tools/distribution/install.vok`, `tools/distribution/targets.vok`, `tools/distribution/license.vok`, `tools/distribution/channels/channels.vok`, `tools/distribution/access.vok`, `tools/distribution/packages.vok`, `tools/distribution/changes.vok`, `tools/distribution/components.vok`, `tools/distribution/profile.vok`, `tools/distribution/workspace.vok`, `tools/distribution/compact.vok` | Release and package formats: identities, targets, licenses, channels, Mach-O, the archive, the signed envelope, the preview access token, the installed release and its parts, and the package registry's rules. The CLI reads them, distribution writes them, the site shows and serves them | @vok-sh/release | `sdk-net`, `sdk`, `compiler` | `tools/distribution/release.vok`, `tools/distribution/native.vok`, `tools/distribution/install.vok`, `tools/distribution/targets.vok`, `tools/distribution/license.vok`, `tools/distribution/channels/channels.vok`, `tools/distribution/access.vok`, `tools/distribution/packages.vok`, `tools/distribution/changes.vok`, `tools/distribution/components.vok`, `tools/distribution/profile.vok`, `tools/distribution/workspace.vok`, `tools/distribution/compact.vok` |
| `distribution` | `tools/distribution/build.vok`, `tools/distribution/builder.vok`, `tools/distribution/launcher.vok`, `tools/distribution/publication.vok`, `tools/distribution/reference.vok`, `tools/distribution/installer.vok`, `tools/distribution/former.vok`, `tools/distribution/channels/packages.vok` | Release builds, installers, publication | @vok-sh/release | `release`, `cli`, `sdk-net`, `sdk` | `tools/distribution/installer.vok`, `tools/distribution/build.vok`, `tools/distribution/builder.vok`, `tools/distribution/publication.vok` |
| `tools` | `tools/` | Developer tools: language server, REPL, codec, patch queue, test harness, hooks | @vok-sh/tools; `tools/cli/`: @vok-sh/tools; `tools/distribution/`: @vok-sh/release | `release`, `cli`, `vm`, `hw`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk`, `compiler` | `tools/harness.vok`, `tools/perf/plugin.vok`, `tools/perf/profile.vok`, `tools/perf/format.vok`, `tools/perf/metrics.vok`, `tools/perf/graph.vok`, `tools/perf/stats.vok`, `tools/perf/explain.vok`, `tools/perf/resources.vok`, `tools/perf/session.vok`, `tools/perf/gpu/view.vok`, `tools/perf/gpu/kernels.vok`, `tools/perf/gpu/plugin.vok`, `tools/perf/display.vok`, `tools/perf/serve.vok`, `tools/metal/fake_metal.vok`, `tools/metal/syntax.vok`, `tools/conformance/wast.vok`, `tools/duckdb.vok`, `tools/odbc.vok`, `tools/npm/resolve.vok`, `tools/npm/store.vok`, `tools/npm/cache.vok` |
| `model` | `model/` | VokModel (`vokmodel`): the application data layer on vok/sql: record shapes, typed queries, sources, policies, live feeds, search, and the SQL tree with its dialects | @vok-sh/data | `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `model/*.vok`, `model/core/*.vok`, `model/sql/*.vok`, `model/sql/types/*.vok`, `model/sql/catalog/*.vok` |
| `app-client` | `app/client/`, `app/protocol.vok`, `app/sys/dom.vok`, `app/kernel/elements.js` | VokApp's page client: the one kernel of a page and its protocol with the server, for the web and for VokBrowser, which hosts it natively. An internal build unit of vokapp. | @vok-sh/apps | `sdk-net`, `sdk-format`, `sdk` | `app/protocol.vok`, `app/client/kernel.vok`, `app/client/page.vok`, `app/client/.script` |
| `app` | `app/` | VokApp (`vokapp`): typed pages, actions and live views, served on the web or run on a terminal or in a window. No product code. | @vok-sh/apps | `app-client`, `model`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `app/main.vok`, `app/app.vok`, `app/assets.vok`, `app/server.vok`, `app/state.vok`, `app/pages.vok`, `app/table.vok`, `app/jobs.vok`, `app/presence.vok`, `app/outbox.vok`, `app/files.vok`, `app/region.vok`, `app/chatui.vok`, `app/visual.vok`, `app/view.vok`, `app/auth/main.vok`, `app/section.vok`, `app/components/ui.vhtml`, `app/components/Field.vhtml`, `app/desktop.vok`, `app/desktop/card.vok`, `app/desktop/tray.vok`, `app/desktop/install.vok` |
| `app-host` | `app/host.vok`, `app/tui.vok`, `app/window.vok` | VokApp's terminal and window front ends on its application host and VokBrowser. An internal build unit of vokapp. | @vok-sh/apps | `browser`, `app`, `app-client`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `app/host.vok`, `app/tui.vok`, `app/window.vok` |
| `browser` | `browser/` | VokBrowser (`vokbrowser`): the browser engine. HTML, CSS, style, layout and paint to pixels, with no operating system call of its own | @vok-sh/browser; `browser/app/`: @vok-sh/apps | `vm`, `app-client`, `sdk-media`, `sdk-net`, `sdk-format`, `sdk` | `browser/*.vok` |
| `browser-app` | `browser/app/` | VokBrowser, the desktop web browser: a window of tabs on the engine (vokapp/window), its own pages a VokApp app | @vok-sh/apps | `app-host`, `app`, `browser`, `model`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | none |
| `license` | `ai/license.vok` | The offline license file of DeskAct's paid plans: its signature, plan and place (no network call) | @vok-sh/maintainers | `sdk` | `ai/license.vok` |
| `storage` | `storage/` | Disk I/O, codecs, ordered records and object storage shared by local apps and VokFS | @vok-sh/maintainers | `sdk-net`, `sdk-format`, `sdk` | `storage/disk.vok`, `storage/codec.vok`, `storage/ordered.vok`, `storage/catalog.vok`, `storage/access.vok`, `storage/store.vok`, `storage/object.vok`, `storage/s3.vok` |
| `fs` | `fs/` | VokFS distributed filesystem, consensus and volume management | @vok-sh/maintainers | `storage`, `sdk-net`, `sdk-format`, `sdk` | `fs/bucket.vok`, `fs/fs.vok`, `fs/raft.vok`, `fs/cli.vok`, `fs/volume.vok`, `fs/node.vok` |
| `ai-core` | `ai/tensor/`, `ai/tile/`, `ai/netops/`, `ai/video/decode.vok`, `ai/video/frames.vok`, `ai/video/wav.vok`, `ai/parts/store.vok`, `ai/parts/stack.vok`, `ai/parts/cache.vok`, `ai/parts/clip.vok`, `ai/quant.vok`, `ai/weights.vok`, `ai/lora.vok`, `ai/tokenizer.vok` | Vok AI's lean GPU compute core: tensors, Tile kernels, network operations, quantization, weights, LoRA, tokenizer, video frames, and core model stack | @vok-sh/maintainers | `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/netops/ggml.vok`, `ai/netops/gguf.vok`, `ai/netops/safetensors.vok`, `ai/lora.vok`, `ai/quant.vok`, `ai/tokenizer.vok`, `ai/weights.vok`, `ai/tensor/core.vok`, `ai/tensor/kops.vok`, `ai/tensor/lazy.vok`, `ai/tensor/linalg.vok`, `ai/tensor/stats.vok`, `ai/video/decode.vok`, `ai/video/frames.vok`, `ai/video/wav.vok`, `ai/tensor/random.vok` |
| `ai-ml` | `ai/ml/`, `ai/onnx/`, `ai/nn.vok`, `ai/grad.vok`, `ai/dist.vok` | Vok AI's classical ML, ONNX/TFLite runtime, autograd, neural modules, and distributed training primitives | @vok-sh/maintainers | `ai-core`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/dist.vok`, `ai/grad.vok`, `ai/nn.vok`, `ai/ml/*.vok`, `ai/onnx/decode.vok`, `ai/onnx/encode.vok`, `ai/onnx/model.vok` |
| `ai-llm` | `ai/llm/`, `ai/serve.vok`, `ai/host.vok`, `ai/chat.vok`, `ai/entry.vok`, `ai/models/qwen/chat.vok` | Vok AI's LLMs: shapes and recipes, weights and engines, sampling, KV caches, chat, serving, host routing, and the text parts of other models | @vok-sh/maintainers | `ai-agent`, `ai-core`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/llm/catalog.vok`, `ai/llm/convert.vok`, `ai/llm/engine.vok`, `ai/llm/kvformat.vok`, `ai/llm/model.vok`, `ai/llm/plan.vok`, `ai/llm/state.vok`, `ai/llm/encoders.vok`, `ai/llm/sample.vok`, `ai/serve.vok`, `ai/host.vok`, `ai/chat.vok`, `ai/entry.vok`, `ai/models/qwen/chat.vok` |
| `ai-train` | `ai/llm/corpus.vok`, `ai/llm/learn.vok`, `ai/llm/score.vok`, `ai/written/` | Vok AI's LLM pretraining, Parquet corpus packing, held-out scoring, and written-memory fact editing | @vok-sh/maintainers | `ai-llm`, `ai-ml`, `ai-core`, `model`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/llm/corpus.vok`, `ai/llm/learn.vok`, `ai/llm/score.vok`, `ai/written/*.vok` |
| `ai-agent` | `ai/llm/Console.vhtml`, `ai/llm/console/`, `ai/netops/native.vok`, `ai/netops/hub.vok`, `ai/netops/weights.vok`, `ai/netops/openai.vok`, `ai/netops/providers.vok`, `ai/netops/providers.json`, `ai/netops/worker.vok`, `ai/netops/gateway.vok`, `ai/netops/gizai.vok`, `ai/netops/makers.vok`, `ai/options.vok`, `ai/agent.vok`, `ai/agent/`, `ai/ocr.vok`, `ai/ocr/` | Model downloads, API protocols, agent turns, tools and connections | @vok-sh/maintainers | `sdk-net`, `sdk-format`, `sdk` | `ai/llm/Console.vhtml`, `ai/netops/native.vok`, `ai/netops/hub.vok`, `ai/netops/weights.vok`, `ai/netops/openai.vok`, `ai/netops/providers.vok`, `ai/netops/worker.vok`, `ai/netops/gateway.vok`, `ai/netops/gizai.vok`, `ai/netops/makers.vok`, `ai/options.vok`, `ai/agent.vok`, `ai/agent/research.vok`, `ai/agent/connections.vok`, `ai/agent/code.vok`, `ai/agent/coding.vok`, `ai/agent/mcp.vok`, `ai/agent/a2a.vok`, `ai/ocr.vok` |
| `ai-account` | `ai/account.vok`, `ai/account/` | The provider accounts of one owner, kept in the owner's own store (vokmodel): the agent itself needs no store | @vok-sh/maintainers | `ai-agent`, `model`, `sdk-net`, `sdk-format`, `sdk` | `ai/account.vok` |
| `ai` | `ai/parts/tune.vok`, `ai/render/`, `ai/video/interpolate.vok`, `ai/video/enhance.vok`, `ai/video/aac.vok`, `ai/` | Vok AI (`vok ai`) on its core and LLM units: models, tasks, video enhancement, 3D Gaussian rendering, and serving | @vok-sh/maintainers | `ai-agent`, `ai-train`, `ai-llm`, `ai-ml`, `ai-core`, `hw`, `sdk-net`, `sdk-format`, `sdk` | `ai/*.vok`, `ai/parts/tune.vok`, `ai/render/gaussians.vok`, `ai/models/resplat/model.vok`, `ai/models/pi3/model.vok`, `ai/models/depthanything/cameras.vok`, `ai/models/soma.vok`, `ai/models/ardy/model.vok`, `ai/models/ardy/text.vok`, `ai/models/motionbricks/model.vok`, `ai/models/zonos/model.vok`, `ai/models/nemotron/model.vok`, `ai/models/resplat/family.vok`, `ai/models/resplat/experiment.vok`, `ai/models/resplat/place.vok`, `ai/tasks/image.vok`, `ai/tasks/enhance.vok`, `ai/tasks/program.vok`, `ai/tasks/video.vok`, `ai/tasks/transcription.vok`, `ai/tasks/object.vok`, `ai/tasks/cutout.vok`, `ai/tasks/upscale.vok`, `ai/tasks/motion.vok`, `ai/tasks/face.vok`, `ai/tasks/dialogue.vok`, `ai/tasks/speech.vok`, `ai/world/world.vok`, `ai/world/scene.vok` |
| `db` | `db/` | VokDB (`vokdb`): the engine: storage, SQL execution, protocols and the embedded database | @vok-sh/maintainers | `model`, `storage`, `vm-lua`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `db/main.vok`, `db/rank.vok`, `db/access.vok`, `db/workbench.vok`, `db/migrate.vok`, `db/core/vector.vok`, `db/core/codec.vok`, `db/server/server.vok`, `db/local.vok`, `db/pg/cluster.vok`, `db/sql/source.vok`, `db/kv/local.vok`, `db/kv/state.vok` |
| `db-ml` | `db/ml/`, `db/pg/main.vok` | PostgresML in VokDB (`CREATE EXTENSION pgml`: training, embedding, generation in SQL) on @vok/ai, and the `vokdb` program that links it | @vok-sh/maintainers | `ai-agent`, `db`, `model`, `storage`, `ai-llm`, `ai-ml`, `ai-core`, `hw`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `db/ml/pgml.vok`, `db/ml/embed.vok` |
| `db-app` | `db/app.vok` | A VokApp app's records in a VokDB folder that the app's own process serves (`@vok/db/app`): the one unit that knows both | @vok-sh/maintainers | `db`, `app`, `model`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk` | `db/app.vok` |
| `ai-tools` | `tools/ai/`, `tools/ai-media/`, `tools/ai-train/`, `tools/llm/`, `tools/fs/`, `tools/storage/`, `tools/perf/main.vok`, `tools/vokdb-node.vok` | Developer tools of the AI, LLM, FS and DB packages: `vok ai`, training, media, `vok llm`, VokFS and storage commands, the profiler entry and the vokdb Node.js binding | @vok-sh/tools | `release`, `cli`, `tools`, `ai`, `ai-train`, `ai-agent`, `ai-llm`, `ai-ml`, `ai-core`, `hw`, `sdk-media`, `sdk-sql`, `sdk-net`, `sdk-format`, `sdk`, `compiler`, `fs`, `db` | `tools/ai/command.vok`, `tools/fs/fixture.vok`, `tools/ai/tiny.vok`, `tools/ai/repos.vok`, `tools/vokdb-node.vok`, `tools/ai/registry.vok`, `tools/ai/train.vok`, `tools/ai/profile.vok` |
| `tests` | `tests/` | The specification: golden cases, test files and scenario suites | @vok-sh/maintainers | every package | `tests/app/pages/.routes`, `tests/app/i18n/pages/.routes` |
| `bench` | `bench/` | Benchmarks against other languages and systems | @vok-sh/maintainers | every package | none |
| `examples` | `examples/` | Programs that must build and run | @vok-sh/docs | every package | none |

<!-- /structure:packages -->

## Dependency Direction

Packages form a strict directed acyclic graph (DAG) from the compiler and core SDK at the bottom to `app`, `browser-app`, `tests`, `bench`, and `examples` at the top:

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
vm -> sdk-sql, sdk-net, sdk
vm-lua -> sdk
cli -> release, sdk-net, sdk-format, sdk, compiler
release -> sdk-net, sdk, compiler
distribution -> release, cli, sdk-net, sdk
tools -> release, cli, vm, hw, sdk-media, sdk-sql, sdk-net, sdk-format, sdk, compiler
model -> sdk-sql, sdk-net, sdk-format, sdk
app-client -> sdk-net, sdk-format, sdk
app -> app-client, model, sdk-sql, sdk-net, sdk-format, sdk
app-host -> browser, app, app-client, sdk-media, sdk-sql, sdk-net, sdk-format, sdk
browser -> vm, app-client, sdk-media, sdk-net, sdk-format, sdk
browser-app -> app-host, app, browser, model, sdk-media, sdk-sql, sdk-net, sdk-format, sdk
license -> sdk
storage -> sdk-net, sdk-format, sdk
fs -> storage, sdk-net, sdk-format, sdk
ai-core -> hw, sdk-net, sdk-format, sdk
ai-ml -> ai-core, hw, sdk-net, sdk-format, sdk
ai-llm -> ai-agent, ai-core, hw, sdk-net, sdk-format, sdk
ai-train -> ai-llm, ai-ml, ai-core, model, hw, sdk-net, sdk-format, sdk
ai-agent -> sdk-net, sdk-format, sdk
ai-account -> ai-agent, model, sdk-net, sdk-format, sdk
ai -> ai-agent, ai-train, ai-llm, ai-ml, ai-core, hw, sdk-net, sdk-format, sdk
db -> model, storage, vm-lua, sdk-sql, sdk-net, sdk-format, sdk
db-ml -> ai-agent, db, model, storage, ai-llm, ai-ml, ai-core, hw, sdk-sql, sdk-net, sdk-format, sdk
db-app -> db, app, model, sdk-sql, sdk-net, sdk-format, sdk
ai-tools -> release, cli, tools, ai, ai-train, ai-agent, ai-llm, ai-ml, ai-core, hw, sdk-media, sdk-sql, sdk-net, sdk-format, sdk, compiler, fs, db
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
| `.` | @vok-sh/maintainers |
| `compiler/` | @vok-sh/compiler |
| `runtime/` | @vok-sh/runtime |
| `bin/` | @vok-sh/runtime |
| `bootstrap/` | @vok-sh/compiler |
| `sdk/` | @vok-sh/sdk |
| `sdk/net/` | @vok-sh/net |
| `sdk/sql/` | @vok-sh/data |
| `hw/` | @vok-sh/hardware |
| `vm/` | @vok-sh/vm |
| `tools/` | @vok-sh/tools |
| `tools/cli/` | @vok-sh/tools |
| `tools/distribution/` | @vok-sh/release |
| `model/` | @vok-sh/data |
| `app/` | @vok-sh/apps |
| `browser/` | @vok-sh/browser |
| `browser/app/` | @vok-sh/apps |
| `docs/` | @vok-sh/docs |
| `structure/` | @vok-sh/maintainers |
| `tests/` | @vok-sh/maintainers |
| `bench/` | @vok-sh/maintainers |
| `examples/` | @vok-sh/docs |

<!-- /structure:owners -->
