---
description: Measured performance of Gizlang, GizWeb, GizDB and its AI inference against the tools developers use today, with the date, the machine and the method of each result.
---
# Benchmarks

Each number on this page is a measurement, read from the published results of a benchmark suite
(`bench/results`). Each table gives its date, its machine and its method.

- **Who measured.** We did, on our own hardware. These are not official leaderboard submissions.
  A result that projects onto a public board says so.
- **Which build.** The development build of the date in each table, unless the table names a
  release. We run each table again on every release.
- **Machine.** Each table names its machine. A shared host gives a noisy number: read a
  difference of less than 15% as equal.
- **Measure it yourself.** [Install the toolchain](../quickstart.md). It carries the suites we use
  and these results, so you need no source. Each table ends with its command: `giz bench
  run SUITE` for a whole suite, `giz bench compare SUITE/ITEM` for one row beside our
  number, and `--size quick` for a small input. `giz bench list` shows the suites on your
  machine. A row that a suite cannot measure by itself tells you why when you run it. A table
  of a suite that needs the GizStack sources says so.
- **Where a number comes from.** A table marked as taken from our notes was measured before
  its suite existed. The suite has not recorded it again yet.
- **What we do not show.** Results on commercial databases whose licenses forbid publication.

## Toolchain

:::bench{suite="tools/firstrun"}
:::

## Web: a whole app against Next.js and Rust + React

Two identical apps, each written on GizWeb and on the comparison stack. The pages, actions,
session token and data are the same.

:::bench{suite="web/app"}
:::

:::bench{suite="web/todos"}
:::

## HTTP server

:::bench{suite="web/httparena"}
:::

:::bench{suite="web/http"}
:::

## GizDB: analytics

GizDB is the one of the three that is also a transactional PostgreSQL-protocol server, a Redis
server and an embedded engine. On hot runs of TPC-H SF10 and ClickBench (10M rows) it takes less
time than DuckDB 1.5.6 over all queries (the geometric mean of the time ratios); some single
queries are still slower, and each table lists them. The TPC-H SF1 table is an older measurement
over the PostgreSQL protocol.

:::bench{suite="db/clickbench"}
:::

:::bench{suite="db/tpch"}
:::

:::bench{suite="db/olap"}
:::

## GizDB: transactions and durability

:::bench{suite="db/pgbench"}
:::

:::bench{suite="db/reliability"}
:::

## GizDB: Redis protocol

:::bench{suite="db/kv"}
:::

## Live updates

:::bench{suite="compiler/live"}
:::

## Language

:::bench{suite="compiler/langarena"}
:::

:::bench{suite="runtime/tasks"}
:::

:::bench{suite="compiler/js"}
:::

## AI inference

:::bench{suite="ai/llm"}
:::

:::bench{suite="ai/serving"}
:::

:::bench{suite="ai/diffusion"}
:::

## Agents

The agent harness of Gizlang (`gizai:agent`) against Codex CLI, on the same model (gpt-6-luna), the same 89 tasks of
Terminal-Bench 2.1 and the same containers and time limits. Each table gives the reasoning effort; the tokens and the cost
are the API's. [Agents](../guides/agent.md) is the guide to the harness.

:::bench{suite="agent/terminal"}
:::

## Open gaps

We list what is slower, too: a row where another subject has the better value stays in its table.
The [roadmap](https://gizstack.com/roadmap) has the work on each one.
