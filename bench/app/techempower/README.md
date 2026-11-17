# TechEmpower

Gizlang's native TechEmpower entry for the database tests, and its measurement beside Bun +
PostgreSQL.
This README owns the results.

| File | Owns |
| --- | --- |
| `server.giz` | json, plaintext, db, queries, fortunes and updates on 8080 under the TechEmpower rules. `gizlang/sql/postgres` is the client, so the same binary runs against GizDB (`db/pg/main.giz`) and PostgreSQL. `DATABASE_URL`, `POOL` (connections per process, default 16) and `PORT` set it up; `GIZLANG_WORKERS=N` runs N processes. |
| `run.giz` | The bar: builds the server and GizDB, starts PostgreSQL as TechEmpower configures it and GizDB, fills `world` and `fortune` in both, then for each configuration (`giz-pg`, `bun-pg`, `giz-gizdb`) measures cold start, req/s, p50, p99, errors and app CPU (user and system) for each path with wrk, and the app memory (PSS). `APP_CPUS`, `DB_CPUS`, `LOAD_CPUS`, `POOL`, `SECONDS`, `PATHS`, `WRK` and `BUN` set it up. |
| `bun.ts` | The Bun + PostgreSQL reference. |

The Bun reference is Bun.serve with Bun.SQL. It makes the queries of TechEmpower's Elysia
[PostgreSQL] entry (one SELECT per row, issued at once; one batched UPDATE), with no framework.

## Setup

