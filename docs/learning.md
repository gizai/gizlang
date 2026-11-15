---
description: "Learning paths by role, the examples, and complete labs."
---
# Learn Gizlang

This page is for developers who want to learn Gizlang in order. Choose a path by your role, run the examples, and
complete the labs. Each step links to the page that owns its subject.

## Choose a path

| You are here | Read in this order | You will finish with |
| --- | --- | --- |
| New to Gizlang | [Quickstart](quickstart.md) → [Examples](#examples) → [Language guide](guides/language.md) | A typed native program |
| A TypeScript developer | [Quickstart](quickstart.md) → [TypeScript differences](reference/typescript.md) → [Language guide](guides/language.md) | Familiar syntax with native builds |
| Building an application | [Quickstart](quickstart.md) → [Models](guides/model.md) → [Data access](guides/data-access.md) → [GizWeb](guides/web.md) → [Todo lab](labs/todo-app.md) | A tested web application |
| Building an AI system | [Quickstart](quickstart.md) → [Compute](guides/compute.md) → [Agent SDK](guides/agent.md) → [GizDesk lab](labs/gizdesk.md) | A model-backed agent |
| Operating the platform | [GizDB server](guides/gizdb-server.md) → [Storage range](guides/storage-range.md) → [Benchmarks](operations/benchmarks.md) | An evidence-backed deployment |
| Contributing to the runtime | [Language reference](reference/language.md) → [Compiler internals](internals/compiler.md) → [Runtime internals](internals/runtime.md) → [Performance](guides/performance.md) | A source-level change with proof |

## Volumes

- Volume 1, language and tooling: [language reference](reference/language.md), [language guide](guides/language.md), [command-line guide](guides/command-line.md), [editors](guides/editors.md), [debugging](guides/debugging.md), [compiler internals](internals/compiler.md), [tools internals](internals/tools.md).
- Volume 2, application engineering: [models](guides/model.md), [data access](guides/data-access.md), [GizWeb](guides/web.md), [real-time Todo lab](labs/todo-app.md).
- Volume 3, GizDB: [GizDB](guides/data.md), [vector search](guides/vector.md), [server operations](guides/gizdb-server.md), [SQL](reference/sql.md), [database internals](internals/database.md).
- Volume 4, agents and generative systems: [Agents](guides/agent.md), [GizDesk](guides/desk.md), [GizDesk workspace lab](labs/gizdesk.md).
- Volume 5, machine learning and hardware: [compute](guides/compute.md), [machine learning](guides/ml.md), [hardware](guides/hardware.md), [compute internals](internals/compute.md), [27B model on an RTX 5090 lab](labs/qwen-27b-rtx5090.md), [chat model lab](labs/chat-model.md), [SQL ML](internals/sql-ml.md).
- Volume 6, systems and platform: [runtime](internals/runtime.md), [system](internals/system.md), [memory](internals/memory.md), [VM](internals/vm.md), [storage](internals/storage.md), [localization](internals/localization.md).
- Volume 7, operations and benchmark proof: [performance guide](guides/performance.md), [benchmarks](operations/benchmarks.md), [release history](operations/changelog.md).

## Examples

The official examples are short recipes, one concept each, that build and run as they are: the language, the
runtime, data, the web, AI and systems, then two complete apps. The [examples index](https://github.com/gizai/gizlang/blob/main/examples/README.md)
lists each one with its command and what it teaches, and shows the command line (live, build, test, profile and
debug) on them.
