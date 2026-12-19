# Data access layer comparison (DAL-8)

This folder owns the workload and its reproduction commands. It stores no measurements.
The runner prints raw comparison rows. Scratch data leaves the tree when the run ends.
Run from the repository root. The runner and the VokDB implementation are Vok.
Only the Prisma and Drizzle clients use TypeScript, because their libraries require it.

## Verified local state

On 2026-10-13, both frozen pnpm installs and both TypeScript checks passed on Node
24.14.0 and pnpm 12.8.1. Prisma generated its 6.19.0 client from this schema.
All three Vok files passed bounded `check --json` with no diagnostics and status 0.
The native side opens the embedded engine (`Access.local`): the same actor and Connection as a
server, without the wire. The runner matches `Access.Reply.written` before it checks affected rows.
Native page requests use the actor page size (`Access.PAGE_BYTES`).
The recorded seed fixture passed: three rows and exact money scale rejection.
The native operations and the PostgreSQL runner have not passed execution acceptance yet.
No comparison table or latency result has been produced in this continuation.

## Schema and deterministic data

`schema.sql` is the common PostgreSQL schema. `prisma/schema.prisma` and
`drizzle/schema.ts` map to that schema without tool-specific columns or indexes.

| Table | Fields and constraints |
| --- | --- |
| orgs | Integer primary key; name |
| users | Integer primary key; org foreign key; name; UTC timestamp with millisecond precision |
| projects | Integer primary key; org foreign key; name; UTC timestamp with millisecond precision |
| tasks | Integer primary key; project and user foreign keys; title; status enum; NUMERIC(18,2) amount; UTC timestamp; integer revision |

Status values are `open`, `doing`, and `done`. Task status is the element at `id % 3`.
Every task amount is exactly `12.25`. Money never goes through a floating point value.
IDs start at 1. A foreign key is `1 + (id - 1) % parentCount`.
Names are `org-ID`, `user-ID`, `project-ID`, and `task-ID`.
Timestamps are 2024-01-01T00:00:00Z plus ID milliseconds. Revision starts at 0.

| Size | Orgs | Users | Projects | Tasks |
| --- | ---: | ---: | ---: | ---: |
| small | 10 | 100 | 100 | 1,000 |
| medium | 100 | 10,000 | 10,000 | 100,000 |
| large | 1,000 | 100,000 | 100,000 | 1,000,000 |

Index each foreign key. Index tasks on `(status, created_at, id)` for paging.
Prisma and Drizzle each start with a new copy of this data. The native side has a new store.
The native schema uses a CHECK-constrained text status domain. It does not claim a native
PostgreSQL enum type. The same valid values are required.

## Operations

| JSON operation | Work and answer check |
| --- | --- |
| point | Read one task at ID `taskCount / 4`. Fetch all fields. Check identity and exact amount. |
| page | Select open tasks after the `(timestamp, id)` cursor at `taskCount / 4`. Sort ascending on both keys. Fetch 50 full rows. Check every ID. |
| include | Fetch the first 100 projects and all their seeded tasks. Sort parents and children by ID. Check 100 parents and 1,000 child identities. Count queries to detect N+1. |
| aggregate | Group seeded tasks by status. Return count and exact amount sum. Check total count and every exact sum. |
| insert | Insert one task at a new key. Return its key or the native affected count. |
| batch | Insert 1,000 tasks in one batch. Check the affected count. |
| revision | Update task 1 with its expected revision. Increase revision by 1. Check one affected row. Reject stale revision 0 outside measurement. |
| transaction | Commit three individual task inserts as one transaction. Check all three rows outside measurement. |
| migration | Add nullable `archived BOOLEAN` and set it to FALSE on a separate 1,000,000-row copy of tasks. Commit both statements as one transaction. Check the backfill count. |

Read workloads precede writes. Includes and aggregates exclude inserted task keys.
Insert workloads allocate disjoint keys for warmups and samples. Setup and validation queries
after a measured interval do not enter its query count. Validation within an operation enters
its latency. Both competitors do the same checks.

## Measurement and fairness

| Metric | Definition |
| --- | --- |
| p50 / p99 | Observed nearest-rank latency of complete serial operations, in milliseconds. |
| throughput | Measured operations divided by the sum of operation latencies. Batch throughput is batches per second, not rows per second. |
| queries per operation | Difference of server `pg_stat_statements.calls` for the private `dal` role, divided by measured operations. This includes transaction control. The observer uses another role. |
| client memory | RSS at the end of each operation group, in KiB. Native RSS includes the in-process database. Node RSS includes the Prisma library engine. |
| server memory | PostgreSQL process-tree PSS after both competitors, through `tools/harness.vok`. This is a final snapshot, not a peak or a per-operation allocation. |

