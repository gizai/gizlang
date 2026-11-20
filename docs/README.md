---
description: "Gizlang documentation organized by the result you want."
---
# Gizlang documentation

Choose the page that matches your goal.

| Section | Use it for | Entry point |
| --- | --- | --- |
| Quickstart | Install Gizlang, then run, test and build a first program | [Quickstart](quickstart.md) |
| Learn | Follow a path by role, run the examples and complete a lab | [Learn Gizlang](learning.md) |
| Guides | Complete one task, from an empty folder to a result | [Guides](#guides) |
| Reference | Look up an exact rule of the language, SQL, a setting, a command or a declaration | [Reference](reference/README.md) |
| Internals | Change the compiler, runtime, database, storage or web stack | [Internals](#internals) |
| Operations | Check measured results, data safety and release changes | [Operations](#operations) |

## Labs

Each lab is a complete walkthrough that you can run.

- [Todo application](labs/todo-app.md): a typed model, a live page and two tabs that share it.
- [GizDesk workspace](labs/gizdesk.md): an AI workspace with search, a Drive and Data Studio.
- [A 27B model on one RTX 5090](labs/qwen-27b-rtx5090.md): Qwen3.8-27B at about 350 tokens a second, measured and explained.
- [A chat model from nothing](labs/chat-model.md): pretraining, chat fine-tuning, DPO and GRPO on one 16 GB GPU with `giz ai`.

## Guides

| Your task | Guides |
| --- | --- |
| Write and develop native programs | [Language](guides/language.md), [command line](guides/command-line.md), [editors](guides/editors.md), [debugging](guides/debugging.md), [packages](guides/packages.md) |
| Build a web application | [GizApp](guides/app.md), [design screens](guides/design.md), [accounts and sign-in](guides/auth.md) |
| Model and access application data | [Models and policies](guides/model.md), [data access and external databases](guides/data-access.md) |
| Query, search and operate a database | [GizDB](guides/data.md), [vector search](guides/vector.md), [server operations](guides/gizdb-server.md), [replication, foreign tables and two-phase commit](guides/gizdb-replication.md) |
| Store files, objects or volumes | [GizFS](guides/storage.md), [operate a storage range](guides/storage-range.md) |
| Run, serve and tune language models | [Language models](guides/llm.md) |
| Train language models from nothing, on one or many GPUs | [Training language models](guides/training.md) |
| Compute and generate images and video | [Compute and generative AI](guides/compute.md), [hardware and devices](guides/hardware.md) |
| Train classical ML models | [Machine learning in code and SQL](guides/ml.md) |
| Build or use an agent | [Agent SDK](guides/agent.md), [GizDesk application](guides/desk.md) |
| Make a game | [Games: the declaration, as data files or as Gizlang values](guides/games.md) |
| Use another language's libraries | [JavaScript, TypeScript and Python](guides/javascript-python.md), [C and C++](guides/c-cpp.md) |
| Move an existing system | [Migration](guides/migrate.md) |
| Access account services | [Giz account CLI](guides/giz-account.md) |

## Internals

| Area | Pages |
| --- | --- |
| Platform and repository architecture | [GizStack platform](internals/platform.md), [repository structure](internals/repository.md) |
| Compiler and language runtime | [Compiler](internals/compiler.md), [runtime](internals/runtime.md), [VM](internals/vm.md) |
| System and tools | [System](internals/system.md), [agent isolation](internals/agent-isolation.md), [tools](internals/tools.md), [memory](internals/memory.md), [macOS](internals/macos.md) |
| Web and database | [Web](internals/app.md), [localization](internals/localization.md), [database](internals/database.md), [SQL ML](internals/sql-ml.md) |
| Storage and compute | [Storage](internals/storage.md), [compute](internals/compute.md) |
| Measurement | [Measure and improve performance](guides/performance.md), [Benchmarks](operations/benchmarks.md) |

## Operations

- [Benchmarks](operations/benchmarks.md): each measured result with its date, machine and method.
- [Data safety](operations/data-safety.md): what a release keeps and how to recover data.
- [Changelog](operations/changelog.md): the changes of each release.

To change a page, read the [documentation contract](DOCUMENTATION.md). Run `bin/gizlang test docs` after a change.
