# Gizlang documentation

Each fact has one owner document; the others link to it. Every document here states what a test checks today.

## Start here

| Document | For |
| --- | --- |
| [TYPESCRIPT](TYPESCRIPT.md) | One page: what is different from TypeScript. Read this first. |
| [developer/start.md](developer/start.md) | The first program, in about a minute |
| [developer/install.md](developer/install.md) | Install the toolchain |
| [developer/guide/language.md](developer/guide/language.md) | A first guide to the language |
| [developer/guide/cli.md](developer/guide/cli.md) | The `giz` command |
| [developer/guide/web.md](developer/guide/web.md) | Web apps with GizWeb |
| [developer/guide/db.md](developer/guide/db.md) | Storing and querying data with GizDB |
| [developer/guide/db-operations.md](developer/guide/db-operations.md) | Installing and operating the GizDB server |
| [developer/guide/compute.md](developer/guide/compute.md) | Tensors, GPU kernels, gradients and language models |

The developer guides are also the documentation of [gizstack.com](https://gizstack.com/docs).

## Language and toolchain

| Document | Owns |
| --- | --- |
| [LANGUAGE](LANGUAGE.md) | Syntax, types, effects and the SDK modules, in full |
| [SYSTEM](SYSTEM.md) | Files, network, processes, tasks and native libraries |
| [TOOLS](TOOLS.md) | The command line, REPL, language server and code generators |
| [COMPILER](COMPILER.md) | Compiler internals, bootstrap, goldens and graphs |
| [RUNTIME](RUNTIME.md) | The C runtime, memory and tasks |
| [MEMORY](MEMORY.md) | The memory model: owners, budget, roots, collection |
| [VM](VM.md) | The VM that runs JavaScript and Python programs |
| [PYTHON](PYTHON.md) | Python on the VM |
| [MULTILINGUAL-ARCHITECTURE](MULTILINGUAL-ARCHITECTURE.md) | Text, Unicode and localization |
| [developer/packages.md](developer/packages.md) | Packages and the lock file |

## Web, data and compute

| Document | Owns |
| --- | --- |
| [WEB-ARCHITECTURE](WEB-ARCHITECTURE.md) | GizWeb: the architecture and the public API |
| [GHTML](GHTML.md) | `.ghtml` pages and components |
| [DATABASE](DATABASE.md) | GizDB: the engine, SQL, wire protocols and durability |
| [DATA-EXECUTION](DATA-EXECUTION.md) | The contracts of data execution |
| [PGML](PGML.md) | Machine learning in SQL (the PostgresML interface) |
| [GLOBAL-STORAGE-ARCHITECTURE](GLOBAL-STORAGE-ARCHITECTURE.md) | The storage fabric and distributed GizDB |
| [COMPUTE](COMPUTE.md) | SIMD, tensors, GPUs and AI/ML from one program |

## Measurements

[PERFORMANCE](PERFORMANCE.md) owns the method and the rules. Each `bench/*/README.md` owns its results.