Use one machine, one PostgreSQL 16 or 17 cluster, and the same settings for both competitors.
The shared harness starts a private cluster with SCRAM and a free loopback port. No external
database URL is accepted. It cannot select a system or production database.
The cluster uses 128 MB shared buffers, 20 maximum connections, and JIT off.
The initdb defaults retain fsync, synchronous commit and full-page writes. Each client has
one connection and one in-flight operation. The observer has one separate connection.
The runner enables `pg_stat_statements` before it seeds data. It never uses client event
counts as server evidence. Do not disable durability or checks to improve a result.

Normal operations have 3 warmups and 20 samples. Migration uses one fresh table, no warmup,
and one measured sample. Its p50 and p99 are the same observation. Neither that row nor
20 samples establish a production tail latency. Node uses a high-resolution monotonic
clock. Vok currently exposes a monotonic clock with 1 ms resolution. A native latency
of 0 means below that resolution. An unresolved throughput prints N/A.

Prisma uses documented `findUniqueOrThrow`, keyset predicates, `groupBy`, `createMany`,
conditional `updateMany`, and interactive `$transaction`. Includes use the documented
`relationLoadStrategy: "join"` preview, which avoids an artificial parent loop.
Drizzle uses SQL builders, relational `findMany` with `with`, bulk `values`, conditional
updates and `transaction`. Both use fixed raw DDL for migration. They do not use raw SQL
to bypass their normal data access APIs.
API references: [Prisma v6 client](https://docs.prisma.io/docs/orm/v6/reference/prisma-client-reference),
[Prisma relation strategy](https://www.prisma.io/blog/prisma-orm-now-lets-you-choose-the-best-join-strategy-preview),
[Drizzle relations](https://orm.drizzle.team/docs/rqb),
[Drizzle transactions](https://orm.drizzle.team/docs/transactions).

Native queries use `Query.sql` and `Access.native` through an `Access.Connection`.
Writes use `Query.insert`, `Query.update` and `Connection.write` through the authoritative
VokDB actor in this process (`Access.local`). Setup uses parsed DDL through that same connection.
This boundary differs from PostgreSQL over TCP. Do not call a native/Node latency ratio
an ORM-only speedup. Native server statement instrumentation is not exposed by the current
actor API. Its query count is N/A, never an inferred count or zero.

| Native omission | Status and reason |
| --- | --- |
| include | pending DAL-4: no typed nested relation result builder or decoder is exposed. A manual parent loop or flattened join would change the workload. |
| migration | pending DAL-5: no checked type-edit schema planner is exposed. The bounded executor `vokdb/migrate` (`db/migrate.vok`) commits per batch, which differs from this atomic DDL and backfill workload. Raw native DDL is not presented as the completed migration API. |

## Run and validate

Install each exact lockfile with `pnpm install --frozen-lockfile` in its tool folder.
The targets are Prisma 6.19.0 and Drizzle 0.44.7, not an assertion about the latest release.
Both pin pg 8.16.3, tsx 4.20.6 and TypeScript 5.9.3. Local pnpm workspace files allow only
the named Prisma and esbuild install scripts. They do not change global pnpm policy.
In `bench/db/dal/prisma`, run `pnpm exec prisma generate` with a dummy local DATABASE_URL.
Generation reads no database. Run `pnpm check` in each folder.
Keep generated dependencies and Prisma client files ignored. Record Node and pnpm versions
with any published measurement.

```text
export VOK_BUILD=<your scratchpad>/build
systemd-run --user --scope --quiet -p MemoryMax=8G -p MemorySwapMax=0 -p CPUQuota=400% bin/vok check --json bench/db/dal/run.vok
systemd-run --user --scope --quiet -p MemoryMax=8G -p MemorySwapMax=0 -p CPUQuota=400% bin/vok bench/db/dal/run.vok 1000
```

Use 100000 or 1000000 for the other sizes. Run one command at a time.
The local small run is a smoke test on a shared build host. Published comparisons need a
quiet `bench` host and a reservation through `VOK_NEEDS="bench 1"`; see
the CLI guide (docs/internals/tools.md). Do not bypass its scheduler.
Alternate tool order across independent published runs. The smoke run has fixed order.
No result is recorded as a verified benchmark in this README.

`test/plan.json` is the small recorded, secret-free plan fixture. All answer checks use
the deterministic seed rules. A benchmark run needs only its private local cluster.
Dependency installation can use the registry. Tests must not contact it or need secrets.
Setup failures print BLOCKED with their cause. Pending native APIs have explicit rows.
If a compiler or SDK defect prevents a run, preserve the acceptance output and report a
minimal reproduction. Do not copy its implementation into this folder.

Run `bin/vok test tests/bench/dal.test.vok` in the same bounded scope for the recorded
seed row checks. It checks foreign key wrapping, exact decimal values and timestamps,
and rejects a decimal that exceeds the scale. It opens no database and uses no network.
