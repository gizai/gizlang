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
| Internals | A maintainer changing Vok | Architecture, invariants, ownership and limits | User onboarding and duplicated API tables |
| Operations | A reviewer checking a result | Measured results | Unmeasured claims and implementation specifications |

The same rule is never copied between roles. A page may explain a concept briefly, then link to its owner.

`README.md` is the public router. `why-vok.md` owns design rationale and cross-language architectural trade-offs. `production.md` owns pre-1.0 maturity boundaries, production deployments, and early-adopter support. `quickstart.md` is the first-success page and `learning.md` is the learning layer with the paths and labs; `examples/README.md` is the one index of the examples. `labs/` contains only complete, runnable walkthroughs; it is not another API or architecture layer.

## Canonical ownership

| Subject | Canonical page | Supporting pages |
| --- | --- | --- |
| Design rationale and language comparisons | [`why-vok.md`](why-vok.md) | [`internals/platform.md`](internals/platform.md), [`operations/benchmarks.md`](operations/benchmarks.md) |
| Pre-1.0 maturity, production deployments and adopter support | [`production.md`](production.md) | [`operations/benchmarks.md`](operations/benchmarks.md) |
| Language meaning and diagnostics | [`reference/language.md`](reference/language.md) | [`guides/language.md`](guides/language.md), [`internals/compiler.md`](internals/compiler.md) |
| CLI workflow | [`guides/command-line.md`](guides/command-line.md) | [`internals/tools.md`](internals/tools.md) |
| Editors and the language server | [`guides/editors.md`](guides/editors.md) | [`internals/tools.md`](internals/tools.md), `tools/vscode/README.md` (the extension's store page) |
| Debugging | [`guides/debugging.md`](guides/debugging.md) | [`internals/tools.md`](internals/tools.md#debugger) |
| Packages and registries | [`guides/packages.md`](guides/packages.md) | [`reference/settings.md`](reference/settings.md) |
| VHTML syntax | [`reference/vhtml.md`](reference/vhtml.md) | [`guides/app.md`](guides/app.md), [`internals/app.md`](internals/app.md) |
| Web application workflow | [`guides/app.md`](guides/app.md) | [`internals/app.md`](internals/app.md) |
| Localization of pages | [`guides/app.md`](guides/app.md) (procedure), [`reference/vhtml.md`](reference/vhtml.md) (syntax) | [`internals/localization.md`](internals/localization.md) |
| Screen design: parts, tokens, themes | [`guides/design.md`](guides/design.md) | [`app/components/README.md`](https://github.com/vok-sh/vok/blob/main/app/components/README.md), [`reference/vhtml.md`](reference/vhtml.md) |
| Data model and policy | [`guides/model.md`](guides/model.md) | [`guides/data-access.md`](guides/data-access.md) |
| The VokDB server | [`guides/vokdb-server.md`](guides/vokdb-server.md) | [`internals/database.md`](internals/database.md), [`internals/sql-ml.md`](internals/sql-ml.md) |
| AI model files, APIs and profiling | [`internals/ai-protocols.md`](internals/ai-protocols.md) | [`internals/ai-profiling.md`](internals/ai-profiling.md) |
| Platform concepts and repository structure | [`internals/platform.md`](internals/platform.md), [`internals/repository.md`](internals/repository.md) | [`internals/tools.md`](internals/tools.md) |
| Runtime and system contracts | [`internals/runtime.md`](internals/runtime.md), [`internals/system.md`](internals/system.md) | [`reference/settings.md`](reference/settings.md) |
| Measuring and improving performance | [`guides/performance.md`](guides/performance.md) | [`internals/runtime.md`](internals/runtime.md) (`profile.vok`) |
| Measurements | [`operations/benchmarks.md`](operations/benchmarks.md) | `bench/*/README.md` |

## Learning policy

[`learning.md`](learning.md) is a learning index, not a second specification. It contains role-based paths and links to the examples index and to complete labs.
Long labs live under [Learning & labs](learning.md), where they can be read and tested as complete documents. Learning
must not contain one-file-per-chapter fragments or restate a complete language, SQL, web, database or runtime reference.
When a lab and a canonical page disagree, the canonical page and its tests win.

Learning covers every platform area through its paths, the examples and complete labs. A subject is represented by a canonical owner or a runnable lab; it is never left as an empty heading or a future promise.

## Updating a page

1. Find the subject owner in the table above.
2. Update the owner and its source-backed example or test. A snippet is complete only when `bin/vok test docs` can check or run it; examples that need hardware, model downloads or an external service name that prerequisite on their page.
3. Update supporting pages only with navigation and the smallest context needed.
4. Update `learning.md` if the learning order or a lab changed, and `examples/README.md` if an example changed.
5. Run `bin/vok test docs` and the tests named by the changed source area.

The repository's source and tests are the authority for current behavior. A benchmark belongs in Operations only when its
corpus, command, machine, date, numerator, denominator and failures are recorded.
