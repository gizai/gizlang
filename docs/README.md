---
description: "The Gizlang documentation: every page, by what you want to do."
aliases: /docs/guide
---
# Gizlang documentation

New here: install and run a first program with [Start](start.md) (five minutes), then see each part in the
[Tour](tour.md). If you know TypeScript, [the differences from TypeScript](reference/typescript.md) is the one page to
read. A test checks every example on these pages.

| Kind | You want to | Pages |
| --- | --- | --- |
| Start | See what Gizlang can do, install it and run a first program | [Tour](tour.md), [Start](start.md) |
| Guides | Do a task, from an empty folder to a result | [Guides](#guides) |
| Reference | Find an exact fact: a declaration, a command, a rule | [Reference](reference/README.md) |
| Internals | Change Gizlang itself | [Internals](#internals) |

## Start

| Page | What it gives |
| --- | --- |
| [Tour](tour.md) | Each part of Gizlang in one short program that runs |
| [Start](start.md) | Install, then make, run, test and build a first program |

## Guides

| Guide | What you do |
| --- | --- |
| [The language](guides/language.md) | Learn Gizlang if you know TypeScript, JavaScript or Go |
| [The command line](guides/command-line.md) | Make a project, then run, check, test and build it |
| [Packages](guides/packages.md) | Use the manifest, pins, dependencies and npm packages, and publish a package |
| [Web apps](guides/web.md) | Build a server-rendered web app with GizWeb |
| [Accounts and sign-in](guides/auth.md) | People, sessions, teams, API tokens, passkeys and provider sign-in in a GizWeb app |
| [Model your data](guides/model.md) | Declare records, schema rules, validation, migrations and access policies |
| [Data access](guides/data-access.md) | Use the DAL, ORM records, typed queries, transactions, external DBs and live subscriptions |
| [GizDB](guides/data.md) | Run the native database and its SQL, indexes, search, streams and server protocols |
| [Run the GizDB server](guides/gizdb-server.md) | Install, secure, monitor, back up, restore and upgrade a GizDB server |
| [Vector search](guides/vector.md) | Index embeddings and find the nearest rows with SQL |
| [Machine learning](guides/ml.md) | Train, predict, serialize and evaluate models in Gizlang without a database |
| [Machine learning in SQL](guides/sql-ml.md) | Train, deploy and use models with SQL in GizDB |
| [Compute](guides/compute.md) | Compute with tensors on the CPU and GPU, write kernels, take gradients |
| [AI models](guides/ai.md) | Chat, make images and serve the OpenAI API by model name |
| [Agents](guides/agent.md) | Build an agent: a model in a loop with typed tools, approvals, limits and reasoning effort |
| [Storage](guides/storage.md) | Manage buckets, objects, keys and volumes |
| [Run a storage range](guides/storage-range.md) | Operate storage nodes on your own disks and machines |
| [JavaScript and Python](guides/javascript-python.md) | Run JavaScript, TypeScript and Python programs on the VM |
| [C and C++](guides/c-cpp.md) | Import C and C++ files, link C libraries and declare C functions |
| [Your Giz account](guides/giz-account.md) | Use models, Drive, tables, Computers, Apps and Agents from the `giz` command |
| [Migrate](guides/migrate.md) | Map Node.js, Next.js, PostgreSQL, Redis and S3 to their Gizlang equivalents |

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
| [Benchmarks](benchmarks.md) | The measured results, each with its date, machine and method |
| [Changelog](changelog.md) | The changes that users see, newest first |
