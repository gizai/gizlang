---
nav: hidden
description: Documentation ownership, canonical pages and update rules.
---
# Documentation contract

This directory has one owner for every fact. The public index is [`README.md`](README.md).

## Page roles

| Role | Audience | Owns | Does not own |
| --- | --- | --- | --- |
| Learn | A new developer | A linear first success and complete labs | API rules or implementation details |
| Guide | A developer completing a task | A working procedure from inputs to a result | Exhaustive declarations or internal invariants |
| Reference | A developer checking an exact fact | Language, SQL, settings and public declarations | Tutorials, design rationale or benchmark claims |
| Internals | A maintainer changing Gizlang | Architecture, invariants, ownership and limits | User onboarding and duplicated API tables |
| Operations | A reviewer checking a release | Measured results and release changes | Unmeasured claims and implementation specifications |

The same rule is never copied between roles. A page may explain a concept briefly, then link to its owner.

`README.md` is the public router. `quickstart.md` is the first-success page and `learning.md` is the learning layer with the paths and labs; `examples/README.md` is the one index of the examples. `labs/` contains only complete, runnable walkthroughs; it is not another API or architecture layer.

## Canonical ownership

| Subject | Canonical page | Supporting pages |
| --- | --- | --- |
| Language meaning and diagnostics | [`reference/language.md`](reference/language.md) | [`guides/language.md`](guides/language.md), [`internals/compiler.md`](internals/compiler.md) |
| CLI workflow | [`guides/command-line.md`](guides/command-line.md) | [`internals/tools.md`](internals/tools.md) |
| Editors and the language server | [`guides/editors.md`](guides/editors.md) | [`internals/tools.md`](internals/tools.md), `tools/vscode/README.md` (the extension's store page) |
| Debugging | [`guides/debugging.md`](guides/debugging.md) | [`internals/tools.md`](internals/tools.md#debugger) |
| Packages and registries | [`guides/packages.md`](guides/packages.md) | [`reference/settings.md`](reference/settings.md) |
| GHTML syntax | [`reference/ghtml.md`](reference/ghtml.md) | [`guides/app.md`](guides/app.md), [`internals/app.md`](internals/app.md) |
| Web application workflow | [`guides/app.md`](guides/app.md) | [`internals/app.md`](internals/app.md) |
| Localization of pages | [`guides/app.md`](guides/app.md) (procedure), [`reference/ghtml.md`](reference/ghtml.md) (syntax) | [`internals/localization.md`](internals/localization.md) |
| Screen design: parts, tokens, themes | [`guides/design.md`](guides/design.md) | [`app/components/README.md`](https://github.com/gizai/gizlang/blob/main/app/components/README.md), [`reference/ghtml.md`](reference/ghtml.md) |
| Data model and policy | [`guides/model.md`](guides/model.md) | [`guides/data-access.md`](guides/data-access.md) |
| GizDB use | [`guides/data.md`](guides/data.md) | [`guides/vector.md`](guides/vector.md), [`guides/gizdb-server.md`](guides/gizdb-server.md), [`guides/gizdb-replication.md`](guides/gizdb-replication.md), [`internals/database.md`](internals/database.md) |
| Search: full text, typeahead and hybrid | [`guides/data.md`](guides/data.md) (SQL), [`guides/app.md`](guides/app.md) (pages) | [`guides/vector.md`](guides/vector.md), [`internals/database.md`](internals/database.md) |
| GizFS use and operations | [`guides/storage.md`](guides/storage.md), [`guides/storage-range.md`](guides/storage-range.md) | [`internals/storage.md`](internals/storage.md) |
| Compute, images and video | [`guides/compute.md`](guides/compute.md) | [`guides/ml.md`](guides/ml.md), [`internals/compute.md`](internals/compute.md) |
| Language models: run, serve, convert, tune, measure | [`guides/llm.md`](guides/llm.md); formats: [`reference/llm-formats.md`](reference/llm-formats.md) | [`bench/ai/llm/README.md`](https://github.com/gizai/gizlang/blob/main/bench/ai/llm/README.md), [`internals/compute.md`](internals/compute.md) |
| Agents and GizDesk | [`guides/agent.md`](guides/agent.md), [`guides/desk.md`](guides/desk.md) | `learning.md` labs |
| Platform concepts and repository structure | [`internals/platform.md`](internals/platform.md), [`internals/repository.md`](internals/repository.md) | [`internals/tools.md`](internals/tools.md) |
| Runtime and system contracts | [`internals/runtime.md`](internals/runtime.md), [`internals/system.md`](internals/system.md) | [`reference/settings.md`](reference/settings.md) |
| Agent isolation: places, scopes, access levels, approvals, confined commands | [`internals/agent-isolation.md`](internals/agent-isolation.md) | [`internals/system.md`](internals/system.md#confinement), [`guides/desk.md`](guides/desk.md), `desk/README.md` |
| Measuring and improving performance | [`guides/performance.md`](guides/performance.md) | [`internals/runtime.md`](internals/runtime.md) (`profile.giz`) |
| Measurements | [`operations/benchmarks.md`](operations/benchmarks.md) | `bench/*/README.md` |
| Data safety guarantees | [`operations/data-safety.md`](operations/data-safety.md) | `tests/db/replication`, `tests/db/faults` |
| Release changes | [`operations/changelog.md`](operations/changelog.md) | Source and tests for the release |

## Learning policy

[`learning.md`](learning.md) is a learning index, not a second specification. It contains role-based paths and links to the examples index and to complete labs.
Long labs live under [`labs/`](labs/), where they can be read and tested as complete documents. Learning
must not contain one-file-per-chapter fragments or restate a complete language, SQL, web, database or runtime reference.
When a lab and a canonical page disagree, the canonical page and its tests win.

Learning covers every platform area through its paths, the examples and complete labs. A subject is represented by a canonical owner or a runnable lab; it is never left as an empty heading or a future promise.

## Updating a page

1. Find the subject owner in the table above.
2. Update the owner and its source-backed example or test. A snippet is complete only when `bin/gizlang test docs` can check or run it; examples that need hardware, model downloads or an external service name that prerequisite on their page.
3. Update supporting pages only with navigation and the smallest context needed.
4. Update `learning.md` if the learning order or a lab changed, and `examples/README.md` if an example changed.
5. Run `bin/gizlang test docs` and the tests named by the changed source area.

The repository's source and tests are the authority for current behavior. A benchmark belongs in Operations only when its
corpus, command, machine, date, numerator, denominator and failures are recorded.

