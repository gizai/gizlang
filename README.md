<div align="center">

# Gizlang

**A native language with TypeScript syntax, typed data, live web apps, storage, compute and AI in one toolchain.**

[Docs](docs/README.md) · [Quickstart](docs/quickstart.md) · [Learn](docs/learning.md) · [Playground](https://gizstack.com/play) · [Discussions](https://github.com/gizai/gizlang/discussions)

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![install: npm install -g @gizai/cli](https://img.shields.io/badge/install-npm%20install%20--g%20%40gizai%2Fcli-cb3837)](https://gizstack.com/docs/quickstart)
[![Freestanding: ARM, RISC-V and AVR](https://img.shields.io/badge/freestanding-ARM%20%C2%B7%20RISC--V%20%C2%B7%20AVR-6458d6)](docs/guides/hardware.md#freestanding-cpus-and-gizos)

</div>

Gizlang compiles `.giz` programs through LLVM to native code. This repository holds the open-source Apache-2.0 language,
compiler, runtime, standard library, developer tools, GizModel, GizApp, GizBrowser, GizHW and polyglot VM. Official
platform components (`@giz/llm`, `@giz/db`, `@giz/fs`, `@giz/compute`, `@giz/game`, `@giz/desk`) install on demand into
the same single-binary toolchain via `gizlang component add`.

The platform has one contract across the stack: typed source is the source of truth. A model can drive storage,
validation, forms and live views; a typed function can become an agent tool; the same compiler checks the program,
tests and deployment artifact.

## Quick start

Use the [Playground](https://gizstack.com/play) without installing anything, or install the CLI and run the verified
Todo application template:

```sh
# Standalone single-binary install (no Node.js required):
curl -fsSL https://gizstack.com/install | sh
gizlang init my-app --template todo
cd my-app && gizlang live app.ts

# Or via npm (installs the `giz` CLI wrapper):
npm install -g @gizai/cli
giz init my-app --template todo
cd my-app && giz live app.ts
```

Open `http://127.0.0.1:8080`, open a second tab, and change a Todo. Both tabs receive the committed change. The
complete walkthrough, source-backed examples and browser verification are in the [Todo lab](docs/labs/todo-app.md).

The base installation is one zero-glibc static-pie Linux x86-64 binary (`gizlang`, ~5.4 MiB download / 20 MB on disk)
that loads modular `.so` components (`@giz/compiler`, `@giz/llm`, `@giz/db`, `@giz/ide`, `@giz/game`, `@giz/vm`,
`@giz/desk`) on demand with zero runtime duplication. Windows x64 and Intel macOS 11+ (with Apple's Command Line Tools,
`xcode-select --install`) are also published. See [installation and platform requirements](docs/quickstart.md) and
[Packages and components](docs/guides/packages.md) before installing.

## Choose a path

| You want to | Start here |
| --- | --- |
| Install Gizlang and run a first program | [Quickstart](docs/quickstart.md) |
| Learn the platform in order | [Learn](docs/learning.md) |
| Build a native program | [Language guide](docs/guides/language.md) · [Command line](docs/guides/command-line.md) · [Editors](docs/guides/editors.md) · [Debugging](docs/guides/debugging.md) · [Packages](docs/guides/packages.md) · [Performance](docs/guides/performance.md) |
| Build a web application | [GizApp guide](docs/guides/app.md) · [Design screens](docs/guides/design.md) · [Accounts and sign-in](docs/guides/auth.md) · [GHTML reference](docs/reference/ghtml.md) |
| Model and access application data | [Model your data](docs/guides/model.md) · [Data access](docs/guides/data-access.md) |
| Query or operate GizDB | [Use GizDB](docs/guides/data.md) · [Vector search](docs/guides/vector.md) · [Server operations](docs/guides/gizdb-server.md) · [Replication and foreign tables](docs/guides/gizdb-replication.md) |
| Store files, objects or volumes | [GizFS](docs/guides/storage.md) · [Storage ranges](docs/guides/storage-range.md) |
| Run models or train ML | [Language models](docs/guides/llm.md) · [Training language models](docs/guides/training.md) · [Compute and generative AI](docs/guides/compute.md) · [Machine learning](docs/guides/ml.md) |
| Use GPUs, sensors and other devices | [Hardware](docs/guides/hardware.md) |
| Cross-compile bare-metal firmware | [Freestanding CPUs and GizOS](docs/guides/hardware.md#freestanding-cpus-and-gizos) |
| Build an agent | [Agent SDK](docs/guides/agent.md) · [GizDesk](docs/guides/desk.md) |
| Build a game | [Games](docs/guides/games.md) |
| Use JavaScript, Python, C or C++ | [Language interop](docs/guides/javascript-python.md) · [C and C++](docs/guides/c-cpp.md) |
| Move an existing application | [Migrate](docs/guides/migrate.md) |
| Use your Giz account from the command line | [Giz account](docs/guides/giz-account.md) |
| Run a complete example | [Labs](docs/labs/) |

For an exact language, SQL, setting or public declaration, use the [Reference](docs/reference/README.md). For platform concepts, package boundaries, and compiler, runtime, database, storage or web implementation details, use [Platform architecture](docs/internals/platform.md), [Repository structure](docs/internals/repository.md), and [Internals](docs/README.md#internals). Measured results
belong to [Operations](docs/operations/benchmarks.md); they are never product guarantees.

## What is included

| Area | Packages | Provides |
| --- | --- | --- |
| Language and runtime | [`compiler`](compiler/README.md) · [`runtime`](runtime/README.md) · [`sdk`](sdk/README.md) | Native LLVM compilation, fixed-width values, `T throws E` typed errors, tasks, effects, freestanding C library and live code updates |
| Development tools | [`tools`](tools/README.md) | `giz init`, `run`, `live`, `check`, `test`, `fmt`, `build`, `structure`, profiler, DWARF/DAP debugger, LSP and release packaging |
| Data model | [`model`](model/README.md) | Typed schemas, policies, multi-dialect SQL parsing/rendering and typed data access over `gizlang/sql` |
| GizApp and browser | [`app`](app/README.md) · [`browser`](browser/README.md) | `.ghtml` server-rendered pages, typed routes, forms, actions, passkey/OAuth authentication, live views, terminal and window front ends, and HTML5/CSS engine |
| GizHW | [`hw`](hw/README.md) | Cross-vendor CPU/GPU hardware discovery, kernels, video codecs and hardware telemetry |
| Polyglot VM | [`vm`](vm/README.md) | JavaScript/TypeScript, Python 3 (`libgizpython`), WebAssembly SIMD, Lua 5.1 and Node-API (`libgiznapi`) coroutine bridges |

## Build from source

Read [the contributor guide](CONTRIBUTING.md#build-and-test) for prerequisites, bootstrap, formatting and test commands.
The shortest source checkout loop is:

```sh
# Ubuntu 24.04 / Debian 12+ prerequisites:
sudo apt install clang lld cmake xz-utils zstd curl libssl-dev libsqlite3-dev

bin/gizlang bootstrap
bin/gizlang test language
bin/gizlang structure
```

The repository's [documentation contract](docs/DOCUMENTATION.md) defines one owner for every fact. Keep user tasks in
`docs/guides`, exact contracts in `docs/reference`, implementation truth in `docs/internals`, measured evidence in
`docs/operations`, and complete walkthroughs in `docs/labs`.

## Status and security

Gizlang is pre-1.0 (`0.y.z`); language and runtime contracts can change before 1.0. The [changelog](docs/operations/changelog.md)
records user-visible changes. The compiler and runtime have not had an independent security review. Do not run
untrusted code in the same process as sensitive data.

GizStack is the separately operated cloud platform and hosts the official `@giz/*` package registry; neither a cloud
account nor any optional component is required to build and run Gizlang programs locally.

## Community and license

Ask questions in [Discussions](https://github.com/gizai/gizlang/discussions), report bugs in
[Issues](https://github.com/gizai/gizlang/issues), and report vulnerabilities using [SECURITY.md](SECURITY.md), never
in a public issue. See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change, and
[GOVERNANCE.md](GOVERNANCE.md) for who decides and how releases are made.

The language and repository are Apache-2.0 ([LICENSE](LICENSE)). Shipped components retain their licenses in [NOTICE](NOTICE) and [REUSE.toml](REUSE.toml).