`world` (10,000 rows) and `fortune` (TechEmpower's 12 rows) are loaded by `\copy` into GizDB and
PostgreSQL 16. PostgreSQL runs as TechEmpower configures it: `synchronous_commit=off`,
`shared_buffers=256MB`. Both servers get the same CPUs.

| Item | Value |
| --- | --- |
| Host | the bench host (24 CPUs), shared: load 4-15 |
| CPUs | app 0-3 (4 processes), database 4-7, wrk 8-11 |
| Load | `wrk -t4 -c256 -d8 --timeout 8`, after a 2 s warm-up; queries and updates at `queries=20` |
| Gizlang | `--release`, `GIZLANG_WORKERS=4`, `POOL=16` (64 connections) |
| Bun | 1.3.6, 4 processes with `reusePort`, Bun.SQL `max: 4` (16 connections) |

## Results

### 2026-11-09 (gizlang d5d387e45, Gizlang native + GizDB beside Bun 1.3.6 + PostgreSQL 16)

`run.giz giz-gizdb bun-pg` in one run on the bench host, `--release`, 10 s a path, `wrk -t8 -c512`.
Bun is `BUN=` 1.3.6: the host's 1.3.11 served no update in 8 s.

| Path | Gizlang + GizDB req/s | p50 / p99 ms | Bun + PostgreSQL req/s | p50 / p99 ms |
| --- | ---: | ---: | ---: | ---: |
| db | **168,582** | 3.01 / 4.26 | 52,567 | 8.67 / 22.48 |
| queries (20) | **36,452** | 13.14 / 15.90 | 7,586 | 66.44 / 108.97 |
| fortunes | **100,424** | 4.99 / 11.34 | 44,440 | 10.74 / 24.89 |
| updates (20) | **9,585** | 51.66 / 102.36 | 37 (821 errors) | 72.13 / 123.83 |

- Gizlang + GizDB serves 3.2x Bun on db, 4.8x on queries and 2.3x on fortunes, with a lower p50 and p99 on each
  path and no errors, in 38.8 MB against Bun's 163.2 MB.
- Bun + PostgreSQL's updates fail under 512 connections: run alone, they served 2,869 req/s with 3,821 errors, against
  Gizlang's 9,955 with none.

### 2026-10-14 (first run, gizlang 32522b2c)

Requests per second. `!` marks a run with non-2xx responses or socket errors.

| Configuration | json | plaintext | db | queries (20) | fortunes | updates (20) | app RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Gizlang native + PostgreSQL | 270,052 | 292,174 | **121,013** | 8,002 | **96,977** | **6,016** | 41 MB |
| Bun + PostgreSQL | 184,956 | 191,245 | 67,840 | **10,446** | 53,266 | 1,008 ! | 348 MB |
| Gizlang native + GizDB | 266,884 | 305,917 | 1,248 | 53 | 1,381 | 8 | 69 MB |
| Bun + GizDB | 267,829 | 290,397 | 1,565 | 52 | 1,504 | 7 ! | 283 MB |

- **Gizlang native + PostgreSQL beats Bun + PostgreSQL** on db (1.78x), fortunes (1.82x) and
  updates (6x; Bun's runs had errors), in an eighth of the memory. On queries Bun is 1.31x ahead:
  Bun.SQL pipelines a request's 20 SELECTs on one connection, and `gizlang/sql/postgres` sends them
  one after another.
- **GizDB is the bottleneck** of the GizDB rows: about 1% of PostgreSQL. Its profile under the db
  test is in the work items that the run opened:
  - GizDB serves every connection on one core (83% of one CPU at 256 connections): DB-PG-SINGLE-CORE.
  - A primary-key point read costs about 0.8 ms of CPU. The statement's own page cache is rebuilt
    and its pages are decoded again for each statement. Graph construction and resource
    accounting are about half of the cost (DB-POINT-READ-COST). A 12-row scan (fortunes) costs about
    0.6 ms (DB-STATEMENT-COST).
  - `WHERE id IN (...)` on the primary key scans the table, so the batched UPDATE scans
    10,000 rows (DB-IN-LIST-PK).
  - Integer columns are described as int8, so Bun.SQL returns them as strings (DB-PG-INT4-OID).

### 2026-10-14, second run (after DB-IN-LIST-PK, kv's point reads e5eac002, PG-CLIENT-PIPELINE)

The setup is unchanged; the host is shared. Bun + GizDB was not rerun.

| Configuration | json | plaintext | db | queries (20) | fortunes | updates (20) | app RSS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Gizlang native + PostgreSQL | 259,129 | 256,413 | **93,819** | **12,847** | **74,778** | **6,275** | 45 MB |
| Bun + PostgreSQL | 180,376 | 181,379 | 61,502 | 11,072 | 57,005 | 96 ! | 343 MB |
| Gizlang native + GizDB | 269,353 | 278,979 | 3,952 | 203 | 1,503 | 36 | 61 MB |

- `gizlang/sql/postgres` pipelines the 20 reads of queries and updates (`Connection.queryEach`), so
  Gizlang + PostgreSQL now leads on every column. It is below the 2x bar on queries (1.16x),
  db (1.53x) and fortunes (1.31x).
- GizDB moved 3x on db (kv's point reads), 4x on queries and 4.5x on updates. It is still about 4% of
  PostgreSQL on db; DB-PG-SINGLE-CORE, STORAGE-RESOURCE-CLAIM-COST and DB-STATEMENT-COST are next.

### 2026-10-14, the bar (all cores)

The bar: against Bun + PostgreSQL, at least 2x the req/s, a lower p50 and p99, at
most 1/4 of the memory, no errors, and a faster cold start, on every test. Setup on one 24-core host: app CPUs
0-7 (8 processes; Gizlang `GIZLANG_WORKERS=8 POOL=8`, Bun 8 `reusePort` processes with Bun.SQL
`max: 8`), the database on 8-15, and wrk on 16-23. wrk runs `-t8 -c512 -d15 --timeout 8 --latency`
after a 3 s warm-up; plaintext is pipelined at depth 16 (TechEmpower's `pipeline.lua`). Cold start
is the time from spawn to the first 200 on /db. RSS is the sum over the app processes after the run.

Run A: gizlang 87d1526f, host load average 8-13. Requests/s, p50 / p99, then errors.

| Test | Gizlang + PostgreSQL | Bun + PostgreSQL | Ratio | Bar |
| --- | --- | --- | --- | --- |
| plaintext (pipelined 16) | 3,615,095 · 1.23 ms / 4.26 ms · 0 | 71,419 · 62.5 ms / 158 ms · 0 | 50.6x | met |
| json | 600,075 · 0.66 ms / 4.52 ms · 0 | 358,138 · 1.01 ms / 12.8 ms · 0 | 1.68x | req/s short |
| db | 196,410 · 0.93 ms / 406 ms · 0 | 89,803 · 4.54 ms / 25.9 ms · 0 | 2.19x | p99 fails |
| queries (20) | 22,840 · 7.44 ms / 2.94 s · 0 | 10,439 · 44.9 ms / 116 ms · 0 | 2.19x | p99 fails |
| fortunes | 144,088 · 1.37 ms / 472 ms · 0 | 67,853 · 6.23 ms / 27.4 ms · 0 | 2.12x | p99 fails |
| updates (20) | 14,760 · 7.51 ms / 4.62 s · 5 timeouts | 1,655 · 35.6 ms / 112 ms · 502 errors | 8.9x | p99 and errors fail on both sides |
| cold start | 23 ms | 39 ms | | met |
| RSS | 80 MB | 586 MB | 0.14 | met |

Run B: latest main 18a03378. The host was overloaded by other work (load average 53-110), so this
run measures less than run A and is not compared with it.

| Test | Gizlang + PostgreSQL | Bun + PostgreSQL | Gizlang + GizDB |
| --- | --- | --- | --- |
| plaintext (pipelined 16) | 2,320,715 · 1.87 ms / 10.8 ms · 0 | 67,490 · 66.0 ms / 275 ms · 0 | 805,373 · 6.46 ms / 237 ms · 0 |
| json | 220,527 · 1.70 ms / 2.42 s · 0 | 183,750 · 1.95 ms / 188 ms · 0 | 191,450 · 1.49 ms / 345 ms · 0 |
| db | 65,735 · 4.58 ms / 1.17 s · 0 | 52,515 · 7.20 ms / 672 ms · 0 | 2,509 · 33.0 ms / 5.77 s · 101 timeouts |
| queries (20) | 12,161 · 21.1 ms / 2.55 s · 0 | 6,806 · 68.0 ms / 401 ms · 0 | 141 · 440 ms / 964 ms · 0 |
| fortunes | 49,494 · 6.33 ms / 923 ms · 0 | 45,013 · 9.34 ms / 127 ms · 0 | 2,071 · 35.0 ms / 5.00 s · 107 timeouts |
| updates (20) | 5,072 · 24.6 ms / 5.33 s · 57 timeouts | 1,037 · 47.9 ms / 103 ms · 452 errors | 32 · 1.61 s / 5.25 s · 0 |
| cold start | 43 ms | 150 ms | 60 ms |
| RSS | 85 MB | 572 MB | 113 MB |

Run C: gizlang 8c78bf8e (fair channel handoff f28a327d, handed task runs next), `bench/app/techempower/run.giz`.
The bench host's benchmark CPUs are only 12-23, so each side has 4: app 12-15 (4 processes, `POOL=16`),
database 16-19, wrk 20-23; 8 s per path. Host load average 7-27. Same host and layout, before the fix
(origin/main f28a327d^): db 91,191 · 1.60 ms / 3.75 s; queries 15,840 · 6.41 ms / 4.69 s; fortunes 94,854 ·
1.61 ms / 3.12 s; updates 8,569 · 8.22 ms / 4.55 s.

| Test | Gizlang + PostgreSQL | Bun + PostgreSQL | Ratio |
| --- | --- | --- | --- |
| json | 426,090 · 0.94 ms / 4.76 ms · 0 | 257,325 · 1.57 ms / 13.5 ms · 0 | 1.66x |
| db | 135,375 · 3.53 ms / 6.60 ms · 0 | 75,601 · 5.53 ms / 23.4 ms · 0 | 1.79x |
| queries (20) | 17,483 · 28.5 ms / 48.8 ms · 0 | 9,374 · 51.3 ms / 106 ms · 0 | 1.87x |
| fortunes | 120,377 · 4.25 ms / 6.52 ms · 0 | 59,163 · 7.52 ms / 22.8 ms · 0 | 2.03x |
| updates (20) | 10,317 · 46.4 ms / 72.1 ms · 0 | 2,458 · 41.5 ms / 80.2 ms · 7 errors | 4.2x |
| cold start | 104 ms | 115 ms | |
| PSS | 32 MB | 315 MB | 0.10 |

Run D: gizlang ee3eb483 (with Pool.query pipelining f17c2cc8), `bench/app/techempower/run.giz` on the bench CPUs.
The benchmark CPUs are now 6-11 and their SMT siblings 18-23, so each side has two cores (four CPUs):
app 6,7,18,19 (4 processes, `POOL=16`), database 8,9,20,21, wrk 10,11,22,23; 8 s per path. The other
CPUs ran builds (host load average 7-30). Run C used four CPUs on four cores, so compare the two
servers within run D only.

| Test | Gizlang + PostgreSQL | Bun + PostgreSQL | Ratio |
| --- | --- | --- | --- |
| plaintext (pipelined 16) | 1,970,742 · 2.26 ms / 4.49 ms · 0 | 32,589 · 136 ms / 293 ms · 0 | 60x |
| json | 358,319 · 1.22 ms / 2.68 ms · 0 | 240,896 · 2.04 ms / 6.28 ms · 0 | 1.49x |
| db | 195,015 · 2.56 ms / 4.20 ms · 0 | 67,268 · 7.27 ms / 13.8 ms · 0 | 2.90x |
| queries (20) | 11,716 · 42.9 ms / 55.6 ms · 0 | 7,368 · 66.0 ms / 119 ms · 0 | 1.59x |
| fortunes | 128,998 · 3.79 ms / 6.65 ms · 0 | 50,198 · 9.78 ms / 18.8 ms · 0 | 2.57x |
| updates (20) | 7,273 · 69.1 ms / 89.4 ms · 0 | 6,424 · 78.0 ms / 117 ms · 24 errors | 1.13x |
| cold start | 103 ms | 115 ms | |
| PSS | 44 MB | 397 MB | 0.11 |

Gizlang has a lower p50 and p99 on every path, and no errors. On queries and updates the app uses
2.4 and 1.8 of its 4 CPUs, so PostgreSQL on two cores sets those rates.

Where the bar stands, with the work item that owns each gap:

- **p99 on the database tests: met (run C).** Pool lends from a channel; a local channel now hands each
  returned value to its oldest waiter, and that task runs next (runtime/task.c).
- **json at 1.68x in run A, 1.66x in run C.** The kernel sets the limit. Run C layout, 8 s
  (8c78bf8e plus the CPU split in run.giz): Gizlang 420,318 req/s with 105% user and 293% system CPU, Bun
  275,516 with 130% user and 207% system. Per request that is 2.5 µs user and 7.0 µs system for Gizlang,
  4.7 µs and 7.5 µs for Bun. Each request is one read and one send (strace), the minimum without
  pipelining, and the system time is the loopback TCP path that both pay. With no user time at all,
  Gizlang would use 7.0 µs against Bun's 12.2 µs: 1.74x, not 2x. Bun leaves 16% of its CPUs idle.
- **updates errors.** Bun's are its own (read errors and 500s from PostgreSQL deadlocks). Ours are 0 in run C.
- **GizDB.** It is 1-4% of PostgreSQL on the database tests, and one core serves all connections
  (DB-PG-SINGLE-CORE, DB-STATEMENT-COST, STORAGE-RESOURCE-CLAIM-COST).

### Fixes since the first run

The table is measured again when the GizDB rows move; until then each fix records its own check.

| Fix | Check | Before | After |
| --- | --- | --- | --- |
| DB-IN-LIST-PK: `key IN (...)` on an integer primary key probes the key | updates (20), Gizlang + GizDB, under perf | 8 req/s, `vm.apply` over all 10,000 rows | 16 req/s. The UPDATE is now 17% of gizdb; the 20 point reads (DB-POINT-READ-COST) are the rest |
| PG-CLIENT-PIPELINE: `Connection.queryEach` writes every run before reading | queries (20), Gizlang + PostgreSQL | 8,002 req/s, behind Bun (10,446) | 12,847, ahead of Bun (11,072) |
| DB-STATEMENT-COST, step 1 (87d1526f): statements over tables of up to 256 rows read them on the actor's page cache and run resident | fortunes, Gizlang + GizDB | 1,503 req/s | 3,603 |
