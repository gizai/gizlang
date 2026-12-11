<div align="center">

# Gizlang

**A native language with TypeScript syntax: typed data, live web apps, GPUs and devices in one toolchain.**

[Why Gizlang](docs/why-gizlang.md) · [In Production](docs/production.md) · [Docs](docs/README.md) · [Quickstart](docs/quickstart.md) · [Learn](docs/learning.md) · [Playground](https://gizstack.com/play) · [Discussions](https://github.com/gizai/gizlang/discussions)

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![install: npm install -g @gizai/cli](https://img.shields.io/badge/install-npm%20install%20--g%20%40gizai%2Fcli-cb3837)](https://gizstack.com/docs/quickstart)
[![Freestanding: ARM, RISC-V and AVR](https://img.shields.io/badge/freestanding-ARM%20%C2%B7%20RISC--V%20%C2%B7%20AVR-6458d6)](docs/guides/hardware.md#freestanding-cpus-and-gizos)

</div>

Gizlang compiles `.giz` programs through LLVM to native code. **This repository is 100% open-source (Apache-2.0)**:
the language, LLVM compiler ([`compiler/`](compiler/README.md)), native runtime ([`runtime/`](runtime/README.md)),
standard library ([`sdk/`](sdk/README.md)), cross-vendor GPU kernel compiler & driver loader
([`hw/kernel.giz`](hw/kernel.giz) · [`hw/gpu.giz`](hw/gpu.giz): CUDA PTX, AMD HIP/ROCm, Apple Metal), developer tools,
GizModel, GizApp, GizBrowser, and the polyglot VM. Nothing here needs another component or a cloud account.

Built on top of this open-source compiler and GPU stack, GizStack distributes optional **free, closed-source signed
native binaries** (zero Python, zero telemetry, zero login) — such as the local LLM inference plugin (`@giz/llm`).
See [gizstack.com/packages](https://gizstack.com/packages) and [gizstack.com/inference](https://gizstack.com/inference).

**Built for human + AI-agent systems engineering that has to last.** Generating fast one-off code is now cheap;
verifying and maintaining it across model and hardware generations is the bottleneck. Gizlang pairs TypeScript syntax
(already native to frontier LLMs) with mechanical verification gates—lifetime-free ownership (`E_BORROW`), inferred
effects (`E_EFFECT`), architectural boundaries (`giz structure`), hard memory budgets (`R011`), and one zero-lock
CPU+GPU profiler (`giz profile`)—so typed source stays the single source of truth across live web apps, storage, agent
tools, and GPU kernels.

> [!IMPORTANT]
> **Developer Preview (`0.y.z`)** — Language, ABI, and library contracts still change before `1.0`. Gizlang and its
> ecosystem are built at high velocity by a human-directed coding-agent fleet gated by automated compiler, bootstrap,
> and differential test suites; cold paths lack exhaustive line-by-line human review, and no independent third-party
> security audit has been conducted yet. Internally, Giz Inc. runs Gizlang in production across **[giz.ai](https://giz.ai)**
> (18-GPU AI inference fleet, 85M+-row analytical DB, and [AI Game Engine](https://www.giz.ai/ai-game/)),
> **[gizstack.com](https://gizstack.com)**, and **[bench.gizstack.com](https://bench.gizstack.com)**. Unattended
> third-party mission-critical use is not yet recommended; production blockers filed on
> **[GitHub Issues](https://github.com/gizai/gizlang/issues)** receive priority triage (**[Gizlang in Production](docs/production.md)**).

## Quick start

Install the single native `giz` CLI (Linux x86-64, macOS Apple Silicon & Intel, Windows x64 — zero Python, zero login):

```sh
# Linux / macOS
curl -fsSL https://gizstack.com/install | sh
# Windows (PowerShell)
irm https://gizstack.com/install.ps1 | iex
# Or via npm (Linux / macOS / Windows)
npm install -g @gizai/cli
```

**Build a native Gizlang app (Apache-2.0)** — or try the [Playground](https://gizstack.com/play) with no install:

```sh
giz init my-app --template todo
cd my-app && giz live app.ts
```

Open `http://127.0.0.1:8080` in two tabs and edit a Todo: both tabs receive the live committed change ([Todo lab](docs/labs/todo-app.md)).

**Or run a local LLM directly** (downloads the free signed `@giz/llm` plugin on demand; OpenAI / Anthropic API + built-in localhost Web Console):

```sh
giz serve qwen3.5-0.8b
```

The toolchain is one native binary for Linux x86-64, Windows x64 and macOS (Apple silicon and Intel). It loads its
larger parts, such as the compiler's native inputs, on demand. See [installation and platform requirements](docs/quickstart.md)
and [Packages and components](docs/guides/packages.md).

## Choose a path

| You want to | Start here |
| --- | --- |
| Understand why Gizlang was built and how it compares to Mojo, Rust, C++, TypeScript, Python and Julia | [Why Gizlang](docs/why-gizlang.md) |
| Check Developer Preview maturity, `giz.ai` production deployments, and support | [Gizlang in Production](docs/production.md) |
| Install Gizlang and run a first program | [Quickstart](docs/quickstart.md) |
| Learn the platform in order | [Learn](docs/learning.md) |
| Build a native program | [Language guide](docs/guides/language.md) · [Command line](docs/guides/command-line.md) · [Editors](docs/guides/editors.md) · [Debugging](docs/guides/debugging.md) · [Packages](docs/guides/packages.md) · [Performance](docs/guides/performance.md) |
| Build a web application | [GizApp guide](docs/guides/app.md) · [Design screens](docs/guides/design.md) · [Accounts and sign-in](docs/guides/auth.md) · [GHTML reference](docs/reference/ghtml.md) |
| Model and access application data | [Model your data](docs/guides/model.md) · [Data access](docs/guides/data-access.md) |
| Use GPUs, sensors and other devices | [Hardware](docs/guides/hardware.md) |
| Cross-compile bare-metal firmware | [Freestanding CPUs and GizOS](docs/guides/hardware.md#freestanding-cpus-and-gizos) |
| Use JavaScript, Python, C or C++ | [Language interop](docs/guides/javascript-python.md) · [C and C++](docs/guides/c-cpp.md) |
| Move an existing application to GizStack | [Migrate](https://gizstack.com/docs/platform/migrate) |
| Use your Giz account from the command line | [Giz account](docs/guides/giz-account.md) |
| Run a complete example | [Labs](docs/labs/) |
| Run language models, or use GizStack products | [GizInfer](https://gizstack.com/inference) · [GizStack docs](https://gizstack.com/docs) |

For an exact language, SQL, setting or public declaration, use the [Reference](docs/reference/README.md). For platform concepts, package boundaries, and compiler, runtime or web implementation details, use [Platform architecture](docs/internals/platform.md), [Repository structure](docs/internals/repository.md), and [Internals](docs/README.md#internals). Measured results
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

See [Gizlang in Production](docs/production.md) for subsystem maturity, pre-1.0 risk boundaries, and first-party
deployment details, and the [changelog](https://gizstack.com/changelog) for user-visible release notes. Do not run
untrusted code in the same process as sensitive data; isolate workloads in OS containers or VMs.

GizStack is the separately operated cloud platform and hosts the official `@giz/*` package registry; neither a cloud
account nor any optional component is required to build and run Gizlang programs locally.

## Community and license

Ask questions in [Discussions](https://github.com/gizai/gizlang/discussions), report bugs in
[Issues](https://github.com/gizai/gizlang/issues), and report vulnerabilities using [SECURITY.md](SECURITY.md), never
in a public issue. See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change, and
[GOVERNANCE.md](GOVERNANCE.md) for who decides and how releases are made.

The language and repository are Apache-2.0 ([LICENSE](LICENSE)). Shipped components retain their licenses in [NOTICE](NOTICE) and [REUSE.toml](REUSE.toml).
