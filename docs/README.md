---
description: "The Gizlang documentation: every page, by what you want to do."
aliases: /docs/guide
---
# Gizlang documentation

New here: install and run a first program with [Start](start.md), then see each part in the
[Tour](tour.md). If you know TypeScript, [the differences from TypeScript](reference/typescript.md) is the one page to
read. The guides below cover the language, data, web, storage, compute, AI and interoperability before the
applications built from them.

| Kind | You want to | Pages |
| --- | --- | --- |
| Start | See what Gizlang can do, install it and run a first program | [Tour](tour.md), [Start](start.md) |
| Learn | Follow a linear path or a verified lab | [Guidebook](guidebook.md), [labs](labs/) |
| Guides | Do a task, from an empty folder to a result | [Guides](#guides) |
| Reference | Find an exact fact: a declaration, a command, a rule | [Reference](reference/README.md) |
| Internals | Change Gizlang itself | [Internals](#internals) |

## Start

| Page | What it gives |
| --- | --- |
| [Tour](tour.md) | Each part of Gizlang in one short program that runs |
| [Start](start.md) | Install, then make, run, test and build a first program |
| [Guidebook](guidebook.md) | One complete reading order, from the language to operations |

## Guides

| Your task | Guides |
| --- | --- |
| Write and develop native programs | [Language](guides/language.md), [command line and editors](guides/command-line.md), [packages](guides/packages.md) |
| Build a web application | [GizWeb](guides/web.md), [accounts and sign-in](guides/auth.md) |
| Model and access application data | [Models and policies](guides/model.md), [data access and external databases](guides/data-access.md) |
| Query, search and operate a database | [GizDB](guides/data.md), [vector search](guides/vector.md), [server operations](guides/gizdb-server.md) |
| Store files, objects and volumes | [GizFS](guides/storage.md), [operate a storage range](guides/storage-range.md) |
| Compute and run generative models | [Compute and generative AI](guides/compute.md), [hardware and devices](guides/hardware.md) |
| Train classical ML models | [Machine learning in code and SQL](guides/ml.md) |
| Build or use an agent | [Agent SDK](guides/agent.md), [GizDesk application](guides/desk.md) |
| Use another language's libraries | [JavaScript, TypeScript and Python](guides/javascript-python.md), [C and C++](guides/c-cpp.md) |
| Move an existing system | [Migration](guides/migrate.md) |
| Access account services | [Giz account CLI](guides/giz-account.md) |

## Reference

[The reference index](reference/README.md) lists the language specification, the differences from TypeScript, GHTML,
the settings, the error codes, the command line, and each module of the standard library and of the libraries.

## Internals

| Page | How it works |
| --- | --- |
| [Compiler](internals/compiler.md) | Modules, the bootstrap from the seed, golden cases and the build cache |
| [Runtime](internals/runtime.md) | The C platform layer that every program links |
| [Memory](internals/memory.md) | Values, references, the collector of `Ref` objects and the memory limit |
| [System](internals/system.md) | Files, processes, sockets, JavaScript and Python, and effects |
| [Tools](internals/tools.md) | `bin/giz`, the command line and their caches |
| [VM](internals/vm.md) | The interpreter, the JIT, Node and the CPython bridge |
| [Web](internals/web.md) | GizWeb: the request path, pages, models, actions and live views |
| [Localization](internals/localization.md) | Messages, catalogs and the language of a request |
| [Database](internals/database.md) | GizDB: storage, transactions, SQL, analytics, search and the server |
| [Storage](internals/storage.md) | GizFS: chunks, consensus, the file, block, object and S3 profiles |
| [ML in SQL](internals/sql-ml.md) | The PostgresML interface of GizDB |
| [Compute](internals/compute.md) | SIMD, tensors, GPU kernels and models on each device class |
| [Performance](internals/performance.md) | The rules of measurement, the suites and their published results |

## Results and changes

| Page | What it gives |
| --- | --- |
| [Benchmarks](operations/benchmarks.md) | The measured results, each with its date, machine and method |
| [Changelog](operations/changelog.md) | The changes that users see, newest first |

The maintained Operations entry points are [benchmarks](operations/benchmarks.md) and [the changelog](operations/changelog.md).

## Ownership and coverage

The complete ownership model, canonical page map, guidebook rules and update procedure are in
[`DOCUMENTATION.md`](DOCUMENTATION.md). Every subject has one canonical owner. The guidebook is a navigation and lab
layer; it is not a second reference manual.

## How these documents stay accurate

Guides own complete user tasks. The generated reference owns API declarations and command options; internals own
implementation and invariants. Installation requirements live in [Start](start.md), model discovery in the
[executable catalog](guides/compute.md#discover-and-add-models), and measurements in the [benchmark results](operations/benchmarks.md).
Other pages link to these owners instead of maintaining another list.

The documentation suite checks Gizlang code blocks, compares explicit outputs, checks file-backed examples against
their sources and validates links. Command-line, SQL, external-service and hardware scenarios need their owning
tests; a passing type check does not prove those workflows. An integration fragment is labelled as such and is not
a complete program. Contribution rules are in
[CONTRIBUTING](https://github.com/gizai/gizlang/blob/main/CONTRIBUTING.md).
