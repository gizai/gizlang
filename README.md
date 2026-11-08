<div align="center">

# Gizlang

**A native language with TypeScript syntax, typed data, live web apps, storage, compute and AI in one toolchain.**

[Docs](docs/README.md) · [Quickstart](docs/quickstart.md) · [Learn](docs/learning.md) · [Playground](https://gizstack.com/play) · [Discussions](https://github.com/gizai/gizlang/discussions)

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![install: npm install -g @gizai/cli](https://img.shields.io/badge/install-npm%20install%20--g%20%40gizai%2Fcli-cb3837)](https://gizstack.com/docs/quickstart)
[![Freestanding: ARM, RISC-V and AVR](https://img.shields.io/badge/freestanding-ARM%20%C2%B7%20RISC--V%20%C2%B7%20AVR-6458d6)](docs/guides/hardware.md#freestanding-cpus-and-gizos)

</div>

Gizlang compiles `.giz` programs through LLVM to native code. GizWeb, GizDB, GizFS and GizAI are libraries in the
same toolchain: start with one process and an embedded database, then connect external databases, storage, models or
agent tools when the application needs them.

The platform has one contract across the stack: typed source is the source of truth. A model can drive storage,
validation, forms and live views; a typed function can become an agent tool; the same compiler checks the program,
tests and deployment artifact.

## Quick start

Use the [Playground](https://gizstack.com/play) without installing anything, or install the CLI and run the verified
Todo application template:

```sh
npm install -g @gizai/cli
giz init my-app --template todo
cd my-app
giz live main.giz
```

Open `http://127.0.0.1:8080`, open a second tab, and change a Todo. Both tabs receive the committed change. The
complete walkthrough, source-backed examples and browser verification are in the [Todo lab](docs/labs/todo-app.md).

The toolchain runs on Linux x86-64 with glibc 2.35 or later, including WSL 2. See
[installation and platform requirements](docs/quickstart.md) before installing.

## Choose a path

| You want to | Start here |
| --- | --- |
| Install Gizlang and run a first program | [Quickstart](docs/quickstart.md) |
| Learn the platform in order | [Learn](docs/learning.md) |
| Build a native program | [Language guide](docs/guides/language.md) · [Command line](docs/guides/command-line.md) · [Editors](docs/guides/editors.md) · [Debugging](docs/guides/debugging.md) · [Packages](docs/guides/packages.md) · [Performance](docs/guides/performance.md) |
| Build a web application | [GizWeb guide](docs/guides/web.md) · [Design screens](docs/guides/design.md) · [Accounts and sign-in](docs/guides/auth.md) · [GHTML reference](docs/reference/ghtml.md) |
| Model and access application data | [Model your data](docs/guides/model.md) · [Data access](docs/guides/data-access.md) |
| Query or operate GizDB | [Use GizDB](docs/guides/data.md) · [Vector search](docs/guides/vector.md) · [Server operations](docs/guides/gizdb-server.md) |
| Store files, objects or volumes | [GizFS](docs/guides/storage.md) · [Storage ranges](docs/guides/storage-range.md) |
| Run models or train ML | [Language models](docs/guides/llm.md) · [Compute and generative AI](docs/guides/compute.md) · [Machine learning](docs/guides/ml.md) |
| Use GPUs, sensors and other devices | [Hardware](docs/guides/hardware.md) |
| Cross-compile bare-metal firmware | [Freestanding CPUs and GizOS](docs/guides/hardware.md#freestanding-cpus-and-gizos) |
| Build an agent | [Agent SDK](docs/guides/agent.md) · [GizDesk](docs/guides/desk.md) |
| Use JavaScript, Python, C or C++ | [Language interop](docs/guides/javascript-python.md) · [C and C++](docs/guides/c-cpp.md) |
| Move an existing application | [Migrate](docs/guides/migrate.md) |
| Use your Giz account from the command line | [Giz account](docs/guides/giz-account.md) |
| Run a complete example | [Labs](docs/labs/) |

For an exact language, SQL, setting or public declaration, use the [Reference](docs/reference/README.md). For compiler,
runtime, database, storage or web implementation details, use [Internals](docs/README.md#internals). Measured results
belong to [Operations](docs/operations/benchmarks.md); they are never product guarantees.

## What is included

| Area | Provides |
| --- | --- |
| Language and runtime | Native compilation, fixed-width values, typed errors, tasks, effects and live code updates |
| Development tools | `giz init`, `run`, `live`, `check`, `test`, `fmt`, `build`, LSP, debugger and packages |
| GizDB | Transactions, analytics, SQL, vector search, key-value protocol and change streams |
| GizWeb | Server-rendered pages, typed routes, forms, actions, authentication and live views |
| GizFS | Files, objects, block volumes, snapshots and replicated storage |
| GizAI and GizHW | Tensors, kernels, classical ML, language/image/video models and device access |
| Agent platform | Typed tools, model selection, MCP/A2A connections, approvals and execution limits |
| Interoperability | JavaScript/TypeScript and Python VM support, plus C/C++ calls |

## Build from source

Read [the contributor guide](CONTRIBUTING.md#build-and-test) for prerequisites, bootstrap, formatting and test commands.
The shortest source checkout loop is:

```sh
bin/giz bootstrap
bin/giz test tests/docs/run.giz
bin/giz structure
```

The repository's [documentation contract](docs/DOCUMENTATION.md) defines one owner for every fact. Keep user tasks in
`docs/guides`, exact contracts in `docs/reference`, implementation truth in `docs/internals`, measured evidence in
`docs/operations`, and complete walkthroughs in `docs/labs`.

## Status and security

Gizlang is pre-1.0 (`0.y.z`); language and runtime contracts can change before 1.0. The [changelog](docs/operations/changelog.md)
records user-visible changes. The compiler and runtime have not had an independent security review. Do not run
untrusted code in the same process as sensitive data.

GizDesk is an AGPL-3.0-only application built from Gizlang. GizStack is the separately operated cloud service; neither
is required to use the language and libraries.

## Community and license

Ask questions in [Discussions](https://github.com/gizai/gizlang/discussions), report bugs in
[Issues](https://github.com/gizai/gizlang/issues), and report vulnerabilities using [SECURITY.md](SECURITY.md), never
in a public issue. See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change, and
[GOVERNANCE.md](GOVERNANCE.md) for who decides and how releases are made.

The language and repository are Apache-2.0 ([LICENSE](LICENSE)). GizDesk is AGPL-3.0-only
([desk/LICENSE](desk/LICENSE)). Shipped components retain their licenses in [NOTICE](NOTICE) and [REUSE.toml](REUSE.toml).
