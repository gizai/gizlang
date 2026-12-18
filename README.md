<div align="center">

# Gizlang

**Build native command-line tools and live web apps with TypeScript syntax.**

[Why Gizlang](docs/why-gizlang.md) · [In Production](docs/production.md) · [Docs](docs/README.md) · [Quickstart](docs/quickstart.md) · [Examples](examples/README.md) · [Learn](docs/learning.md) · [Discussions](https://github.com/gizai/gizlang/discussions)

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Install Gizlang](https://img.shields.io/badge/install-native%20CLI-6458d6)](https://gizstack.com/docs/quickstart)

</div>

Gizlang (*giz* as in *gizmo*) compiles `.giz` programs through LLVM to native code.
Start with a small program, then use the same CLI for a web app with typed forms and live updates.

- **One language from the web page to the GPU.** Pages, storage, services and kernels share one type checker and one
  profiler, so neither you nor a coding agent has to cross a Python, C++ or JavaScript boundary to change them.
- **Compiler checks for generated code.** The compiler rejects aliasing bugs and effect violations
  without lifetime annotations.
- **Fast where it is measured.** Every benchmark we publish has its recorded result, date and machine in this
  repository, including the rows where another tool wins ([Benchmarks](https://gizstack.com/docs/operations/benchmarks)).

Giz Inc. runs [giz.ai](https://giz.ai) on it every day: its GPU inference fleet, its analytics warehouse and its game
servers ([Gizlang in Production](docs/production.md)).

> [!IMPORTANT]
> **Developer Preview (`0.y.z`).** The language, ABI and libraries still change before `1.0`.
> Read [Gizlang in Production](docs/production.md#maturity-and-risk) before you depend on it.

## Quick start

Install the `giz` CLI (Linux x86-64, macOS on Apple silicon and Intel, Windows x64; no Python, no account):

```sh
# Linux / macOS
curl -fsSL https://gizstack.com/install | sh
# Windows (PowerShell)
irm https://gizstack.com/install.ps1 | iex
# Or with npm, on any of them
npm install -g @gizai/cli
```

Start with a native project (`main.giz` and `giz.json`). The first run fetches the compiler and native tools.
On Linux x64, expect about 100 MiB of downloads and over 320 MiB on disk. Check sizes with `giz component list`.

```sh
giz init hello && cd hello && giz run main.giz
```

The Todo template uses TypeScript syntax and npm conventions (`app.ts` and `package.json`).
Run it with the same CLI from a separate directory. The first run fetches the web libraries.

```sh
giz init my-app --template todo
cd my-app && giz live app.ts
```

Open `http://127.0.0.1:8080` in two tabs and edit a todo: the other tab updates at once ([Todo lab](docs/labs/todo-app.md)).
For more code, browse [examples/](examples/README.md) or explore a complete open-source sample application in
[gizai/gizbench](https://github.com/gizai/gizbench) (the native benchmark CLI and live web leaderboard behind
[bench.gizstack.com](https://bench.gizstack.com), written end-to-end in Gizlang).

Or run a language model on your own machine, behind an OpenAI- and Anthropic-compatible API and a web console:

```sh
giz serve qwen3.5-0.8b
```

`giz` loads larger parts, such as the compiler's native inputs or the model server, the first time a command needs
them. See [installation and platforms](docs/quickstart.md) and [Packages and components](docs/guides/packages.md).

## Choose a path

| You want to | Start here |
| --- | --- |
| Know why Gizlang exists and how it compares with Rust, Mojo, TypeScript, Python and others | [Why Gizlang](docs/why-gizlang.md) |
| Check maturity, risks, and what runs on it in production | [Gizlang in Production](docs/production.md) |
| Install Gizlang and run a first program | [Quickstart](docs/quickstart.md) |
| Learn the platform in order | [Learn](docs/learning.md) |
| Build a native program | [Language guide](docs/guides/language.md) · [Command line](docs/guides/command-line.md) · [Editors](docs/guides/editors.md) · [Debugging](docs/guides/debugging.md) · [Packages](docs/guides/packages.md) · [Performance](docs/guides/performance.md) |
| Build a web application | [GizApp guide](docs/guides/app.md) · [Routing](docs/guides/app-routing.md) · [Forms](docs/guides/app-forms.md) · [Live views](docs/guides/app-live.md) · [Access](docs/guides/app-access.md) · [Deploy](docs/guides/app-deploy.md) · [Design screens](docs/guides/design.md) · [Accounts and sign-in](docs/guides/auth.md) · [GHTML reference](docs/reference/ghtml.md) |
| Model and access application data | [Model your data](docs/guides/model.md) · [Data access](docs/guides/data-access.md) |
| Use GPUs, sensors and other devices | [Hardware](docs/guides/hardware.md) |
| Emit freestanding / bare-metal code | [Freestanding CPUs](docs/guides/hardware.md#freestanding-cpus) |
| Use JavaScript, Python, C or C++ | [Language interop](docs/guides/javascript-python.md) · [C and C++](docs/guides/c-cpp.md) |
| Use Giz cloud services and Inference plugins | [GizStack docs](https://gizstack.com/docs) |
| Browse examples or a complete sample app | [Examples](examples/README.md) · [Labs](docs/labs/) · [gizai/gizbench](https://github.com/gizai/gizbench) (complete CLI + live web app) |
| Run language models, or use GizStack products | [GizStack Inference](https://gizstack.com/inference) · [GizStack docs](https://gizstack.com/docs) |

Exact rules live in the [Reference](docs/reference/README.md); implementation details in
[Platform architecture](docs/internals/platform.md), [Repository structure](docs/internals/repository.md) and
[Internals](docs/README.md#internals).

## What is included

Everything in this repository is Apache-2.0 and builds and runs with no other component or cloud account.

| Area | Packages | Provides |
| --- | --- | --- |
| Language and runtime | [`compiler`](compiler/README.md) · [`runtime`](runtime/README.md) · [`sdk`](sdk/README.md) | Native LLVM compilation, fixed-width values, `T throws E` typed errors, tasks, effects, freestanding C library and live code updates |
| Development tools | [`tools`](tools/README.md) | `giz init`, `run`, `live`, `check`, `test`, `fmt`, `build`, `structure`, profiler, DWARF/DAP debugger, LSP and release packaging |
| Data model | [`model`](model/README.md) | Typed schemas, policies, multi-dialect SQL parsing/rendering and typed data access over `gizlang/sql` |
| GizApp and browser | [`app`](app/README.md) · [`browser`](browser/README.md) | `.ghtml` server-rendered pages, typed routes, forms, actions, passkey/OAuth authentication, live views, terminal and window front ends, and HTML5/CSS engine |
| GizHW | [`hw`](hw/README.md) | Cross-vendor CPU/GPU discovery, GPU kernel compiler and driver loader (CUDA PTX, AMD ROCm, Apple Metal), video codecs and hardware telemetry |
| Polyglot VM | [`vm`](vm/README.md) | JavaScript/TypeScript, Python 3 (`libgizpython`), WebAssembly SIMD, Lua 5.1 and Node-API (`libgiznapi`) coroutine bridges |

GizStack also distributes optional prebuilt plugins that are free to use but not open source, distributed from [gizstack.com/packages](https://gizstack.com/packages). Nothing in this
repository depends on them.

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

The [bootstrap verification guide](bootstrap/README.md) covers both LLVM IR seeds, shallow clones
and the byte comparison of successive compiler builds.
This checks convergence. The initial seed and host toolchain remain trusted inputs.

The [documentation contract](docs/DOCUMENTATION.md) gives every fact one owner: user tasks in `docs/guides`, exact
contracts in `docs/reference`, implementation in `docs/internals`, measured results in `docs/operations`, and
walkthroughs in `docs/labs`.

## Community and license

Ask questions in [Discussions](https://github.com/gizai/gizlang/discussions), report bugs in
[Issues](https://github.com/gizai/gizlang/issues), and report vulnerabilities using [SECURITY.md](SECURITY.md), never
in a public issue. See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change, [GOVERNANCE.md](GOVERNANCE.md) for
who decides and how releases are made, and the [changelog](https://gizstack.com/changelog) for release notes.

This repository is [Apache-2.0](LICENSE). Optional inference binaries such as `@giz/llm` and
`@giz/ai-media` are separate products under the [GizStack EULA](https://gizstack.com/license#gizstack-license).
Check [NOTICE](NOTICE) and [REUSE.toml](REUSE.toml) for third-party terms.
