---
description: Measured performance of Gizlang, GizWeb, GizDB and its AI inference against the tools developers use today, with the date, the machine and the method of each result.
---
# Benchmarks

Each number on this page is a row of a published result file (`bench/results`). The `:::bench` block under each
heading draws the rows of its suite. `giz bench show SUITE` prints the same rows.

- **Who measured.** We did, on our own hardware. These are not official leaderboard submissions.
  A result that projects onto a public board says so.
- **Which build.** A row measured by a run names the gizlang commit it ran on. Some rows name none yet: most
  migrated rows, and some measured ones. Each row still has its date and its machine.
- **Machine.** Each row names its machine. A shared host gives a noisy number: read a difference of less than 15%
  as equal.
- **Where a number comes from.** A `run` row was measured by its suite. A `migrated` row was copied by hand from our
  earlier page. It was measured before its suite existed, and the suite has not recorded it again yet.
- **Measure it yourself.** [Install the toolchain](../quickstart.md) to run the suites that come with it;
  `giz bench list` shows them. `giz bench run SUITE` measures a whole suite, `giz bench run SUITE/ITEM` one row, and
  `giz bench compare SUITE/ITEM` one row beside its published value. `--size quick` gives a small input and
  `--size full` the largest; the default is `std`. A suite that is not in your install runs from a checkout of
  gizlang: `bin/giz bench run SUITE`. A row that a run cannot measure says why. Three kinds of row need more than a
  run: the ClickBench and TPC-H SF10 rows come from `bench/db/engine/hot.giz` on loaded GizDB folders
  (`bench/db/README.md`); the agent rows read the results of Terminal-Bench 2.1 runs on a Docker host
  (`bench/agent/terminal/README.md`); the other suites name the tools, data or hardware they need.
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

GizDB is also a transactional PostgreSQL-protocol server, a Redis server and an embedded engine. On hot runs, the
geometric mean of GizDB's time over DuckDB's (self-measured, DuckDB 1.5.6) is {{bench.db-clickbench.10m-geomean.gizdb}} on
ClickBench (10M rows), {{bench.db-ssb.sf10-geomean.gizdb}} on SSB SF10 and {{bench.db-tpch.sf10-geomean.gizdb}} on TPC-H SF10. Each
geometric mean's note gives a second run on the same host. Some single queries are still slower than DuckDB, and each
table lists them. The TPC-H SF1 rows also run PostgreSQL 16. `bench/db/README.md` says how to run them again.

:::bench{suite="db/clickbench"}
:::

:::bench{suite="db/ssb"}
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

The agent harness of Gizlang (`gizai/agent`) against Codex CLI, on the same model (gpt-6-luna), the same 89 tasks of
Terminal-Bench 2.1 and the same containers and time limits. Each table gives the reasoning effort. The token counts
are the ones the runs counted; the cost prices them at gpt-6-luna's list price. The rows are read from the results of
those runs on a Docker host: `giz bench run agent/terminal` reads them and does not start them.
[Agents](../guides/agent.md) is the guide to the harness.

:::bench{suite="agent/terminal"}
:::

## Open gaps

We list what is slower, too: a row where another subject has the better value stays in its table.
In the [Redis protocol](#gizdb-redis-protocol) table, GizDB is behind Redis on SET with no persistence and with a
sync every second, on pipelined SET and on GET with a sync every second, on the server CPU for each SET, and on
memory. It is ahead on a SET synced before each answer, and on restart. In the [analytics](#gizdb-analytics) tables,
some queries are slower than DuckDB.
The [roadmap](https://gizstack.com/roadmap) has the work on each one.
