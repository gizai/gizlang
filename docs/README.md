---
description: "Gizlang documentation organized by the result you want."
---
# Gizlang documentation

Use the page that matches your immediate goal. The navigation follows the same split used by mature developer projects: a quick start for the first result, learning paths and runnable examples, task guides, exact references, and contributor internals.

| Section | Use it for | Entry point |
| --- | --- | --- |
| Quickstart | Install Gizlang and run, test and build a first program | [Quickstart](quickstart.md) |
| Learn | Choose a role-based path, explore the platform, and complete a lab | [Learn Gizlang](learning.md) |
| User guides | Complete one task from an empty folder to a result | [Guides](#user-guides) |
| Reference | Find an exact language, SQL, setting, command or declaration | [Reference](reference/README.md) |
| Developer guide | Change the compiler, runtime, database, storage or web stack | [Internals](#developer-guide) |
| Operations | Check measured results and release changes | [Operations](operations/benchmarks.md) |

## Quickstart and learning

[Quickstart](quickstart.md) is the shortest path to a working installation and a native executable. [Learn Gizlang](learning.md) contains the platform tour, role-based paths, runnable examples and complete labs. These two pages are the only general entry points; every deeper subject has one canonical owner.

## User guides

| Your task | Guides |
| --- | --- |
| Write and develop native programs | [Language](guides/language.md), [command line and editors](guides/command-line.md), [packages](guides/packages.md) |
| Build a web application | [GizWeb](guides/web.md), [design screens](guides/design.md), [accounts and sign-in](guides/auth.md) |
| Model and access application data | [Models and policies](guides/model.md), [data access and external databases](guides/data-access.md) |
| Query, search and operate a database | [GizDB](guides/data.md), [vector search](guides/vector.md), [server operations](guides/gizdb-server.md) |
| Store files, objects or volumes | [GizFS](guides/storage.md), [operate a storage range](guides/storage-range.md) |
| Compute and run generative models | [Compute and generative AI](guides/compute.md), [hardware and devices](guides/hardware.md) |
| Train classical ML models | [Machine learning in code and SQL](guides/ml.md) |
| Build or use an agent | [Agent SDK](guides/agent.md), [GizDesk application](guides/desk.md) |
| Use another language's libraries | [JavaScript, TypeScript and Python](guides/javascript-python.md), [C and C++](guides/c-cpp.md) |
| Move an existing system | [Migration](guides/migrate.md) |
| Access account services | [Giz account CLI](guides/giz-account.md) |

## Developer guide

| Area | Design and implementation owner |
| --- | --- |
| Compiler and language runtime | [Compiler](internals/compiler.md), [runtime](internals/runtime.md), [VM](internals/vm.md) |
| System and tools | [System](internals/system.md), [tools](internals/tools.md), [memory](internals/memory.md) |
| Web and database | [Web](internals/web.md), [database](internals/database.md), [SQL ML](internals/sql-ml.md) |
| Storage and compute | [Storage](internals/storage.md), [compute](internals/compute.md) |
| Measurement | [Performance rules](internals/performance.md), [benchmark record](operations/benchmarks.md), [data safety](operations/data-safety.md) |

## Documentation rules

Every subject has one canonical owner. Guides own working procedures, references own exact public contracts, internals own implementation and invariants, and operations owns measured evidence. Examples are source-backed and complete labs are kept under [`labs/`](labs/).

Run `bin/giz test docs` after changing a page; it checks links, source-backed examples, declared outputs and reference coverage.
