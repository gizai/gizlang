---
description: Published measurements of the Gizlang toolchain, GizApp and the language against widely used tools, and how to reproduce each one.
---
# Benchmarks

> [!NOTE]
> Reading on GitHub? The `:::bench{...}` directives below render as live tables from `bench/results/*.json` at **[platform.gizstack.com/docs/operations/benchmarks](https://platform.gizstack.com/docs/operations/benchmarks)** (and locally via `giz bench show`).

This page holds the published measurements of the Gizlang toolchain, GizApp and the language against the tools they
replace, and the steps to reproduce each one. The measurements of the GizStack components (inference, agents) are
on [GizStack documentation](https://platform.gizstack.com/docs/platform/benchmarks). All results are self-measured on our hardware. None is an official submission to a
public leaderboard unless its table says so.

## Results at a glance

These links open the recorded values, machine details and test conditions on GitHub.

| Measurement | Results | How to reproduce |
| --- | --- | --- |
| Edit to live update | [Median latency by app size](../../bench/results/compiler/live.json) | [Live benchmark](../../bench/compiler/live/) |
| Web frameworks | [Throughput and latency](../../bench/results/app/frameworks.json) | [Framework benchmark](../../bench/app/frameworks/) |
| Task scheduling | [Task measurements](../../bench/results/runtime/tasks.json) | [Task benchmark](../../bench/runtime/tasks/) |

## Reading a table

- Each row gives the value of each subject, the day, the machine and the gizlang commit it was measured at.
- A row marked `migrated` was measured before its suite existed. It has no commit, and it will be measured again.
- On a shared machine, treat a difference under 15% as noise.
- A row where another subject is faster stays in the table.

## Results

### Toolchain

:::bench{suite="tools/firstrun"}
:::

### Web: a whole app against Next.js and Rust + React

The same app on GizApp and on each comparison stack, with the same pages, actions, session token and data. The
comments app against Next.js was measured on a low-level API that is removed; it comes back as a Pages twin.

:::bench{suite="app/todos"}
:::

### HTTP server

:::bench{suite="app/httparena"}
:::

:::bench{suite="app/http"}
:::

### Server frameworks

TechEmpower's Express, Fastify and Nest apps, unchanged, under each JavaScript runtime, beside Gizlang's native server
of the same tests ([README](https://github.com/gizai/gizlang/blob/main/bench/app/frameworks/README.md)).

:::bench{suite="app/frameworks"}
:::

### Live updates

:::bench{suite="compiler/live"}
:::

### Language

:::bench{suite="compiler/langarena"}
:::

:::bench{suite="runtime/tasks"}
:::

:::bench{suite="compiler/js"}
:::

### Localization

Measured 2026-10-19 on the bench host (release build, 20 000 requests each, noisy host): the example site `tests/app/i18n` (two pages, one
component, a plural, a picker; English, Japanese, Korean, Polish).

| Request | Time | Bytes |
| --- | --- | --- |
| Same pages, no catalogs | 7.8 µs | 872 |
| English page of the four-language site | 10.4 µs | 1322 |
| Korean page | 12.1 µs | 1384 |
| Japanese page (one message translated) | 12.2 µs | 1343 |

The extra time is the site's own extra work, not the messages: the picker's three more links, four `hreflang` links (0.34 µs), the
negotiation (0.23 µs for `/`, 0.6 µs for `/ko`) and link localization (0.44 µs). A translated message costs one integer comparison.
`L.locale("ko")` takes 3.3 µs and Accept-Language matching 3.0 µs (binary search over the sorted CLDR tables; it was 16 µs).

## Reproducing a result

### 1. Get the same build

Each row names its commit. Measure that commit, or a later one:

```sh
git clone https://github.com/gizai/gizlang && cd gizlang
git checkout COMMIT
bin/gizlang bench list                 # every suite and its published file
bin/gizlang bench show app/http        # the published rows, with their machine and commit
```

An installed toolchain ([Quickstart](../quickstart.md)) includes the suites that need no product source.
`giz bench list` shows which ones those are.

### 2. Install what the suite needs

| Suite | Compared with | Needs |
| --- | --- | --- |
| `tools/firstrun`, `compiler/live` | — | nothing |
| `app/todos` | nextrs (Rust, React SSR) | `NEXTRS`: a nextrs checkout with `examples/react-todos` built |
| `app/http` | nginx, Caddy | `NGINX`, `CADDY`, `WRK` |
| `app/httparena` | actix, Bun, dusty | `HTTPARENA_WORK` ([README](https://github.com/gizai/gizlang/blob/main/bench/app/httparena/README.md)); network namespaces |
| `app/frameworks` | Node, Bun, Deno | `node`, `bun`, `npm`, `git`, PostgreSQL 16, `WRK`, `JSRT_DENO`; network namespaces; `GIZLANG_LOCAL=1` |
| `runtime/tasks` | Go | `go` |
| `compiler/js` | Node.js, Bun | `NODE`, `BUN` and `JS_PACKAGES` ([README](https://github.com/gizai/gizlang/blob/main/bench/compiler/js/README.md)) |
| `compiler/langarena` | the LangArena board | Rust, timed beside it on the same machine ([README](https://github.com/gizai/gizlang/blob/main/bench/compiler/langarena/README.md)) |

### 3. Run

```sh
bin/gizlang bench run app/http                   # the whole suite, printed beside the published rows
bin/gizlang bench compare app/http/plaintext     # one row beside its published value
bin/gizlang bench run tools/firstrun --size quick
```

`--size quick` uses the smallest input, `std` (the default) the published one, and `full` the largest. Set
`GIZLANG_CPUS` to a CPU list to pin both sides to the same CPUs. A suite that cannot measure a row prints the reason.

## Recording a result

`giz bench record SUITE` updates the published file. It accepts a run whose commit anyone can build:

- A run writes a lines file: a head (the commit that the measured programs were built from, whether the tree was
  clean, the machine, the day), then one line per value.
- `record` merges a lines file and nothing else. It refuses a file whose commit is not on `origin/main`.
- A run on a tree with uncommitted changes records too, and says so: the tree is `changed-HASH`, HASH the first 12
  hex digits of the SHA-256 of `git diff --binary HEAD` (tracked files outside `bench/results`), and each row names
  the build `COMMIT+changed-HASH`. Only the commit is public; commit and record again for a row anyone can repeat.
- A run on another machine (a benchmark host) writes the file there. The checkout then records it:
  `GIZLANG_BENCH_REPORTED=FILE bin/gizlang bench record SUITE`.

A suite is `bench/AREA/NAME/suite.giz`, a program that ends in `Bench.main` (`gizlang/bench`). It names its items,
its subjects, its groups (one table each, with its method) and its goals. A document shows a published number only
through `:::bench{suite=...}`, `:::stats{items="SUITE/ITEM ..."}`, `:::goals{suites=...}` or
a double-braced `bench.SUITE.ITEM.SUBJECT` (`/` in a suite id becomes `-`). `tests/stack/site/bench.test.giz` fails when a page
writes a published value by hand. A release ships every suite that imports only `gizlang/` modules and its own
folder, under `share/gizlang/bench`.

## Measuring a change

How to find where a program's time and memory go (`giz profile`), how to compare a change (instructions, CPU time,
release builds) and the rules that past gains came from are in [Measure and improve performance](../guides/performance.md).

## Rules for `bench/`

| Folder | Owner |
| --- | --- |
| `bench/db` | database |
| `bench/fs` | fs |
| `bench/app` | web |
| `bench/stack` | GizStack |
| `bench/compiler`, `bench/runtime`, `bench/sdk` | language |

- A benchmark stays while a published result or a document cites it, together with its comparison programs and the
  command that reproduces it. Delete the rest, after its results file or README keeps what it measured.
- Tests and benchmarks share one harness (`tools/harness.giz`) for processes, ports, scratch folders and resource
  readings. Neither `tests/` nor `bench/` imports the other.
- `tests/bench/run.giz` builds every benchmark program, so a benchmark that no longer builds fails a test.
- Answers are compared in Gizlang. A client for another system speaks its protocol (for example
  PostgreSQL's wire protocol), not a program in another language.
