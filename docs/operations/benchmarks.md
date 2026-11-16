---
description: Published measurements of Gizlang, GizWeb, GizDB and its AI inference against widely used tools, and how to reproduce each one.
---
# Benchmarks

This page holds every published measurement of Gizlang and its products against the tools they replace, and the
steps to reproduce each one. All results are self-measured on our hardware. None is an official submission to a
public leaderboard unless its table says so.

Each number comes from one file, `bench/results/AREA/SUITE.json`, which its suite writes. This page, the website and
the READMEs under `bench/` read that file and never copy a number from it.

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

The same app on GizWeb and on each comparison stack, with the same pages, actions, session token and data. The
comments app against Next.js was measured on a low-level API that is removed; it comes back as a Pages twin.

:::bench{suite="web/todos"}
:::

### HTTP server

:::bench{suite="web/httparena"}
:::

:::bench{suite="web/http"}
:::

### Server frameworks

TechEmpower's Express, Fastify and Nest apps, unchanged, under each JavaScript runtime, beside Gizlang's native server
of the same tests ([README](https://github.com/gizai/gizlang/blob/main/bench/web/frameworks/README.md)).

:::bench{suite="web/frameworks"}
:::

### GizDB: analytics

GizDB against DuckDB 1.5.6 on the same machine, CPUs and rows. A summary value is GizDB's time divided by DuckDB's,
as a geometric mean over the queries that take DuckDB 1 ms or more, hot:

| Suite | GizDB / DuckDB |
| --- | ---: |
| ClickBench, 10M rows, 43 queries | {{bench.db-clickbench.10m-geomean.gizdb}} |
| SSB SF10, 13 queries | {{bench.db-ssb.sf10-geomean.gizdb}} |
| TPC-H SF10, 22 queries | {{bench.db-tpch.sf10-geomean.gizdb}} |

Each value is the best of 3 rounds. A second set of 3 rounds on the same machine is in each row's note, and the
difference between the two sets is the spread. The TPC-H SF1 table also includes PostgreSQL 16.

The full ClickBench driver (`bench/db/clickbench/official.giz`) records no result unless every query has three finite
times, load time and data size are present, and the concurrent run reports positive QPS and zero errors. Its untimed
answer check adds output columns as tie breakers to the original ordering, with explicit NULL ordering, before LIMIT
and OFFSET. It compares typed CSV cells against DuckDB: integers, decimals and text exactly, and finite floats within
1e-12 absolute or 1e-9 relative error. NULL and empty text are distinct. The timed queries remain ClickBench's originals.
TPC-H and ClickBench share that comparison in `bench/db/answer.giz`. A local result does not submit a benchmark.

:::bench{suite="db/clickbench"}
:::

:::bench{suite="db/ssb"}
:::

:::bench{suite="db/tpch"}
:::

:::bench{suite="db/olap"}
:::

### GizDB: typed records in a program

One million typed records go in through `Db.insertAll` and come back through `Query`, with the engine in the program's
process, in memory and on disk. Polars and DuckDB do the same work in Python
([README](https://github.com/gizai/gizlang/blob/main/bench/db/records/README.md)).

:::bench{suite="db/records"}
:::

### GizDB: transactions and durability

:::bench{suite="db/pgbench"}
:::

:::bench{suite="db/reliability"}
:::

### GizDB: Redis protocol

:::bench{suite="db/kv"}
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

### AI inference

:::bench{suite="ai/llm"}
:::

:::bench{suite="ai/serving"}
:::

:::bench{suite="ai/diffusion"}
:::

### Agents

The Gizlang agent harness (`gizai/agent`) against Codex CLI, on the same model, the same 89 tasks of
Terminal-Bench 2.1, and the same containers and time limits. Cost is the counted tokens at the model's list price.
See [Agents](../guides/agent.md).

:::bench{suite="agent/terminal"}
:::

## Reproducing a result

### 1. Get the same build

Each row names its commit. Measure that commit, or a later one:

```sh
git clone https://github.com/gizai/gizlang && cd gizlang
git checkout COMMIT
bin/gizlang bench list                 # every suite and its published file
bin/gizlang bench show db/clickbench   # the published rows, with their machine and commit
```

An installed toolchain ([Quickstart](../quickstart.md)) includes the suites that need no product source.
`giz bench list` shows which ones those are.

### 2. Install what the suite needs

| Suite | Compared with | Needs |
| --- | --- | --- |
| `tools/firstrun`, `compiler/live` | — | nothing |
| `web/todos` | nextrs (Rust, React SSR) | `NEXTRS`: a nextrs checkout with `examples/react-todos` built |
| `web/http` | nginx, Caddy | `NGINX`, `CADDY`, `WRK` |
| `web/httparena` | actix, Bun, dusty | `HTTPARENA_WORK` ([README](https://github.com/gizai/gizlang/blob/main/bench/web/httparena/README.md)); network namespaces |
| `web/frameworks` | Node, Bun, Deno | `node`, `bun`, `npm`, `git`, PostgreSQL 16, `WRK`, `JSRT_DENO`; network namespaces; `GIZLANG_LOCAL=1` |
| `db/clickbench`, `db/ssb`, `db/tpch`, `db/olap` | DuckDB 1.5.6, PostgreSQL 16 | `bin/gizlang bench/db/data.giz all` (below), psql, PostgreSQL 16 for TPC-H SF1 |
| `db/records` | Polars, DuckDB (Python) | `RECORDS_PYTHON`: a CPython with `polars`, `duckdb` and `numpy` |
| `db/pgbench` | PostgreSQL 16 | `pgbench`, PostgreSQL 16 in `/usr/lib/postgresql`, the server of `data.giz gizdb` |
| `db/reliability` | — | `GIZDB` (a built server) and `CRASH_DIR` (a folder on a real disk) |
| `db/kv` | Redis, Valkey | `redis-server`, `valkey-server`, `redis-benchmark` |
| `runtime/tasks` | Go | `go` |
| `compiler/js` | Node.js, Bun | `NODE`, `BUN` and `JS_PACKAGES` ([README](https://github.com/gizai/gizlang/blob/main/bench/compiler/js/README.md)) |
| `compiler/langarena` | the LangArena board | Rust, timed beside it on the same machine ([README](https://github.com/gizai/gizlang/blob/main/bench/compiler/langarena/README.md)) |
| `ai/llm`, `ai/serving`, `ai/diffusion` | vLLM, MAX, ComfyUI, WanGP | a GPU and the model files that each README names |
| `agent/terminal` | Codex CLI | a Docker host and Terminal-Bench 2.1 runs ([README](https://github.com/gizai/gizlang/blob/main/bench/agent/terminal/README.md)) |

The GizDB analytics data takes about 60 GB and an hour, mostly downloads. Run it once:

```sh
bin/gizlang bench/db/data.giz all      # the server, TPC-H SF1 and SF10, SSB SF10, ClickBench 10M, into ~/gizdb-bench
```

`GIZDB_BENCH_DATA` moves the folder. [bench/db/README.md](https://github.com/gizai/gizlang/blob/main/bench/db/README.md) lists every setting.

### 3. Run

```sh
bin/gizlang bench run db/clickbench              # the whole suite, printed beside the published rows
bin/gizlang bench compare db/clickbench/10m-Q8   # one row beside its published value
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
| `bench/web` | web |
| `bench/stack` | GizStack |
| `bench/compiler`, `bench/runtime`, `bench/sdk` | language |

- A benchmark stays while a published result or a document cites it, together with its comparison programs and the
  command that reproduces it. Delete the rest, after its results file or README keeps what it measured.
- Tests and benchmarks share one harness (`tools/harness.giz`) for processes, ports, scratch folders and resource
  readings. Neither `tests/` nor `bench/` imports the other.
- `tests/bench/run.giz` builds every benchmark program, so a benchmark that no longer builds fails a test.
- Answers are compared in Gizlang. A client for another system speaks its protocol (for example
  `tests/db/oracle/golden.giz` over TNS), not a program in another language.
