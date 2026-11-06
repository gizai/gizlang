---
description: Published measurements of Gizlang, GizWeb, GizDB and its AI inference against widely used tools, how to reproduce each one, and how to measure a change.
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

The same app on GizWeb and on each comparison stack, with the same pages, actions, session token and data.

:::bench{suite="web/app"}
:::

:::bench{suite="web/todos"}
:::

### HTTP server

:::bench{suite="web/httparena"}
:::

:::bench{suite="web/http"}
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

:::bench{suite="db/clickbench"}
:::

:::bench{suite="db/ssb"}
:::

:::bench{suite="db/tpch"}
:::

:::bench{suite="db/olap"}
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
bin/giz bench list                 # every suite and its published file
bin/giz bench show db/clickbench   # the published rows, with their machine and commit
```

An installed toolchain ([Quickstart](../quickstart.md)) includes the suites that need no product source.
`giz bench list` shows which ones those are.

### 2. Install what the suite needs

| Suite | Compared with | Needs |
| --- | --- | --- |
| `tools/firstrun`, `compiler/live` | — | nothing |
| `web/app` | Next.js 16 | Node.js; `npm ci && npx next build` in `bench/web/app/next` |
| `web/todos` | nextrs (Rust, React SSR) | `NEXTRS`: a nextrs checkout with `examples/react-todos` built |
| `web/http` | nginx, Caddy | `NGINX`, `CADDY`, `WRK` |
| `web/httparena` | actix, Bun, dusty | `HTTPARENA_WORK` ([README](https://github.com/gizai/gizlang/blob/main/bench/web/httparena/README.md)); network namespaces |
| `db/clickbench`, `db/ssb`, `db/tpch`, `db/olap` | DuckDB 1.5.6, PostgreSQL 16 | `bin/giz bench/db/data.giz all` (below), psql, PostgreSQL 16 for TPC-H SF1 |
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
bin/giz bench/db/data.giz all      # the server, TPC-H SF1 and SF10, SSB SF10, ClickBench 10M, into ~/gizdb-bench
```

`GIZDB_BENCH_DATA` moves the folder. [bench/db/README.md](https://github.com/gizai/gizlang/blob/main/bench/db/README.md) lists every setting.

### 3. Run

```sh
bin/giz bench run db/clickbench              # the whole suite, printed beside the published rows
bin/giz bench compare db/clickbench/10m-Q8   # one row beside its published value
bin/giz bench run tools/firstrun --size quick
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
  `GIZLANG_BENCH_REPORTED=FILE bin/giz bench record SUITE`.

A suite is `bench/AREA/NAME/suite.giz`, a program that ends in `Bench.main` (`gizlang/bench`). It names its items,
its subjects, its groups (one table each, with its method) and its goals. A document shows a published number only
through `:::bench{suite=...}`, `:::stats{items="SUITE/ITEM ..."}`, `:::goals{suites=...}` or
a double-braced `bench.SUITE.ITEM.SUBJECT` (`/` in a suite id becomes `-`). `tests/stack/site/bench.test.giz` fails when a page
writes a published value by hand. A release ships every suite that imports only `gizlang/` modules and its own
folder, under `share/gizlang/bench`.

## Measuring a change

Pick the cheapest measure that answers the question. Make one change at a time, and revert a change that does not
move the measure.

- **Instructions** (`valgrind --tool=callgrind`) are stable on a shared machine. Measure the margin: run two lengths and
  subtract, so that start-up is not spread over the work. For HTTP: `bin/giz bench/web/http/run.giz instructions PORT
  COMMAND...`.
- **CPU time** per unit of work comes from `/proc/PID/stat` of one pinned worker.
- **Wall-clock rates** confirm the other two. Alternate both sides in the same period on pinned, separate CPUs, take
  the best of several runs, and make sure the load generator is not the bottleneck.
- **System calls**: `strace -c`.

### Profile by owner

Every Gizlang executable, the compiler included, samples itself when `GIZLANG_PROFILE` names a file. No perf and no
special build are needed. `tools/perf/profile.giz` runs a command with sampling on in every process it starts, and
reads them as one profile:

```sh
bin/giz tools/perf/profile.giz -- bin/giz check desk/data.giz          # run, then report
bin/giz tools/perf/profile.giz --focus resultUses DIR                  # one function's callers and callees
bin/giz tools/perf/profile.giz --baseline BEFORE AFTER                 # the largest changes first
bin/giz tools/perf/profile.giz --wall DIR                              # wall time, waits included
bin/giz tools/perf/profile.giz --timeline 20 DIR                       # busy and waiting threads, 20 ms buckets
bin/giz tools/perf/profile.giz --folded STACKS DIR                     # for speedscope or flamegraph.pl
bin/giz tools/perf/profile.giz --until listening -- bin/giz desk/main.giz  # a server, stopped at its ready line
```

The sampler visits each thread about 1000 times a second, at about 5% overhead. A running thread is charged the CPU it
used since its last sample. A blocked thread is charged as a wait, with what it waits for (a child process, a lock, a
pipe, the disk, a socket, a CPU) and where. Stacks come from frame pointers. The profiler does not see inside
programs that are not Gizlang (their time is the `child process` wait of the caller), cannot attach to a running
process, and shows no kernel stacks. For a GizOS guest, `bin/giz tools/perf/names.giz --addresses gizos.elf` names the
addresses in a `perf report`. For VM JIT code, pass the VM's `--jit-trace` output with `--jit-trace`.

### A release build for an A/B

Compare release builds, not debug builds. `bin/giz build --release` builds one program at -O2 in minutes and reuses
the cached units. A database also needs its kernels. Without them every query runs on the interpreter.
`--warmup` runs a warm-up against the server and links the kernels it uses:

```sh
bin/giz build --release --warmup "bin/giz bench/db/engine/warm.giz 47610" db/pg/main.giz -o build/gizdb-ab \
    -- serve --port 47610 --bind 127.0.0.1 --dir build/warm-db
```

Build the base and the change in the same checkout, each with its own `-o`. Before comparing, check that
`pg_stat_gizdb` reports `kernel_units_linked` above 0 and no `kernel_misses` during the measured queries. Set
`GIZLANG_CLI` to `bin/giz` while the server runs, so that a query shape the warm-up missed is compiled instead of
interpreted.

## Principles

Most past gains came from a few habits. The mechanisms are documented in
[Generated code](../internals/compiler.md#generated-code) and [Hot paths](../internals/runtime.md#hot-paths).

- **Measure the owner.** Fix the function with the largest cost first, and keep a change only when the number moves.
  An `nsw` hint that LLVM had already inferred changed nothing, and it was reverted.
- **Copy once.** Parse in place, keep positions, and make an owned value only for what the caller receives.
- **Pay for the common case only.** A fast path stays when its hit rate is measured and a test asserts the hit.
- **Size work to the input.** A per-call table as large as the format's maximum made DEFLATE ten times slower on a
  2 KB response.
- **Stay typed on hot paths.** Writing a typed record field by field was 6.4 times faster than building and walking a
  generic JSON tree.
- **Share what threads compute.** When `--timeline` shows the same function on many threads at once, compute it once.
- **State the cost.** A library function on a hot path documents what it allocates and copies, and the commit of an
  optimization includes its measurement.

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
