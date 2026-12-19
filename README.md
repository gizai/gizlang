<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/vok-logo-dark.svg">
  <img src="docs/images/vok-logo-light.svg" alt="Vok" width="270">
</picture>

**Build native command-line tools and live web apps with TypeScript syntax.**

[Why Vok](docs/why-vok.md) · [In Production](docs/production.md) · [Docs](docs/README.md) · [Quickstart](docs/quickstart.md) · [Examples](examples/README.md) · [Learn](docs/learning.md) · [llms.txt](llms.txt) · [Discussions](https://github.com/vok-sh/vok/discussions)

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Install Vok](https://img.shields.io/badge/install-native%20CLI-6361ce)](https://vok.sh/docs/quickstart)

</div>

> **Gizlang is now Vok.** The `giz` command is `vok`, `.giz` files are `.vok`, `@giz/*` packages are `@vok/*`, and
> gizstack.com is [vok.sh](https://vok.sh). An install from before keeps working: when the first Vok release is out,
> `giz upgrade` moves `~/.giz` to `~/.vok` with its apps, models and settings. [What changed](https://vok.sh/renamed)

Vok compiles TypeScript (`.ts`) and Vok (`.vok`) programs through LLVM to standalone native binaries (~1.2 MB, sub-millisecond startup). The name comes from *invoke*: one command, `vok`, invokes every step, from check and test to build, deploy and serve.
Start with an unmodified `.ts` file using standard `node:*` and Web APIs, then grow into `.vok` systems code, live web apps, and GPU kernels with the same CLI.

- **One language from the web page to the GPU.** Pages, storage, services and kernels share one type checker and one
  profiler, so neither you nor a coding agent has to cross a Python, C++ or JavaScript boundary to change them.
- **Compiler checks for generated code.** The compiler rejects aliasing bugs and effect violations
  without lifetime annotations.
- **Fast where it is measured.** Every benchmark we publish has its recorded result, date and machine in this
  repository, including the rows where another tool wins ([Benchmarks](https://vok.sh/docs/operations/benchmarks)).

Giz Inc. runs [giz.ai](https://giz.ai) on it every day: its GPU inference fleet, its analytics warehouse and its game
servers ([Vok in Production](docs/production.md)).

> [!IMPORTANT]
> **Developer Preview (`0.y.z`).** The language, ABI and libraries still change before `1.0`.
> Read [Vok in Production](docs/production.md#maturity-and-risk) before you depend on it.

## Quick start

Install the `vok` CLI (Linux x86-64, macOS on Apple silicon and Intel, Windows x64; no Python, no account):

```sh
# Linux / macOS
curl -fsSL https://vok.sh/install | sh
# Windows (PowerShell)
irm https://vok.sh/install.ps1 | iex
```

Compile and run a standard TypeScript file natively (no rewrite; runs identically on Node 24, Bun, and `vok`). The first run fetches the compiler and native tools (on Linux x64, ~100 MiB download, ~320 MiB on disk; check with `vok component list`):

```sh
vok init my-app --template todo-ts && cd my-app
vok run app.ts                 # run natively (or: vok build --release app.ts -o app)
vok live app.ts                # live web app on http://127.0.0.1:8080
```

Or start a native `.vok` project (`main.vok` and `vok.json`):

```sh
vok init hello && cd hello && vok run main.vok
```

Using a coding agent? Point it at [`llms.txt`](llms.txt) (1-page cheat sheet for `.ts` + `node:*` APIs and Vok differences).

Open `http://127.0.0.1:8080` in two tabs and edit a todo: the other tab updates at once ([Todo lab](docs/labs/todo-app.md)).
For more code, browse [examples/](examples/README.md) or explore a complete open-source sample application in
[vok-sh/vokbench](https://github.com/vok-sh/vokbench) (the native benchmark CLI and live web leaderboard behind
[bench.vok.sh](https://bench.vok.sh), written end-to-end in Vok).

Or run a language model on your own machine, behind an OpenAI- and Anthropic-compatible API and a web console:

```sh
vok serve qwen3.5-0.8b
```

`vok` loads larger parts, such as the compiler's native inputs or the model server, the first time a command needs
them. See [installation and platforms](docs/quickstart.md) and [Packages and components](docs/guides/packages.md).

## Choose a path

| You want to | Start here |
| --- | --- |
| Know why Vok exists and how it compares with Rust, Mojo, TypeScript, Python and others | [Why Vok](docs/why-vok.md) |
| Check maturity, risks, and what runs on it in production | [Vok in Production](docs/production.md) |
| Install Vok and run a first program | [Quickstart](docs/quickstart.md) |
| Learn the platform in order | [Learn](docs/learning.md) |
| Build a native program | [Language guide](docs/guides/language.md) · [Command line](docs/guides/command-line.md) · [Editors](docs/guides/editors.md) · [Debugging](docs/guides/debugging.md) · [Packages](docs/guides/packages.md) · [Performance](docs/guides/performance.md) |
| Build a web application | [VokApp guide](docs/guides/app.md) · [Routing](docs/guides/app-routing.md) · [Forms](docs/guides/app-forms.md) · [Live views](docs/guides/app-live.md) · [Access](docs/guides/app-access.md) · [Deploy](docs/guides/app-deploy.md) · [Design screens](docs/guides/design.md) · [Accounts and sign-in](docs/guides/auth.md) · [VHTML reference](docs/reference/vhtml.md) |
| Model and access application data | [Model your data](docs/guides/model.md) · [Data access](docs/guides/data-access.md) |
| Run and operate the VokDB server | [VokDB server guide](docs/guides/vokdb-server.md) |
| Use GPUs, sensors and other devices | [Hardware](docs/guides/hardware.md) |
| Emit freestanding / bare-metal code | [Freestanding CPUs](docs/guides/hardware.md#freestanding-cpus) |
| Use JavaScript, Python, C or C++ | [Language interop](docs/guides/javascript-python.md) · [C and C++](docs/guides/c-cpp.md) |
| Use Vok cloud services and Inference plugins | [VokCloud docs](https://vok.sh/docs) |
| Browse examples or a complete sample app | [Examples](examples/README.md) · [Labs](docs/labs/) · [vok-sh/vokbench](https://github.com/vok-sh/vokbench) (complete CLI + live web app) |
| Run language models, or use VokCloud products | [Vok Inference](https://vok.sh/inference) · [VokCloud docs](https://vok.sh/docs) |

Exact rules live in the [Reference](docs/reference/README.md); implementation details in
[Platform architecture](docs/internals/platform.md), [Repository structure](docs/internals/repository.md) and
[Internals](docs/README.md#internals).

## What is included

Everything in this repository is Apache-2.0 and builds and runs with no other component or cloud account.

| Area | Packages | Provides |
| --- | --- | --- |
| Language and runtime | [`compiler`](compiler/README.md) · [`runtime`](runtime/README.md) · [`sdk`](sdk/README.md) | Native LLVM compilation, fixed-width values, `T throws E` typed errors, tasks, effects, freestanding C library and live code updates |
| Development tools | [`tools`](tools/README.md) | `vok init`, `run`, `live`, `check`, `test`, `fmt`, `build`, `structure`, profiler, DWARF/DAP debugger, LSP and release packaging |
| Data model | [`model`](model/README.md) | Typed schemas, policies, multi-dialect SQL parsing/rendering and typed data access over `vok/sql` |
| VokApp and browser | [`app`](app/README.md) · [`browser`](browser/README.md) | `.vhtml` server-rendered pages, typed routes, forms, actions, passkey/OAuth authentication, live views, terminal and window front ends, and HTML5/CSS engine |
| VokHW | [`hw`](hw/README.md) | Cross-vendor CPU/GPU discovery, GPU kernel compiler and driver loader (CUDA PTX, AMD ROCm, Apple Metal), video codecs and hardware telemetry |
| Polyglot VM | [`vm`](vm/README.md) | JavaScript/TypeScript, Python 3 (`libvokpython`), WebAssembly SIMD, Lua 5.1 and Node-API (`libvoknapi`) coroutine bridges |

The toolchain and its packages, including the AI, database, file system and storage packages, are open source under Apache-2.0. Prebuilt binaries of them are distributed from [vok.sh/packages](https://vok.sh/packages). Nothing in this
repository depends on them.

## Build from source

Read [the contributor guide](CONTRIBUTING.md#build-and-test) for prerequisites, bootstrap, formatting and test commands.
The shortest source checkout loop is:

```sh
# Ubuntu 24.04 / Debian 12+ prerequisites:
sudo apt install clang lld cmake xz-utils zstd curl libssl-dev libsqlite3-dev

bin/vok bootstrap
bin/vok test language
bin/vok structure
```

The [bootstrap verification guide](bootstrap/README.md) covers both LLVM IR seeds, shallow clones
and the byte comparison of successive compiler builds.
This checks convergence. The initial seed and host toolchain remain trusted inputs.

The [documentation contract](docs/DOCUMENTATION.md) gives every fact one owner: user tasks in `docs/guides`, exact
contracts in `docs/reference`, implementation in `docs/internals`, measured results in `docs/operations`, and
walkthroughs in `docs/labs`.

## Community and license

Ask questions in [Discussions](https://github.com/vok-sh/vok/discussions), report bugs in
[Issues](https://github.com/vok-sh/vok/issues), and report vulnerabilities using [SECURITY.md](SECURITY.md), never
in a public issue. See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change, [GOVERNANCE.md](GOVERNANCE.md) for
who decides and how releases are made, and the [changelog](https://vok.sh/changelog) for release notes.

This repository is [Apache-2.0](LICENSE). The AI, database, file system and storage packages, including `@vok/llm` and `@vok/ai-media`, are open source under the same license. Their prebuilt binaries come from [vok.sh/packages](https://vok.sh/packages).
Check [NOTICE](NOTICE) and [REUSE.toml](REUSE.toml) for third-party terms.
