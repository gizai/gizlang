# VokDB measurements

Every performance or durability statement about VokDB ([DATABASE](../../docs/internals/database.md)) points
here. Each row names the program, the machine and the commit that it ran at.

Two machines ran these measurements. A section names the benchmark host when it ran there; the others ran on the
development host.

| Machine | CPU | Memory | Storage | Kernel |
| --- | --- | --- | --- | --- |
| Benchmark host | AMD Ryzen 9 5900X (12 cores, 24 threads; 12 of them reserved for benchmarks) | 32 GB | ZFS mirror of two HDDs (hot runs read from memory) | Linux 7.0 |
| Development host | AMD Ryzen AI Max+ 395 (16 cores) | 128 GB | ZFS on NVMe | Linux 6.17 |

## Contents

Durability and operations:

- [Durability: kill -9 while committing](#durability-kill--9-while-committing-roadmap-7-step-2)
- [Unix-domain socket and the data-directory lock](#unix-domain-socket-and-the-data-directory-lock-2026-10-10)
- [Many databases per server: vokdb cluster](#many-databases-per-server-vokdb-cluster-2026-10-10)
- [Per-database limits](#per-database-limits-2026-10-10)
- [TLS and certificate rotation](#tls-and-certificate-rotation-2026-10-10)
- [Verify and salvage](#verify-and-salvage-2026-10-10)
- [Backup and recovery to a point in time](#backup-and-recovery-to-a-point-in-time-2026-10-10)
- [Storage failure](#storage-failure-a-full-disk-turns-the-server-read-only-not-down-2026-10-10)
- [Replication reliability](#replication-reliability)

Query engine and comparisons:

- [SQL parser revision comparisons](#sql-parser-revision-comparisons)
- [Statistics, estimates and EXPLAIN ANALYZE](#statistics-estimates-and-explain-analyze-2026-10-10)
- [Against PostgreSQL 16 over the PG protocol](#against-postgresql-16-over-the-pg-protocol-2026-10-10)
- [10M-row OLAP against PostgreSQL 16 and DuckDB 1.4.1](#10m-row-olap-against-postgresql-16-and-duckdb-141-2026-10-10)
- [Stored functions against PostgreSQL 16](#stored-functions-called-by-a-query-against-postgresql-16-2026-10-10)
- [pgbench TPC-B under READ COMMITTED](#pgbench-tpc-b-under-read-committed-against-postgresql-16-2026-10-10)
- [pgbench -i over COPY](#pgbench--i-over-copy-against-postgresql-16-2026-10-10)
- [Oracle compatibility](#oracle-compatibility-against-oracle-database-free-23-2026-10-19)
- [Column kernels: SIMD](#column-kernels-simd-2026-10-11)
- [Executor structure after SIMD](#executor-structure-after-simd-2026-10-11)
- [TPC-H SF0.1](#tpc-h-sf01-all-22-queries-against-postgresql-16-and-duckdb-141-2026-10-11)
- [TPC-H SF1](#tpc-h-sf1-all-22-queries-against-postgresql-16-and-duckdb-141-2026-10-11)
- [Roofline: logical full-scan model](#roofline-logical-full-scan-model-2026-10-11-vokdb-roofline-bench)
- [Run the suites](#run-the-suites) and [Published](#published)
- [Data Studio at 100M rows](#data-studio-at-100m-rows-2026-10-28)
- [Data Studio at 100M rows: the suite and live changes](#data-studio-at-100m-rows-the-suite-and-live-changes-2026-11-05)
- [vokdb migrate copy from StarRocks](#vokdb-migrate-copy-from-starrocks-2026-10-28)
- [GBM-perf: gradient boosting against xgboost and LightGBM](#gbm-perf-gradient-boosting-through-pgmltrain-against-xgboost-and-lightgbm-2026-10-17)

Native execution harnesses:

- [Lane widths: lanes.vok](#lane-widths-lanesvok)
- [Native dirty-cell publication](#native-dirty-cell-publication)
- [Statistical analytics harness](#statistical-analytics-harness)
- [Native cold capacity configurations](#native-cold-capacity-configurations-unmeasured) (not measured)

## SQL parser revision comparisons

### Drop a column over 33.75 million stored rows (2026-11-09)

At `9214c0e21`, a release build of the embedded `Database.run` path opened an isolated copy of 33,752,950 real rows
with a text primary key, a timestamp and two text payloads. Its resource policy was 512 MiB. Dropping one payload
while retaining the primary key took 62 ms. Opening the database, dropping the column, checking the count and
checkpointing took 3.29 s in one process, with a process peak RSS of 824,580 KiB (805 MiB). The checkpoint took 990 ms.
The host was the benchmark host listed above; this was one acceptance run, not a statistical speedup comparison.

A separate process reopened the changed database. Its 33,752,950 rows, minimum and maximum timestamps, total primary-key
text length (742,950,554) and total remaining-payload text length (573,798,630) matched the unchanged source copy.
The schema had three columns after the drop. This covers the stored segment-preserving case; dropping a key and every
possible dependency are separate cases. The data and raw measurement files stay outside git.

The same source copy's 12-hour range selected 18,826 rows and returned a sum of text lengths of 65,500,880. Three
separate process-first queries after `POSIX_FADV_DONTNEED` requests took 701, 246 and 249 ms, excluding database open.
The best was 246 ms. The advisory calls do not prove eviction from a filesystem's own cache, and opening took
1.96–3.29 s, so these are not a physical cold-cache or an end-to-end sub-500-ms claim.

### A cohort join over 33.75 million stored rows (2026-11-10)

The same 33,752,950-row usage projection, with 47,439 checkout rows and 826,422 principal rows, was loaded into an
isolated database. Two four-day UTC cohorts (November 1–5 and 5–9) contain 263 qualifying checkouts. The query LEFT
JOINs each checkout to its user's preceding 24 hours, counts unblocked usage, then aggregates payment status by period,
country group and usage bucket. Its 18 aggregate rows match a read-only query of the source warehouse.

The preserved release server took 8,052.874, 7,591.391 and 7,409.090 ms. After byte-range string membership, temporal
bounds shared by resident and stored joins, carrying the residual conditions through join reduction, and applying cheap
bounds before text membership, `f768dd88c` took 2,769.756 ms on its first query and 1,502.199 / 1,538.078 ms warm.
The best of three was 1,502.199 ms, meeting the warm two-second target for this snapshot. These are PostgreSQL-wire
statement times from a release server limited to four CPUs and 4 GiB; they are not physical cold-cache measurements.
The historical 258-checkout / 9.2-second run used another snapshot and is not this comparison's baseline.

The reduced usage scan returns 14,055 candidates and its semi join retains 1,582 rows. The scattered timestamp layout
still inspects 33,752,951 work rows; the gain comes from reducing text hashes and join state, not from skipping all
historical storage. An expanded EXPLAIN ANALYZE measured 1,811 ms total, including an 898 ms usage scan. The data and
raw outputs stay outside git.

`bench/db/engine/parse.vok [ROUNDS]` measures twelve SQL shapes: point reads, grouping, joins,
CTEs, windows, writes, DDL, casts and function calls. It warms the complete set 100 times,
then takes seven samples of ROUNDS passes (default 2000, or 24000 statements per sample).
Each sample prints process CPU microseconds, wall milliseconds, peak resident bytes and
a checked result checksum. The checksum checks result consumption, not SQL execution.

For a revision comparison, copy the same harness into frozen source exports of both
revisions and build both with `bin/vok build --release`. Alternate their order on the
same reserved host, pinning each parser process to one of its benchmark CPUs. Compare process medians and report their spread; do not
interpret a shared-host wall-clock difference as a parser regression.

Pair this with `bench/db/engine/olap.vok DIR ROWS` for the execution path. Its thirteen
queries cover filters, aggregates, grouping, ranges and vector distances. Record the
kernel warm-up and linked-unit state: an executable with no kernel compiler or linked
units measures its interpreter, which is a different execution mode.

`olap.vok DIR ROWS existing 100` reuses the seeded database and runs each query 100 times
per timed sample. Each printed time is for that whole batch; divide by 100 for a query.
Use this to resolve differences hidden by the 1 ms clock. Keep the database, repeat count,
linked kernels and CPU allocation the same across revisions. The default still loads a
fresh database and runs each query once per sample.

## Run the suites

The comparisons with DuckDB and PostgreSQL are the suites `db/clickbench`, `db/ssb`, `db/tpch` and `db/olap`. Each one
measures with the programs of this folder and publishes its rows in `bench/results/db/SUITE.json`; that file is the
only place of their numbers ([BENCHMARKS](../../../vok/docs/operations/benchmarks.md#recording-a-result)). From a clean
checkout:

```sh
bin/vok bench/db/data.vok all      # the server and the data: about 60 GB, an hour or more (most of it the downloads)
bin/vok bench run db/olap          # one suite, printed beside its published rows
bin/vok bench record db/clickbench # measure and merge into bench/results/db/clickbench.json (a commit on main)
```

`bench/db/data.vok` is the one owner of the paths. Its steps are `vokdb` (a `--release --warmup` build of
`db/pg/main.vok`, so the kernels are linked, and `vokdb.commit` beside it), `olap`, `tpch1` and `tpch10` (DuckDB's
`dbgen`), `ssb10` (ssb-dbgen at its pinned commit) and `clickbench` (the first 10 million rows of ClickBench's
`hits.tsv`). It needs curl, psql, gzip, git, cmake and a C compiler; the PostgreSQL rows need a PostgreSQL in
`/usr/lib/postgresql`.

| Variable | Default | What |
| --- | --- | --- |
| `VOKDB_BENCH_DATA` | `~/vokdb-bench` | the data and the server build |
| `VOKDB` | `$VOKDB_BENCH_DATA/bin/vokdb` | the server measured: `$VOKDB.commit` names its commit, or a toolchain release's `release.json` beside its `bin/` |
| `DUCKDB` | DuckDB 1.5.6 of `tools/duckdb.vok`, in `$VOK_CACHE/tools` | the DuckDB compared with (pinned by SHA-256) |
| `VOK_CPUS` | every CPU | the CPUs both engines run on |
| `VOKDB_BENCH_ROUNDS` | 3 | the rounds of one set of `bench/db/engine/hot.vok` |

`bench/db/engine/hot.vok clickbench|ssb10|tpch10` times each query of a suite's `queries.sql` on VokDB and DuckDB. A
round starts a fresh server and runs each query 4 times in one session of each engine: one warm run, then the best of 3.
A value is the best of 3 rounds. A second set of 3 rounds then runs on the same host, and each row's note gives its
value: that is the spread of the number.

A record merges a lines file only: the `bench-head` lines (the commit the server was built from, whether its tree was
clean, the machine and the day), then the `bench` lines. `vok bench record` refuses a file whose commit is not on
origin/main or whose tree had changes, so every published row can be built again from its commit. A benchmark host
runs the programs and writes the file; the checkout then records it:

```sh
bin/vok bench/db/engine/hot.vok clickbench > clickbench.lines    # on the benchmark host, on its benchmark CPUs
VOK_BENCH_REPORTED=clickbench.lines bin/vok bench record db/clickbench
```

The published rows are in [Published](#published) below.

Two more measurements take their own forms:

- **ClickBench's own harness**: `bench/db/clickbench/vokdb/` is VokDB's folder in ClickBench's layout, and
  `bench/db/clickbench/official.vok WORK MACHINE vokdb duckdb` runs ClickBench's driver on the full 100M rows for VokDB
  and DuckDB 1.5.6 on one machine ([its README](clickbench/vokdb/README.md)). Nothing is submitted; its results are
  self-measured until ClickBench accepts them.
- **pgbench** (`db/pgbench`) has no venue that publishes results, so its rows are self-measured: the suite starts VokDB
  and a private PostgreSQL 16 itself, with the script, scale, client counts and duration of its method.

Two traps of these numbers:

- A server with no kernels (a bare `vok build --release`, not the `vokdb` step's `--warmup` build) runs every filter on
  the interpreter: ClickBench Q2 takes 6.3 ms there and 1.9 ms with kernels.
- In one session the queries before a query change its time: TPC-H SF10 Q4 takes 57 ms alone and 131 ms after Q1-Q3, on
  either build. Compare two builds in the same hour, in the same order.

### Published

Self-measured on 2026-11-05 (UTC) on the benchmark host (AMD Ryzen 9 5900X, 32 GB, Linux 7.0), on its 12 benchmark CPUs,
VokDB at 2f20d041b (a `--release --warmup` build) against DuckDB 1.5.6. In the hot suites (ClickBench, SSB, TPC-H
SF10) each value is the best of 3 rounds. A second best of 3 rounds ran right after on the same host, and each row's
note gives it.
The spread of the geometric means between the two sets:

| Suite | Spread |
| --- | ---: |
| ClickBench 10M (`clickbench.json`) | +1.9% |
| SSB SF10 (`ssb.json`) | +0.7% |
| TPC-H SF10 (`tpch.json`, `sf10-*`) | −1.5% |

The same build, host and day measured TPC-H SF1 against PostgreSQL 16 and DuckDB (`tpch.json`; the median of 5 runs
after a first, and every answer equal to DuckDB's), the 10M-row OLAP queries (`olap.json`) and pgbench (`pgbench.json`;
one 8 s run for each client count, fsync on in both servers).

The numbers of 2026-10-31 (one table merged by hand from separate runs, folders loaded from Parquet exports) are
history and are no longer in any file.

### Bytes read at 100M rows (2026-10-30)

`bench/db/clickbench/reads.vok DIR [FIRST LAST]` prints, for each ClickBench query, the bytes VokDB reads from a database
DIR (rchar of the process, every read call) against the bytes the query needs: the sum of a full read of each column it
names. Each query and each column's baseline runs on a fresh open, so nothing is held in memory before it. Queries 1-40
on ClickBench's 100M hits at `VOK_MEMORY_LIMIT=10737418240`, those that read
twice taken again at 67b1e96e:

- Ratio about 1 (0.97-1.12): Q2-Q6, Q8-Q19, Q21-Q24, Q26, Q28, Q30-Q33, Q36. Q11, Q12 and Q22 (1.08-1.12) filter a text
  column with `<> ''` and were not taken again.
- Under 1, blocks skipped by zone maps: Q20 0.64, Q25 and Q27 0.72, Q37-Q40 0.00-0.01 (CounterID = 62).
- Over 1, by design: Q34 and Q35 (GROUP BY URL ORDER BY count(*) DESC LIMIT 10) read URL 2.7 times, and Q29 (GROUP BY a
  REGEXP_REPLACE of Referer) reads Referer 2.3 times. The most counted groups of a text key that does not fit the
  statement's memory come from three reads (`prunedCounts` in `db/sql/exec/exec.vok`), not from all its groups held.

The cap: a query reads at most 1.15 times the bytes it needs, except a text key's most counted groups past the
statement's memory, which read at most three times. Before 67b1e96e, a first `column <> ''` read the column's text blocks
twice (Q13, Q14, Q15, Q26, Q28, Q31, Q32 at 1.4-2.0). Q41-Q43 are not measured: each open and close of the database in one
process keeps memory, and about 80 opens end at the limit.

### Memory and recovery past memory (2026-10-30)

On the benchmark host, a server under `VOK_MEMORY_LIMIT`, RSS from `/proc`:

| Case | Result |
| --- | --- |
| ClickBench 100M hits at 2.6 GB (the groups-to-memory ratio of 1B rows in 31 GB) | open 8.3 s, idle RSS 684 MB; Q1-Q43 peak RSS 2,352 MB, no query out of memory; Q19, Q23 and Q33 over 120 s |
| Keyed table, idle after a checkpoint | 242 MB at 10M rows, 244 MB at 40M |
| Update of 1M of 10M keyed rows | RSS 1,285 MB, 924 MB after the checkpoint |
| 16 rounds of that update and a checkpoint, at 8 GB | 78 segments each round, RSS 1.1-1.5 GB without growth (before 83e01512: 2 more segments a round, 2.4 GB at round 16) |
| Recovery after `kill -9` of a server with 8 writers | 276 ms; 180 ms after a 4M-row load |

The RSS of the update rounds is mostly the allocator's kept large blocks (at most 2 GiB and 10 s, given back under
pressure) and the merge's working memory. Neither grows with the rounds.

### Data Studio at 100M rows (2026-10-28)

`bench/db/studio/queries.sql` holds the statements `app/view.vok` writes for each action of Data Studio, on ClickBench's
100M hits (a VokDB folder and a DuckDB file of the same rows), with `VOK_MEMORY_LIMIT=10737418240`. The URL
column does not fit the cells' budget, so a query that reads it reads its blocks again. Hot, the 12 benchmark CPUs, VokDB
with one-buffer dictionaries (DB-TEXT-DICT-ONE-BUFFER) against DuckDB 1.5.6, in ms. Before is the time before the change
that fixed the action: Q3, Q4, Q6, Q9, Q10 and Q11 before c4d1b440, Q1, Q2 and Q5 at the start of the work, the others
after c4d1b440:

| Action | Before | VokDB | DuckDB |
| --- | ---: | ---: | ---: |
| Q1 open: the count of the rows | 0.2 | 0.2 | 0 |
| Q2 open: the first window | 4.8 | 4.7 | 30 |
| Q3 scroll to the middle | 39,495 | 4.6 | 35 |
| Q4 scroll to the end | over 90,000 | 0.4 | 21 |
| Q5 sort by a column | 573 | 431 | 274 |
| Q6 sorted, scrolled down | 22,900 | 731 | 1,179 |
| Q7 filter: the count | 2,147 | 503 | 598 |
| Q8 filter: the first window | 289 | 227 | 671 |
| Q9 column head of a number column | error after 17,000 | 279 | 253 |
| Q10 its histogram | over 60,000 | 687 | 259 |
| Q11 column head of a text column | out of memory | 402 | 488 |
| Q12 its top values | 943 | 220 | 529 |
| Q13 pivot: two axes and two measures | 387 | 393 | 225 |
| Q14 group level | 157 | 142 | 44 |
| Q15 time chart by day | 90 | 66 | 35 |
| Q16 filtered pivot | 4.2 | 4.8 | 6 |

The geometric mean is 0.623 of DuckDB's time (9 of 15 at or below it), and every action is under 1 s. Q7 was 1,243 ms
before one-buffer dictionaries: the decode of a URL dictionary made an object an entry and copied the bytes, so twelve
cores did 6.7 cores' work, waiting on memory. Now a block's dictionary is read where it lies and `%google%` searches it
once: 3.0-3.3 s of CPU, where it took 10.4 s. Liveness: while Q7, Q5 and Q10 run, another connection's `SELECT 1` (with its connect) took at
most 136, 43 and 432 ms on the host's 6-core shell.

An import from Data Studio ends in `COPY table (columns) FROM STDIN WITH (FORMAT csv)` (`db/workbench.vok` Session.load).
The same statement over the 100M hits, which DuckDB writes as CSV into its input (a table of ClickBench's columns
without NOT NULL, since an empty field is NULL), on the 12 benchmark CPUs at `VOK_MEMORY_LIMIT=10737418240`:

| Rows | Time | Rows a second | Peak memory | Folder | Another connection's `SELECT 1` |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000,000 | 115.7 s | 86k | 1.3 GB | 2.4 GB | at most 169 ms |
| 99,997,497 | 1,072.6 s | 93k | 1.7 GB | 22 GB | at most 105 ms |
| 99,997,497 at 628a0c2c | 593.1 s | 169k | 1.5 GB | 22 GB | at most 248 ms |

The load commits in chunks, so its memory does not grow with the rows. The first two rows are before 60ba2b12, when a
CSV part with a quote made a Value a field. The last is the same load with its check query bounded,
2026-10-29. From a file of 2M hits rows (1.9 GB, every field quoted), sent as a Data Studio
import sends it (`bench/db/studio/load.vok`: `COPY FROM STDIN`, the file streamed a piece at a time): 7.1 to 7.9 s, about
250 MB a second, with 43 s of server CPU, at 750009ef (8.1 to 8.4 s at 36162099; 13.1 s and 59 s of CPU at 60ba2b12). A
streaming load takes one batch a call, so the next batch parses while the server reads the frames after it, and a batch
is sized to parse in one round. A quoted TIMESTAMP or DATE reads as its type, and a part sizes its field bounds once. A
staged batch no longer waits for its run files' fsync (the COMMIT does), and large dictionaries sort and FSST-encode on
every core. Per 70k-row chunk the server's thread still stages for about 80 ms (column concatenation 32-40 ms, encode
30-40 ms) while it reads no frame.

A whole import through the Desk: `bench/desk/import.vok ROWS DIR`, built with `--release`. It posts a CSV of 105 columns
(a third of them quoted text) from a client on its own thread to a VokDB server on its own thread. The Desk streams the
body, parses it, maps its columns and writes the normalized file to the Drive's `Imports/`; the Run then sends that file
with `COPY FROM STDIN`. The bench then loads the same file alone, so the difference is the Desk's part. On the 16
CPUs set apart for benchmarks, at bfdb6428:

| Rows | CSV | Import end to end | COPY of its file alone | Desk's part |
| ---: | ---: | ---: | ---: | ---: |
| 400,000 | 501 MB | 3,358 ms, 149 MB/s | 2,177 ms, 230 MB/s | 1,181 ms, 424 MB/s |
| 800,000 | 1,032 MB | 6,885 ms, 150 MB/s | 4,553 ms, 227 MB/s | 2,332 ms, 443 MB/s |

The 800,000 row is the middle of three runs: 6.6 to 7.7 s end to end. The Desk's part varied most (1.7 to 3.0 s); it
parses the upload on one core, then the COPY runs on about 10 (`profile.vok --timeline`). The Desk's part comes before
the COPY, not beside it. The peak memory of the process was 3.9 GB and 4.5 GB: it grows by the CSV that the bench itself
holds, not by the rows the Desk streams.

The bench now streams its upload (16 pieces of 2,000 rows sent in turn on a chunked request, made before the clock starts),
so it holds 32,000 rows and runs at any size. On the 12 benchmark CPUs of the benchmark host, its data folder on ZFS (`/scratch`), at
3fc01416 with the newKeys padding of e931ff53, the host's other work at a load of 4.7 to 16:

| Rows | CSV | Import end to end | COPY of its file alone | Desk's part | Peak memory |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 400,000 | 452 MB | 5,398 to 6,842 ms, 66 to 83 MB/s | 2,944 to 3,389 ms | 2,454 to 3,530 ms | |
| 800,000 | 905 MB | 13,463 ms, 67 MB/s | 7,334 ms, 123 MB/s | 6,129 ms | 1.7 GB |
| 100,000,000 | 113 GB | 1,484 s (24.7 min), 76 MB/s | 981 s, 115 MB/s | 504 s | 4.2 GB |

All 100M rows went in: 39 GB of data and the 44 GB file in `Imports/`. Before 3add5198 each row took `Table.newKey`, whose 4
random bytes repeat about once in 100M rows made at this rate, and a repeat failed the whole COPY on the primary key; an
import now keys its rows by one key and a count (`Table.newKeys`). In a profile of 400,000 rows, half of the Desk's part
was the wait in `Writing.keep` for the file to be durable (1.25 s of 2.45 s, ZFS), and the CSV parse was 0.5 s: 9% of the
import, so a parallel parse would gain at most that.

### Data Studio at 100M rows: the suite and live changes (2026-11-05)

`bench/db/studio/suite.vok` publishes these actions in `bench/results/db/studio.json`, so `vok bench run db/studio`
compares a new build with them. `run.vok` measures them on a served folder (`STUDIO_VOKDB_PORT`) and adds live changes:
a row added as Studio's insert sends it, then the count and first window, the sorted window and the pivot read again,
the slowest of 10 changes. The folder was loaded again by `COPY FROM STDIN` (the 10/30 folder's format no longer opens).
The runs had the host at a load of 2 to 17 (a Windows toolchain build beside them), and the published value is the best
of 3 runs of build 47e4b89a.

- Each live change is under the goal. The first read of a view after other actions is not: the actions before had
  evicted its columns, and full cells keep a refused column only after the next eviction makes room (`ColdMeter.wanted`),
  so a view takes two reads to be warm again (the sorted window took 3.7 to 4.7 s on its first). `run.vok` reads each
  view twice before the changes.
- Q6, Q7 and Q10 are over 1 s, where they were under it on 10/28 (a quiet host, the earlier folder). A Q6 profile: half of
  each run is `pread` on 0.1 to 0.4 busy threads, the blocks of the 105 columns of the 200 rows it shows, read again on
  each run because the cells do not keep them; the other half is `rawTop` over 100M keys on about 4 of the 12 threads.

## vokdb migrate copy from StarRocks (2026-10-28)

`bench/db/migrate/stream.vok [ROWS [OPTION...]]`, built with `--release`, runs `vokdb migrate copy` (Migrate.run) of a keyed
table of 8 columns from a local server that answers as StarRocks's SQL API does. Options after ROWS go to the command:
`--max-pages N` stops the copy before its verification, so it times the copy alone. 200,000 rows on the 12 benchmark CPUs
of the benchmark host, at 58b8905c:

| Run | Before | After |
| --- | ---: | ---: |
| Copy | 6.4-6.8 s | 4.3-5.2 s |
| Copy and verification | not measured (keyset pages) | 5.2 s |

Before, the source's reads, the decoding and the target's writes ran on one thread, and a verification sent one query a
page on each side, each sorting the rest of the table. The rest of the copy's time is the target's row path: each page
is an INSERT and its cursor in one transaction, which a bulk load does not take today.

## Durability: kill -9 while committing

`vok bench/db/reliability/crash.vok VOKDB DIR [LOOPS]`, with VOKDB built from `db/pg/main.vok`. Each
loop starts the server on the same directory, runs 4 connections committing 3-row
transactions (and in one loop of 7 a CHECKPOINT), sends SIGKILL after 5 to 150 ms, restarts
and checks the loop's rows: an acknowledged transaction must be there whole, one in flight whole
or absent, nothing else present. The check fails when replies are sent before the sync (tried
by changing the server to reply at once: round 0 lost an acknowledged transaction).

The published results are `bench/results/db/reliability.json`: `vok bench show db/reliability` prints them, and
[vok.sh/docs/operations/benchmarks](https://vok.sh/docs/operations/benchmarks) shows them. `vok bench run db/reliability` measures them again.

## Statistics, estimates and EXPLAIN ANALYZE (2026-10-10)

Each table keeps column statistics in the same form as PostgreSQL's ANALYZE (`db/core/stats.vok`). They are
taken from a random sample of 30,000 live rows, or from every row when the table is smaller. For each
column they hold:
- the NULL fraction;
- the number of distinct values (Haas–Stokes);
- up to 100 most common values with their frequencies;
- a 100-bucket histogram of the other values.

`Engine.apply` takes them again in the commit that brings a table past 50 + 10% changed rows. An open
takes them for every table, since they are not stored. `db/sql/exec/optimize.vok` estimates from them:
- `=`, ranges, `BETWEEN` (as PostgreSQL's range pairing), `IN`, `IS [NOT] NULL`, `AND`, `OR` and `NOT`
  on columns traced through filters, projections, joins and grouping keys;
- equi-join size as 1 / max(distinct);
- groups as the product of the keys' distinct values.

Conditions on anything else keep the old fixed fractions. A secondary-index lookup that would find over
2% of a table of more than 1,000 rows becomes a scan. With 200k rows, an index finding 10% took 8.5 ms
against a scan's 3 ms; at 0.1% it took 0.05 ms against 0.8 ms.

`EXPLAIN ANALYZE` adds each node's actual rows and time and the query's total. Each subtree runs alone,
repeated until 10 ms or 100 runs and averaged, because the clock counts milliseconds.

Estimates against actual rows, 200,000 rows (`id`, `c = g % 1000`, `a = g % 10`, `d = g % 365`,
`s = 's' || g % 7`, `n` NULL in every fourth row), joined to a 1,000-row `dim`:

| Query | Estimate | Actual |
| --- | ---: | ---: |
| `n IS NULL` | 50,164 | 50,000 |
| `a = 3` (has an index; planned as a scan) | 20,000 | 20,000 |
| `c = 7` (index lookup) | 193 | 200 |
| `n > 150000` | 37,804 | 37,500 |
| `d BETWEEN 100 AND 130` | 17,016 | 16,988 |
| `s IN ('s1','s2')` | 57,142 | 57,144 |
| `f JOIN dim ON c = id WHERE r = 'r1'` | 40,000 | 40,000 |
| `GROUP BY a` | 10 | 10 |

The cost on writes was measured with 8 threads, alternating the 5f11598+d74b773 build and this one on a
host at load 12–24:

| Measure | 5f11598+d74b773 | This build |
| --- | --- | --- |
| 1M-row `INSERT ... SELECT`, median of 5 | 2.55 s | 2.57 s |
| TPC-B, scale 10, 8 clients, 30 s, median of 5 | 483 tps | 462 tps |

That TPC-B difference is within this host's spread of 178–557 tps. ANALYZE of the 1M-row table takes
17 ms. The first version took 3.8 s: a push into `samples[c]` of a `Vec<Vec<Value>>` copied the inner
vector. `tests/db/stats.vok` covers:
- the column statistics;
- the estimates above;
- the switch from an index to a scan;
- EXPLAIN ANALYZE;
- statistics that follow deletes and are taken again on reopen.

## Unix-domain socket and the data-directory lock (2026-10-10)

Unix-domain socket:

- `vokdb --socket DIR` also listens at `DIR/.s.PGSQL.<port>`, PostgreSQL's
  unix_socket_directories, so `psql -h DIR -p PORT` and libpq connect there.
- `--bind none` turns TCP off and leaves the socket alone. An isolated app then reaches its
  database only through a file in its own folder.
- `vokdb cluster` takes the same two flags.
- A socket file that nothing answers at, left by a killed server, is replaced at start. One
  that answers is refused: "in use by another server".
- A path over 107 bytes is refused with that reason.

Data-directory lock:

- vokdb, `vokdb verify`, `vokdb salvage` and `vokdb cluster` (on its root) take
  `DIR/LOCK` (flock, File.lock).
- A second process on the same directory exits 1 with "DIR is in use by another vokdb
  process". Before this, two engines could write one log.
- The lock goes with the process however it ends: after kill -9, the next start on the
  directory succeeds and keeps every acknowledged row.

Checked:

- tests/db/pg.vok pgProtocol (a second server on the directory is refused) and pgSocket:
  - TCP off, the socket alone: table, insert, select;
  - TCP and the socket with 4 threads: a row written at the socket is read over TCP;
  - a second server at the socket is refused.
- tests/db/cluster/scenarios.vok killedServer: kill -9 of a vokdb leaves its socket file. While it ran,
  a second vokdb on its directory exited 1. The next one starts at the same socket and keeps
  the row.
- By hand with psql -h DIR (libpq):
  - a second vokdb, verify and a second cluster were each refused while the first ran;
  - after kill -9 the restart kept the row;
  - `cluster --bind none --socket` served CREATE DATABASE and a query.

Not yet:

- sdk/postgres (vok/sql/postgres) connects only over TCP. libpq's rule (a host starting with "/"
  is the socket directory) is a 3-line change there. It was handed to the SDK owner because
  compiler/sdk_sources.vok is regenerated with it.
- A clean stop (SIGTERM) also leaves the socket file. The next start replaces it.

## Many databases per server: vokdb cluster (2026-10-10)

`vokdb cluster --root DIR --port 5432 --idle 5m` serves every database under DIR on one port.

How it works:

- Each database runs in a vokdb process of its own, started at its first connection and stopped
  after `--idle` with no connections. An idle database costs no memory.
- The router reads a client's startup message and relays the connection to that database's
  process, which authenticates it (the cluster password through VOKDB_PASSWORD, or the
  database's own roles).
- On the cluster's own database, `postgres`, the router answers these statements itself, in
  the simple and the extended protocol:
  - CREATE DATABASE [WITH CONNECTION LIMIT n];
  - DROP DATABASE [IF EXISTS] x [WITH (FORCE)];
  - ALTER DATABASE x RENAME TO y | CONNECTION LIMIT n | SET statement_timeout / vokdb.quota / vokdb.memory;
  - `SELECT datname FROM pg_database`.
- Limits go to x.conf and reach the process as flags when it next starts. An idle process
  restarts at once.
- `vokdb serve` holds one database. There, CREATE DATABASE and DROP DATABASE fail with 0A000
  and name `vokdb cluster`: a statement that did nothing let all database names share one set of tables.
- A login with no role of its own runs as the bootstrap superuser `postgres`, as after initdb.
  The role `postgres` exists before any statement stores it, so `GRANT x TO postgres` works.

Isolation: one database's process holds only its own directory, so the item "app1 could read
another app's tables in a shared server" cannot happen. Names are lowercase identifiers, so
never paths. A statement sent before the password reaches the process, not the router (tested).

Measured on this machine (load average 12–14 from other sessions):

| What | Result |
| --- | --- |
| 1,000 databases created in one psql session | 1,001 directories, 5.0 MB on disk |
| First connection + CREATE TABLE + INSERT, each of the 1,000 | 44 ms (psql alone: 14 ms) |
| Router RSS with 1,000 databases | 11.6 MB, the same after every process stopped |
| A running database's process | 7.3 MB RSS (44 at once: 323 MB) |
| After `--idle 2s` with no connections | 0 processes |
| Reopening a stopped database + SELECT | 24 ms; a running one: 19 ms |
| pgbench -S -c 8, router vs the same process alone | 23.6k vs 25.3k tps (-7%) |
| pgbench TPC-B -c 8 | 273 vs 296 tps (fsync-bound; within run-to-run noise) |

Failure checks:

- kill -9 of a database's process: the router reports it ("exited (signal 9)"); the next
  connection starts it again with every acknowledged commit.
- kill -9 of the router: every process exits, because its stdin ends. None is left behind.
- kill -9 of a standalone vokdb under pgbench -n -c 8, three times in a row: each time the sums
  of the account, teller and branch balances equal the sum of the history deltas, and no
  acknowledged history row is missing (851/852, 1708/1709, 2606/2607 seen/kept).
  - pgbench without -n truncates pgbench_history at every start. Its balances then no longer
    match history: a first reading here looked like data loss and was not.

Tests: `vok test db` (tests/db/cluster/scenarios.vok pgCluster):

- create, list, rename and drop;
- a table in one database is unseen in another (42P01);
- CONNECTION LIMIT (53300) and statement_timeout (57014) reach the process;
- a setting changed while busy applies after idle, and the data is kept;
- DROP of a database in use: 55006 after 5 s as in PostgreSQL; with FORCE, it ends the sessions;
- bad names (`"../x"`, `"App"`) give 42602; a wrong password gives 28P01; an unknown database
  gives 3D000;
- a DROP sent before authentication changes nothing.

Not yet:

- TLS at the router: it answers SSLRequest with N, and a database's process can do TLS alone.
- CancelRequest routing.
- Every role that can log in to `postgres` administers the cluster.

## Per-database limits (2026-10-10)

For now each app runs its own vokdb with these limits:

| Limit | How | Past it |
| --- | --- | --- |
| Disk | `--quota 2G` | read-only, 53100 / 25006 (above) |
| Sessions | `--max-connections 100`, counted exactly across every loop thread | FATAL 53300 "sorry, too many clients already" |
| Statement time | `--statement-timeout 30s`, the default of `SET statement_timeout`; checked per morsel of every pipeline and per PL/pgSQL loop turn | 57014, and the transaction is aborted |
| Memory | `VOK_MEMORY_LIMIT` of the process | the query fails with 53200 and the server goes on (a query runs in a task of its own) |

Checked with psql at `--statement-timeout 300ms`:

- an equi-join of 20,000 x 20,000 rows on `v % 7` ended with 57014 after 0.33 s;
- `DO $$ BEGIN LOOP END LOOP; END $$` ended the same way after 0.32 s;
- after `SET statement_timeout = 0` the next statement ran to its end.

Tests: `vok test db` (tests/db/pg.vok pgLimits) over one loop and four:

- the fourth session is refused, and closing one admits another;
- a correlated subquery over 400M pairs and an endless loop each end with 57014 within 3 s;
- an aborted transaction gives 25P02 until ROLLBACK;
- SHOW reports the value, and SET in one session leaves another's alone.

Found on the way:

- **Runtime defect, found 10/10.** A task that a long-lived task spawns and
  joins keeps its record until the parent ends (runtime/task.c forget_children). The
  server's loop never ends, so it keeps one record per query that runs in a task: RSS grew
  208 → 361 → 517 MB over three 5-second pgbench runs of a scanning query (about 2.1 KB per
  query). Constant-row queries no longer spawn, which covers every PL/pgSQL expression such as
  `i < n`. A 300,000-turn loop now stays at 7.7 MB RSS and takes 17 µs a turn, against
  1.77 GB and 20 µs before; under 256 MiB it used to take the whole server down with R011. The
  rest needs the runtime fix.
- A join whose only condition is non-equi (`x.v < y.v AND x.v + y.v = 7`) builds the whole
  cross product: 20,000 rows each side ran out of 256 MiB. This is for the optimizer item (11).

## TLS and certificate rotation (2026-10-10)

`vokdb --tls-cert chain.pem --tls-key key.pem [--tls-require yes]`.

- A client's SSLRequest gets S, and the connection moves to a task of its own. That task does
  the handshake and the encryption, so a slow or hostile handshake never holds the engine's loop
  or a forwarding loop. The task relays to a plain loopback session of the server, which it opens
  with a token hello so the session counts as secure.
- The certificate files are read for every new TLS connection. Replacing them rotates the
  certificate with no restart, and sessions already open go on.
- With `--tls-require`, a session that did not ask for TLS gets FATAL 28000.
- SCRAM password authentication runs inside TLS unchanged.

Checked with psql 16:

- `sslmode=verify-full` with the test CA gives TLSv1.3, TLS_AES_256_GCM_SHA384.
- After the files were swapped to a certificate of another CA, a new psql trusting the old CA
  failed "certificate verify failed" and one trusting the new CA connected, with no restart.
- `sslmode=disable` under `--tls-require` was refused, and a wrong password over TLS was refused.

| pgbench -S, 8 clients, `--threads 4`, scale 1 (load average 23) | tps |
| --- | ---: |
| plain | 222,378 |
| `sslmode=require` | 140,628-166,359 (three runs) |

The relay costs about a third of the select-only rate (one more hop through the loopback and
a task per connection). Terminating TLS inside the forwarding loops would remove the hop. That
is to do if remote clients become the bulk; the VokCloud apps connect on the same host.

Tests: `vok test db` (tests/db/pg.vok pgTls) runs over one loop and over four:

- the plain session is refused (28000);
- a client trusting the wrong CA fails, and one trusting the right CA (name localhost) queries;
- after the files are swapped, the old CA fails, the new one works, and the earlier session still
  answers.

The certificates in tests/db/tls are test-only.

## Verify and salvage (2026-10-10)

`vokdb verify --dir DIR` (a stopped database) opens it without writing anything: a torn tail is
reported, not cut. It replays the log and checks the following:

- stray files;
- every table's primary key and unique indexes for duplicates;
- NOT NULL columns, CHECK constraints and foreign keys, by SQL on the opened state.

It exits 1 on a problem. A damaged log mid-file or a gap between log files makes a normal open
refuse, by policy: a commit after a hole could depend on the lost one.
`vokdb salvage --dir DIR --keep COPY` is the operator's explicit way out. It copies every file
to COPY, cuts the log at the first bad frame or gap, and reports the file, the offset and the
bytes cut, then proves the database opens. A damaged MANIFEST or segment is not salvaged: the
answer is a restore from a backup (above).

Tests: `vok test db` (tests/db/verify.vok):

- a clean database passes;
- an orphan row and a failed CHECK, written past the SQL layer, are found;
- a torn tail is noted and the file left as it was;
- a byte flipped in the 8th of 11 frames makes the database refuse to open and verify report it.
  Salvage then keeps the original byte for byte, cuts at that frame's offset, and the database
  opens with exactly the 6 rows committed before it.

On the restored pgbench database (4 tables, 1,001,172 rows, 4,261 log records) verify takes
0.73 s at 959 MB RSS. The RSS is the engine's whole state in memory (item 8, memory).

## Backup and recovery to a point in time (2026-10-10)

- `vokdb --archive DIR [--archive-every 60]` copies the log's closed files to DIR. This happens
  at every checkpoint, and every N seconds that saw a commit (the open file is closed first).
  A checkpoint removes a log file only once it is archived, so a failing archive keeps the log
  and is reported, never skipped.
- Each log record now carries its commit's wall time. The top bit of the timestamp marks the new
  form, and logs written before it still open.
- `BACKUP TO 'dir'` (superuser, outside a transaction) takes an online base backup into an
  empty directory below the `--backups` directory (refused without one; 2026-10-23): a checkpoint, then its MANIFEST, segments and log files, and BACKUP_LABEL.
- `vokdb restore --base B --logs ARCHIVE[,DAMAGED_DIR] --to NEW [--until '2026-10-10 12:00:00+09']`
  builds a new directory. It replays the archived log up to the last commit at or before the
  time; the longer copy of a log file wins, so the damaged directory's newest records are used
  when it is still readable. It refuses a time before the backup and a non-empty target, and
  opens the result once before it reports success.
- A failure exits non-zero.

Tests: `vok test db` (tests/db/pg.vok pgPitr). It takes a backup online, then commits in
phases (a multi-statement transaction, UPDATE and DELETE among them) and notes a time between
phases. It then treats the database as lost. Restoring to each noted time gives exactly the
state committed by then (count, sum of keys, sum of values). Restoring with the damaged
directory too gives the final state, including a commit made after the last archive. Both
refusals are checked.

Measured with vokdb on pgbench scale 10 (1M accounts, a 28 MB segment), `--archive-every 1`:

| Step | Result |
| --- | --- |
| `BACKUP TO` while idle | 88 ms (checkpoint plus a 28 MB copy) |
| TPC-B, 8 clients, 5 s then 3 s, then `kill -9` | archive 11 files |
| `restore --until` a time between the runs | 624 ms; 3,198 commits replayed; `sum(abalance)` equals the value read at that time (59,179) |
| `restore` with the damaged directory, no time | 546 ms; 4,261 commits; balances and history equal the last values read before the kill |

Still to come: a time-driven checkpoint, so an idle database also bounds its log; and backing
up segments off the engine's loop (today the loop copies them, about 3 ms per MB).

## Storage failure: a full disk turns the server read-only, not down (2026-10-10)

Policy (db/server/server.vok storageFailed, storageRetry; `vokdb --quota 10G` caps a database's
files, and past the cap a write fails exactly as on a full disk):

| Event | The client whose commit was in the failed write | Other clients | The server |
| --- | --- | --- | --- |
| log write fails (ENOSPC, EIO) | FATAL 53100 (disk full) or 58030: not committed | outside a transaction: reads go on at the last durable state, writes get 25006; inside one: FATAL, disconnected | read-only; reopens the database every 1, 2, 4 ... 30 s and resumes writes once a 64 KB probe write succeeds |
| log sync fails | FATAL 08007: outcome unknown (after a failed fsync the kernel may have dropped the pages) | as above | as above |
| corrupt log or segment at open | | | refuses to open and names the file and offset (a torn tail with nothing valid after it is cut off) |

Before, a failed sync ended the process (`exit(1)`). `vok test db` (tests/db/pg.vok
pgStorage) proves it over one loop and over four. A 1 MB file of something else nearly fills a
quota of 1 MB + 96 KB. Inserts of 1 KB rows run until one is refused with 53100 (about 95
acknowledged). A new connection then reads all acknowledged rows, and an insert gets 25006.
The other file is removed, and within the retry wait an insert succeeds. Every acknowledged row
is there and the refused one is not. Over four loops this also found that a forwarded session
committed with a sync of its own: it neither shared the loop's sync nor reached the failure
handling (now every session of the server defers to the loop's one sync; its throughput is to
be measured on a quiet machine, the load average was 30 here).

## Against PostgreSQL 16 over the PG protocol (2026-10-10)

`vokdb` (`db/pg/main.vok`) and PostgreSQL 16 (`shared_buffers=1GB`, fsync on) on the machine
above, both on loopback, measured with psql and pgbench 16. Short runs (5 s); host shared with
other sessions.

Bulk load, `CREATE TABLE tN (id int PRIMARY KEY, c int, a int, d int); INSERT INTO tN SELECT g,
(g % 100000) + 1, g % 1000, g % 365 FROM generate_series(1, N) AS g`, one autocommit statement:

| N | VokDB before (one scan of the transaction's writes per row) | VokDB | PostgreSQL 16 |
| ---: | ---: | ---: | ---: |
| 200,000 | 449 s | 0.49 s | 0.34 s |
| 1,000,000 | did not finish in 10 min | 2.83 s | 1.71 s |

After `kill -9` and a restart both tables are whole. VokDB's resident set after the 1M load was
800 MB (the whole transaction is buffered in memory before commit).

Memory of a 1M-row `INSERT ... SELECT` into `(id, b, c, d int)` (2026-10-10, peak / resident
after it):

| | Peak | Resident after the INSERT |
| --- | ---: | ---: |
| Before | 925 MB | 729 MB |
| The source rows kept once, with no per-row DEFAULT flags | 849 MB | 620 MB |
| A commit over 200,000 changes not copied into the change feed | 796 MB | 569 MB |

The same database reopened holds 126 MB. The rest is freed memory that `runtime/memory.c` keeps
for reuse and does not return to the system.

The feed change also fixes a correctness bug. Such a commit was kept in part, its last 200,000
rows, and a reader after the position before it took that part for the whole commit. Now the feed
starts after the commit, so that reader is told to read the table again (tests/db/pg.vok). Still
open in the transaction's buffer, per row of one integer:
- the query's rows, 68 bytes;
- the put op, 123 bytes;
- the commit's delta and key map.

Point read, `SELECT a FROM t100000 WHERE id = :id` (`pgbench -M prepared`, uniform ids):

| clients | VokDB tps | VokDB latency | PostgreSQL tps | PostgreSQL latency |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 15,814 | 0.063 ms | 79,100 | 0.013 ms |
| 16 | 17,700 | 0.904 ms | 774,794 | 0.021 ms |

After the per-thread stack floor (`runtime/memory.c`: glibc parsed /proc/self/maps on every
`Task.parallel`, 60% of a query), plans cached per statement text until the catalog changes,
and one-chunk pipelines run without a parallel section, callgrind counts 105,000 instructions
per point query (484,000 before). Measured again at the same moment:

| clients | VokDB tps | VokDB latency | PostgreSQL tps | PostgreSQL latency |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 56,035 | 0.018 ms | 86,053 | 0.012 ms |
| 16 | 77,512 | 0.206 ms | 641,142 | 0.025 ms |

A prepared primary-key lookup of plain columns then skipped the executor (`Conn.pointRead`: the
keys, one `Engine.get` on the stored table in place, the row), about 50,000 instructions per query:

| clients | VokDB tps | VokDB latency | PostgreSQL tps (above) |
| ---: | ---: | ---: | ---: |
| 1 | 77,098 | 0.013 ms | 86,053 |
| 16 | 124,254 | 0.129 ms | 641,142 |

With `--threads N` (2026-10-10), N loops share the port (SO_REUSEPORT), each on its own thread.
A read-only statement outside a transaction runs on its own loop against a snapshot of the engine
that the engine's loop publishes (`Task.cell`) when asked, and only when the snapshot holds every
commit already confirmed to a client. Everything else is forwarded to the engine's loop. 100k rows,
pgbench `-M prepared -c 16 -j 16 -T 8` of `SELECT a FROM t WHERE id = :id`; each server was
started fresh and loaded, then run twice (load average 10-20, PostgreSQL measured at the same time):

| threads | VokDB tps (two runs) | PostgreSQL tps |
| ---: | ---: | ---: |
| 1 | 117,737 / 128,563 | 771,337 / 795,791 |
| 4 | 394,832 / 405,189 | |
| 8 | 467,353 / 496,900 | |
| 16 | 478,964 / 542,911 | |

Mixed, the same reads (16 clients) while 1 or 4 clients run `UPDATE t SET a = a + 1 WHERE id = :id`:

| threads | reads tps | updates tps (1 / 4 clients) |
| ---: | ---: | ---: |
| 1 | 4,614 (4 updaters) | 1,117 (4) |
| 8 | 513,371 / 458,236 | 290 / 1,175 |

One updater alone does 405-476 tps at 1 or 2 threads (each commit waits for its sync). To keep
the writer's next change from copying what a published snapshot shares, the key and index maps
are 64 x 64 shards (`db/core/shards.vok`) and the delta and each segment's ends are pages of 4096 rows
(`db/core/table.vok`). The 10M-row OLAP below ran unchanged within noise (load 31.5-32.3 s against
29.5-33.4 s before; Q1-Q6 overlapping), but its resident set grew from 2.84 to 3.26 GB.
The tables above ran with a raised `VOK_MEMORY_LIMIT`: a snapshot a reader thread freed was
not returned to the writer's budget (R011). Since the runtime counts shared values against one
process total (4ca6f61), the default limit holds: four mixed runs at threads 8 (4 updaters, load
14-31 on 16 cores, so lower than above) did 113,753-310,760 reads and 415-772 updates a second,
the server's resident set staying at 70-72 MB. Open: PostgreSQL still serves 1.5x the reads.

## 10M-row OLAP against PostgreSQL 16 and DuckDB 1.4.1 (2026-10-10)

The the ML maintainers shape: `f(id PK, c, a, d, s)` loaded as ten 1M-row `INSERT ... SELECT generate_series`,
`dim(id PK, r)` 100k rows; Q1 `sum(a) WHERE d BETWEEN 100 AND 130`, Q2 `GROUP BY s` (100 groups),
Q3 `GROUP BY c` (100k groups) `ORDER BY sum DESC LIMIT 3`, Q4 `f JOIN dim GROUP BY r`, Q5
`count(DISTINCT c)`, Q6 `ORDER BY a DESC, id LIMIT 3`. Second run of each, ms, same 16-CPU host
(load average 15-22, so ±30%); PostgreSQL with `max_parallel_workers_per_gather=4`, no CHECKPOINT
for VokDB.

The published results are `bench/results/db/olap.json`: `vok bench show db/olap` prints them, and
[vok.sh/docs/operations/benchmarks](https://vok.sh/docs/operations/benchmarks) shows them. `vok bench run db/olap` measures them again.

- A commit turns a delta of 524,288 rows into a column segment (queries read a delta row by row),
  and a sync checkpoints after 1M changed rows (`CHECKPOINT_ROWS` was never used before).
- ORDER BY ... LIMIT keeps a bounded heap per chunk; each morsel is first cut by the bound the
  kept rows set (`topRun`), so Q6 is a pass over the column.
- count/sum/avg/min/max of DISTINCT one argument group by it first (`distinctFirst`).
- Aggregation uses one chunk per core instead of four: each chunk's groups are merged again.
- A join whose build keys are unique integers over a range at most 4n + 1024 wide (a dimension's
  ids) reads a direct array instead of 64 hash maps, and probing allocates nothing per row (Q4).
- Load: an INSERT ... SELECT row costs 20,800 instructions instead of 46,000: integer / and %
  run as batch kernels, assign parses a column's declared type only when it needs it, and a
  transaction indexes its own rows per table by integer key instead of by built strings.
- Open: load (DuckDB  5x faster), Q4 (2.5x DuckDB), Q3 grouping and RSS (3 GB after the queries).

## Stored functions called by a query, against PostgreSQL 16 (2026-10-10)

`f(id PK, a)` with 1M rows, `a = id % 10`. `grade(n)`: IF/ELSIF/RETURN to 'high', 'mid' or
'low'; `fact(n)`: a FOR loop multiplying; `add1(x)`: x + 1 (SQL in PostgreSQL and VokDB). Second run of
each, ms; VokDB and PostgreSQL as above (load average 10-14).

| | `count(*) WHERE grade(a) = 'high'` | `sum(fact(a))` | `sum(add1(a))` |
| --- | ---: | ---: | ---: |
| VokDB, casts row by row | 432 | 241 | 280 |
| VokDB | 125-127 | 72 | 2.8 |
| PostgreSQL 16 | 220-243 | 371 | 37 |

- VokDB inlines `grade` and `add1` into the query; `fact` (a loop) runs once per distinct `a`
  (10 calls) and the plan reads its results. PostgreSQL inlines `add1` and calls PL/pgSQL per row.
- An inlined function casts arguments and result to their declared types; a cast that keeps the
  input's type now returns the column itself (`castKernel`, db/sql/exec/vm.vok) instead of running
  each row through the scalar path (first row).
- Open: CASE runs branch by branch over gathered rows (`grade` costs 125 ms against 2.8 ms for
  `add1`).

## pgbench TPC-B under READ COMMITTED, against PostgreSQL 16 (2026-10-10)

`pgbench -i -s 10 -I dtGp` (1M accounts; VokDB now takes pgbench's multi-table TRUNCATE and
ALTER TABLE ADD PRIMARY KEY, 4.5 s against PostgreSQL's 2.8 s), then the built-in TPC-B script,
`-M prepared -T 8`, VokDB `--threads 8`, both fsync on, load average 10. Every commit waits for
its sync in both, so these measure the sync path and row-lock waits, not the executor.

The published results are `bench/results/db/pgbench.json`: `vok bench show db/pgbench` prints them, and
[vok.sh/docs/operations/benchmarks](https://vok.sh/docs/operations/benchmarks) shows them. `vok bench run db/pgbench` measures them again.

After a `-n` run, the accounts' balances changed by exactly the history's deltas (381,199) and
the history gained one row per transaction (5,080): no lost update, no lost insert.

## pgbench -i over COPY, against PostgreSQL 16 (2026-10-10)

`pgbench -i -s 10 -q` (the default steps: CREATE, COPY 1M accounts from the client, VACUUM,
ALTER TABLE ADD PRIMARY KEY), VokDB `--threads 8`, two runs each, load average 10-12:

The published results are `bench/results/db/pgbench.json`: `vok bench show db/pgbench` prints them, and
[vok.sh/docs/operations/benchmarks](https://vok.sh/docs/operations/benchmarks) shows them. `vok bench run db/pgbench` measures them again.

- callgrind at scale 1: COPY cost 22,600 instructions a row, 5,500 of them turning text into
  numbers (`assign`). The reader now reads an integer column's digits as an integer: 15,300
  (feed 2,200, insert 11,200 of which the per-row put 3,700, commit 12,600 shared with ADD
  PRIMARY KEY, which rebuilds the table at 21,900). Wall time: COPY 2.9-3.1 s.
- Open: both, 5-10x PostgreSQL.

## Oracle compatibility against Oracle Database Free 23 (2026-10-19)

What matches Oracle is measured against Oracle itself, not read from its manual. The corpus in
`tests/db/oracle/*.sql` (functions and NULL rules, an EMP/DEPT schema with joins, `(+)`, ROWNUM,
CONNECT BY, analytics, PIVOT, MERGE, sequences and constraint errors, the USER_* dictionary, and
PL/SQL) ran on Oracle Database Free 23 (`gvenzl/oracle-free:23-slim-faststart` under podman), and
its answers are kept as `tests/db/oracle/*.out` (column labels, rows, DML counts and ORA
error numbers). Git ignores the `.sql` and `.out` files, because Oracle's license restricts
publishing its results; only `known.txt`, `golden.vok` and the tests are committed. `vok test db` (tests/db/oracle.vok) runs each statement in the oracle dialect
and compares; `tests/db/oracle/known.txt` lists the cases that differ, and the test fails both on
a new difference and on a listed case that now matches, so the count only rises.

Regenerating the answers after adding statements: `tests/db/oracle/golden.vok` speaks TNS itself
(db/ora: the packets, TTC messages, O5LOGON with a 12c verifier, Oracle's value forms), so the
capture needs no Oracle software on the development host. The container `vokdb-oracle-b2b`
lives on another host, HOST (created with `podman create --name vokdb-oracle-b2b -p
127.0.0.1:15211:1521 -e ORACLE_PASSWORD=... -e APP_USER=vok -e APP_USER_PASSWORD=...
gvenzl/oracle-free:23-slim-faststart`), never on the development host. Start it only for a run:

    ssh HOST podman start vokdb-oracle-b2b
    ssh -N -L 15211:127.0.0.1:15211 HOST &
    cd tests/db/oracle && ../../../bin/vok golden.vok 127.0.0.1:15211/FREEPDB1 vok <password file> .out *.sql
    ssh HOST podman stop vokdb-oracle-b2b

Oracle Free's license restricts publishing benchmark results, so Oracle is a correctness oracle:
its numbers are not published.

| Area (file) | Matching Oracle 23 | Main differences |
| --- | --- | --- |
| Functions and NULL rules (functions) | 65/65 | |
| Queries (queries) | 100/100 | |
| Sequences (sequences) | 21/21 | |
| Dictionary (dictionary) | 15/15 | |
| PL/SQL (plsql, plsql2, plsql3) | 186/186 | |
| PL/SQL errors, triggers, source (plsql4) | 136/136 | |
| DDL (ddl) | 134/134 | |
| DML and errors (dml) | 108/108 | |
| Object types and collections (types) | 65/65 | |
| More SQL (sqlmore) | 132/133 | `ora_hash` |
| LOBs (lobs) | 17/17 | |
| HR sample schema (hr_*) | 161/161 | |
| All | 1140/1141 (99.9%) | 1 case in `known.txt` |

The comparison runs in the session of the capture (its NLS settings and time zone, a fixed clock) and reads a Boolean as 1 or TRUE
alike, as Oracle prints it by the client version. The corpus is the statements that this team wrote; 99.9% is a count over them, not over all of Oracle.

### Oracle's HR sample schema over the PG protocol

`bench/db/oracle/hr` holds Oracle's HR sample schema (oracle-samples/db-sample-schemas, MIT):
its DDL with sequences, comments, constraints and a view; its data; its PL/SQL procedures and
triggers; and 66 representative queries (`hr_queries.sql`: joins, analytics, hierarchical and
grouping queries, MERGE, constraint errors, the dictionary). Oracle's answers (`*.out`) are
kept in the same way as the others (git ignores them). `vok test db` runs the four scripts in process, in one transaction as on Oracle,
under the same known.txt ratchet. The table below was measured through the PG protocol.

| Stage | Statements | Match Oracle | syntax | semantics | function | dictionary | PL |
|---|---|---|---|---|---|---|---|
| ddl | 78 | 78 (100%) | 0 | 0 | 0 | 0 | 0 |
| data | 11 | 11 (100%) | 0 | 0 | 0 | 0 | 0 |
| pl | 6 | 6 (100%) | 0 | 0 | 0 | 0 | 0 |
| queries | 66 | 57 (86%) | 5 | 3 | 1 | 0 | 0 |
| All | 161 | 152 (94%) | 5 | 3 | 1 | 0 | 0 |

The first run (same day) matched 72/161 (45%); sequences, COMMENT, ALTER TABLE ADD lists,
constraint and trigger enable/disable, view options, DDL's implicit commit, UNION's ORDER BY,
index lookups after the transaction's own writes and ORA-02292 brought it to 144, and Oracle's
data dictionary (USER_/ALL_/DBA_ TABLES, TAB_COLUMNS, INDEXES, IND_COLUMNS, CONSTRAINTS,
CONS_COLUMNS, OBJECTS, SEQUENCES, VIEWS, SOURCE, TRIGGERS, TAB_COMMENTS, COL_COMMENTS, with the
constraint names CREATE and ALTER give kept) to 152. In process (`vok test db`, 2026-10-20) all 161 statements of the four scripts match. This table is measured through the PG protocol. VokDB also speaks TNS (`db/ora/server.vok`) on the same port: a connection that opens with a TNS CONNECT packet is relayed into an `oracle` session. `golden.vok` run over TNS against VokDB reproduces all five answer files byte for byte (dictionary, functions, plsql, queries, sequences). What is left: run the Oracle-owned drivers (ojdbc) through the same scripts.

Measured on an AMD Ryzen AI MAX+ 395 (16 cores); Oracle Free is limited to 2 CPUs, so no speed is
compared here.

## Column kernels: SIMD (2026-10-11)

`vok bench/db/engine/olap.vok DIR`: 4,000,000 rows (`f`: integers, a float, a text of 7 values, an
integer with 25% NULL, NUMERIC(12,2)) and 200,000 VECTOR(64) rows, one process, median of 7 runs.
Before: 8057aec (row-at-a-time where no kernel applied). After: the kernels of `model/core/kernels.vok`
(8 lanes of 64 bits) with the batch paths of `db/sql/exec/vm.vok` and `exec.vok`. Load average 10-15
from other work on the machine during both runs.

| Query | Before | After |
|---|---:|---:|
| `count(*) WHERE c < 500` | 10 ms | 10 ms |
| `count(*) WHERE c = 7 OR a = 3` | 40 ms | 7 ms |
| `count(*) WHERE x > 0.5 AND x < 0.75` (float against decimal constants) | 152 ms | 11 ms |
| `sum(a * 2 + c), sum(c - a)` | 15 ms | 8 ms |
| `sum(x * 2.0 + 1.0)` | 434 ms | 7 ms |
| `min(c), max(c), min(x), max(x)` | 78 ms | 7 ms |
| `count(*) WHERE n IS NULL` | 5 ms | 7 ms |
| `count(*) WHERE s = 's3'` (dictionary) | 5 ms | 6 ms |
| `a, count(*), sum(c) GROUP BY a` | 9 ms | 11 ms |
| `sum(m) WHERE m > 50` (decimal) | 106 ms | 8 ms |
| `count(*) WHERE id BETWEEN ...` (key range) | 1 ms | 1 ms |
| `ORDER BY e <-> '[...]' LIMIT 10` (64 dims) | syntax error | 3 ms |
| `ORDER BY e <=> '[...]' LIMIT 10` | syntax error | 5 ms |

The float sum's last digits differ (7995953.336008025 before, 7995953.3360080235 after): the
kernel adds in 8 lanes, a different order of the same additions.

## Executor structure after SIMD (2026-10-11)

SIMD kernels alone left the scans slower than the work they sped up: every scan bound and copied
all columns, `count(*) WHERE` built a mask and gathered rows to count them, every row of a group
rewrote a whole accumulator, and each morsel recomputed its part's visibility. The executor now
reads only the columns a plan uses (an unread column is an empty column of the right type), counts
a filter's last predicate with `countSelectedRows` instead of gathering, keeps one visibility list
per scan, groups narrow-range integer keys through an array, adds integer and float
sum/count/min/max per group from plain arrays once per batch, skips variance bookkeeping unless the
query asks for a spread, and fills gathered columns by index instead of pushing.

4M rows, 8 columns, one in-process engine, mean wall time of 100 runs, best of 3 alternating
rounds on a host at load 20-30 (about ±30% noise). Before is HEAD (4d5f9a5); DuckDB is one
thread-pool default, mean of its own repeated timer (rounded to 0.1 ms).

| Query | Before | After | DuckDB |
| --- | --- | --- | --- |
| `count(*) WHERE c < 500` | 6.5 ms | 1.1 ms | 0.3 ms |
| `count(*) WHERE c = 7 OR a = 3` | 4.7 ms | 2.3 ms | 0.9 ms |
| `count(*) WHERE x > 0.5 AND x < 0.75` | 6.8 ms | 1.6 ms | 3.8 ms |
| `sum(a * 2 + c), sum(c - a)` | 6.1 ms | 2.5 ms | 0.8 ms |
| `sum(x * 2.0 + 1.0)` | 3.7 ms | 0.7 ms | 1.5 ms |
| `min(c), max(c), min(x), max(x)` | 3.9 ms | 2.2 ms | 4.4 ms |
| `count(*) WHERE n IS NULL` | 5.0 ms | 0.8 ms | 1.5 ms |
| `count(*) WHERE s = 's3'` | 9.3 ms | 9.5 ms | 7.8 ms |
| `a, count(*), sum(c) GROUP BY a` | 46.7 ms | 15.4 ms | 1.9 ms |
| `a, count(n), sum(x), avg(c), min(c), max(x) GROUP BY a` | 80.2 ms | 8.1 ms | - |
| `sum(m) WHERE m > 50` (decimal) | 5.6 ms | 1.7 ms | 1.3 ms |
| `sum(c) WHERE a = 3` | 3.3 ms | 1.1 ms | 1.4 ms |
| `count(*)` | 2.3 ms | 0.1 ms | ~0 |

Still behind DuckDB: grouped aggregation, the dictionary equality scan, expression sums and `OR` filters. Wall time is the metric here: the parallel pool spins, so CPU time overstates.

## TPC-H SF0.1, all 22 queries, against PostgreSQL 16 and DuckDB 1.4.1 (2026-10-11)

`vok bench/db/tpch/run.vok DIR VOK_PORT PG_PORT DUCKDB [load]`: dbgen's tables from DuckDB
(`CALL dbgen(sf=0.1)`), loaded by `\copy` into VokDB and PostgreSQL 16 (default settings), each
query best of three over the PG protocol, VokDB's rows checked against DuckDB's (text equal,
numbers within a cent or 1e-9). Same host, load 15-25 (±30%). ms.

A VokDB to measure is a release built with its kernels' warm-up (docs/internals/database.md "Compiled scans"):
`bin/vok build --warmup "bin/vok bench/db/engine/warm.vok 47610" db/pg/main.vok -o vokdb -- serve --port 47610
--bind 127.0.0.1 --dir /tmp/vokdb-warm`. A release without it runs every scan on the interpreter.

| Query | VokDB | PostgreSQL 16 | DuckDB | | Query | VokDB | PostgreSQL 16 | DuckDB |
| --- | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: |
| Q1 | 220 | 304 | 4 | | Q12 | 3 | 59 | 3 |
| Q2 | 46 | 12 | 6 | | Q13 | 336 | 44 | 14 |
| Q3 | 42 | 45 | 4 | | Q14 | 3 | 38 | 3 |
| Q4 | 6 | 70 | 6 | | Q15 | 10 | 37 | 2 |
| Q5 | 22 | 24 | 7 | | Q16 | 47 | 18 | 8 |
| Q6 | 2 | 38 | 1 | | Q17 | 41 | 12,180 | 2 |
| Q7 | 350 | 61 | 22 | | Q18 | 44 | 209 | 10 |
| Q8 | 51 | 46 | 13 | | Q19 | 8 | 57 | 3 |
| Q9 | 198 | 135 | 11 | | Q20 | 40 | 20,546 | 6 |
| Q10 | 65 | 64 | 10 | | Q21 | 392 | 68 | 13 |
| Q11 | 99 | 10 | 5 | | Q22 | 27 | 13 | 5 |

All 22 answers equal DuckDB's. What it took:
- DATE, TIMESTAMP, TIME and TIMESTAMPTZ are their own types (days or microseconds in an integer
  column), so date ranges compare and prune zones as integers; decimal columns prune zones too.
- Inner-join chains are ordered by least estimated cost (dynamic programming over subsets), a
  condition shared by every branch of an OR becomes a join key (Q19), and a correlated scalar or
  EXISTS subquery is unnested into a join (Q17, Q20, Q21, Q22).
- A hash join reads only the columns its consumer, keys and residual condition need on each side
  (a semi join's build is its keys alone: Q4 389 ms to 6 ms), and filters candidate pairs 65,536
  at a time (a cross join's pairs no longer all exist at once).
- Concatenating text columns maps only the dictionary codes the rows use (Q21 11.7 s to 1.2 s,
  Q12 2.7 s to 5 ms); `LIKE` without `_` matches its `%` pieces leftmost instead of backtracking
  (`NOT LIKE '%special%requests%'` over 150k comments 0.44 s to 0.28 s).
- Still behind: Q7, Q9, Q13, Q21 (joins that carry wide intermediate rows), Q2, Q11, Q16
  (small queries whose fixed cost is the plan, not the rows).

## TPC-H SF1, all 22 queries, against PostgreSQL 16 and DuckDB 1.4.1 (2026-10-11)

The same runner on `CALL dbgen(sf=1)` (6M lineitem rows); PostgreSQL's queries stop at five
minutes (`timeout`). VokDB ran with `VOK_MEMORY_LIMIT` at 16 GiB: loading lineitem peaks at
5.3 GB of RSS, the whole database rests at 2.5 GB. Same host (16 cores), load 10-20. ms.

The published results are `bench/results/db/tpch.json`: `vok bench show db/tpch` prints them, and
[vok.sh/docs/operations/benchmarks](https://vok.sh/docs/operations/benchmarks) shows them. `vok bench run db/tpch` measures them again.

All 22 answers equal DuckDB's. Loading by `\copy`: lineitem 82.8 s (PostgreSQL 27.2 s), orders
11.4 s (4.1 s). What the load took: COPY input waits as rows and becomes one column batch per 64k
of them (a batch per 8 KiB message held lineitem's input in 3.3 GB instead of 1.6), each batch is
let go as the insert reads it, an INSERT's key check under READ COMMITTED and REPEATABLE READ
keeps no read (the commit checks the written key), a large commit flushes its delta every 512k
rows instead of sorting all 6M at once, and the commit's ops go to the log buffer as they are
instead of in three copies. Before, the lineitem COPY ran the server out of its 4 GiB budget.

The 22 queries take 2.1 s in all (DuckDB 0.5 s, PostgreSQL over 10 minutes with its two
timeouts); the first run of this section took 22.2 s. What made the difference: decimal `+ - *`
on the coefficients in the integer SIMD kernel and grouped decimal sums in per-group arrays (Q1
2,232 to 59 ms); join estimates that know a foreign key and a multi-column key (Q9 joined
lineitem to partsupp first, 6M rows, before the 5% of parts its name selects); the smaller side
hashed; a filter's and a reordering projection's unread columns no longer carried into a build
(Q13's order comments, Q9's partsupp comments: a second each); two integer join keys packed into
one number instead of text; EXTRACT once per distinct date; typed parallel sort (Q16's sort of
18k rows took 180 ms); and a grouped aggregate joined to few rows aggregating only theirs (Q17).

### Filters as bits (2026-10-11)

A filter's comparisons, IS NULL and AND/OR/NOT now stay one bit per row from the SIMD compare to the
count or the gather (`db/sql/exec/pred.vok`, kernels in `model/core/kernels.vok`): no 8-byte flag per row, 256 rows
combined per step, a count is a popcount, and text compares its dictionary codes (a range or a table
lookup) instead of building a value per row. Same 4M-row table, least mean of chunks of 10 runs:
`count(*) WHERE c < 500` 0.40 -> 0.30 ms, `c = 7 OR a = 3` 1.2 -> 0.6, `x BETWEEN` 1.0 -> 0.5,
`s = 's3'` 1.4 -> 0.3. Predicates that may fail on a row they would not reach keep the lazy path.

## Roofline: logical full-scan model (2026-10-11, VOKDB-ROOFLINE-BENCH)

`bench/db/roofline/run.vok hw` measures the machine; `tpch` and `olap` compare each query with a
logical full-scan model: named columns at 8 bytes per numeric row, or 4-byte text codes plus one
global dictionary, divided by measured all-core read bandwidth. This is a diagnostic denominator,
not an unconditional physical lower bound. Null masks, decimal high words/scales, repeated
segment dictionaries, visibility, hash/group/sort buffers and materialized results are excluded;
indexes, pruning, cache residency and actual parallelism change which bytes a plan accesses.
The current runner resolves table aliases through the SQL AST, reports first execution and the
median/range of five subsequent executions, and identifies named sources without inferring a
bottleneck from the ratio. DuckDB's query timer excludes CLI startup; VokDB includes protocol
and result transfer. Neither first execution is claimed to be cold-cache. Every nullable result
cell is compared by DuckDB's declared result type: exact integer/decimal/text/boolean, with a
finite-only floating tolerance of 1e-12 absolute or 1e-9 relative. Repeated VokDB outputs must
also remain identical, including column counts when there are no rows.

The tables below are historical best-sample snapshots, retained as observations of that program
and load. Their old `floor` and inferred `class` labels do not establish physical bottlenecks.
OLAP Q6's historical 81 MB denominator includes the wrong table's `id`: its two named `f`
columns actually contribute 160 MB to this logical model. The current qualified owner fixes it.

| Machine | read, 1 core | read, all cores | host to GPU | GPU to host | kernel launch to done |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ryzen AI Max+ 395, 16 cores, Radeon 8060S (gfx1151, unified memory) | 33.6 GB/s | 85.6 GB/s | 16.8 GB/s | 4.2 GB/s | 9.1 us |
| 5090 host, 16 cores, RTX 5090 (sm_120, PCIe) | 36.7 GB/s | 179.5 GB/s | 14.5 GB/s | 2.8 GB/s | 8.5 us |

One core reads a fifth to two fifths of what all do. The GPU's launch round trip (9 us) is small next to any query here, while copying a column back from the
device is 2.8-4.2 GB/s through `Gpu.download` (into a `Vec<f32>`), 20-60x slower than reading it on
the CPU, so an operator on the GPU pays off only where its input stays resident and its output is
small. The Ryzen's GPU shares the CPU's memory: its bandwidth is no more than the CPU's.

TPC-H SF1 on the Ryzen, load average 23 on its 16 cores (both engines slowed; earlier SF1 rows
in this file are from a quieter host), 75.0 GB/s measured in the same run, ms:

| Query | MB named | floor ms | VokDB ms | DuckDB ms | VokDB / floor | DuckDB / floor | VokDB / DuckDB | class | where the time goes (EXPLAIN ANALYZE) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Q1 | 288 | 3.84 | 76 | 34 | 20 | 9 | 2.2 | compute | grouped decimal sums of 6M rows |
| Q2 | 26 | 0.34 | 25 | 18 | 73 | 53 | 1.4 | fixed | planning a 5-table query and its subquery |
| Q3 | 242 | 3.22 | 46 | 19 | 14 | 6 | 2.4 | join | |
| Q4 | 174 | 2.32 | 81 | 30 | 35 | 13 | 2.7 | join | EXISTS over lineitem |
| Q5 | 231 | 3.08 | 58 | 23 | 19 | 7 | 2.5 | join | |
| Q6 | 192 | 2.56 | 10 | 5 | 4 | 2 | 2.0 | compute | |
| Q7 | 267 | 3.56 | 50 | 17 | 14 | 5 | 2.9 | join | |
| Q8 | 281 | 3.75 | 37 | 33 | 10 | 9 | 1.1 | join | |
| Q9 | 340 | 4.54 | 226 | 76 | 50 | 17 | 3.0 | join | 6-table join behind p_name LIKE '%green%' |
| Q10 | 230 | 3.06 | 368 | 52 | 120 | 17 | 7.1 | join | joins carry 37 columns; grouped by 7 keys with text |
| Q11 | 26 | 0.34 | 19 | 6 | 55 | 17 | 3.2 | fixed | |
| Q12 | 234 | 3.12 | 22 | 22 | 7 | 7 | 1.0 | join | |
| Q13 | 99 | 1.32 | 361 | 54 | 274 | 41 | 6.7 | join | NOT LIKE on 1.5M o_comment, left join 1.5M rows, 150k groups |
| Q14 | 194 | 2.59 | 27 | 20 | 10 | 8 | 1.4 | join | |
| Q15 | 193 | 2.57 | 86 | 12 | 33 | 5 | 7.2 | join | the view's aggregate runs twice (once for its max) |
| Q16 | 18 | 0.24 | 193 | 54 | 789 | 221 | 3.6 | join | 800k partsupp rows joined, count(DISTINCT) by 3 text keys |
| Q17 | 147 | 1.96 | 82 | 18 | 42 | 9 | 4.6 | join | per-part average subquery |
| Q18 | 149 | 1.98 | 456 | 48 | 230 | 24 | 9.5 | join | IN (lineitem grouped by 1.5M order keys) |
| Q19 | 245 | 3.27 | 39 | 18 | 12 | 6 | 2.2 | join | |
| Q20 | 221 | 2.95 | 299 | 16 | 102 | 5 | 18.7 | join | nested IN subqueries with a correlated sum (EXPLAIN shows only the outer join) |
| Q21 | 210 | 2.81 | 184 | 52 | 66 | 19 | 3.5 | join | EXISTS and NOT EXISTS over lineitem |
| Q22 | 17 | 0.23 | 116 | 15 | 504 | 65 | 7.7 | join | anti join hashes all 1.5M orders to probe 19k customers |

The 10M-row OLAP shape, now spelled out in `olap` mode (f(id, c, a, d, s): c 100k values, a 1000,
d 365, s 100 texts; dim(id, r) over c, r 10 values), load average 33-55, 87.2 GB/s:

| Query | MB named | floor ms | VokDB ms | DuckDB ms | VokDB / floor | DuckDB / floor | VokDB / DuckDB | class |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Q1 `sum(a) WHERE d BETWEEN` | 160 | 1.84 | 4 | 5 | 2 | 3 | 0.8 | bandwidth |
| Q2 `GROUP BY s` | 120 | 1.38 | 42 | 12 | 31 | 9 | 3.5 | compute |
| Q3 `GROUP BY c ... LIMIT 3` | 160 | 1.84 | 287 | 63 | 156 | 34 | 4.6 | compute |
| Q4 `f JOIN dim GROUP BY r` | 162 | 1.85 | 19 | 9 | 10 | 5 | 2.1 | join |
| Q5 `count(DISTINCT c)` | 80 | 0.92 | 164 | 55 | 179 | 60 | 3.0 | compute |
| Q6 `ORDER BY a DESC, id LIMIT 3` | 81 | 0.93 | 3 | 5 | 3 | 5 | 0.6 | fixed |

Work suggested by the historical measurements, to be checked with current plans and paired runs:

- Ratios of 7–1000 to the logical model show investigation priorities; they cannot separate CPU
  work from cache/memory traffic or prove that a query is bandwidth bound. TPC-H Q6 at 4x also
  exceeded the old 3x classifier. CPU/device decisions need accessed-buffer and materialization
  evidence plus measured operator timings, including transfer and result costs.
- The largest gaps are joins and subqueries: Q20 (19x DuckDB), Q18, Q15, Q22, Q10, Q13
  (VOKDB-TPCH-SF1-GAPS). Q20, Q22, Q15 and Q17 are plan shapes (decorrelation, the anti join's
  build side, a view computed once); Q10 carries unread columns through its joins.
- Grouping is the other half: many groups (OLAP Q3 100k, Q5 distinct, TPC-H Q18 1.5M, Q13 150k)
  and text group keys (OLAP Q2, TPC-H Q10, Q16) run 3-5x DuckDB.
- LIKE on a comment column (Q13 1.5M rows, Q9's p_name, Q16's s_comment) is VOKDB-LIKE-SCAN-SIMD.
- The fixed-cost queries (Q2, Q11: 19-25 ms over a 0.3 ms floor) are VOKDB-SMALL-QUERY-PLAN-COST.

### Selective membership before join expansion (2026-10-11)

`bench/db/tpch/embedded.vok PRIVATE_VOKDB DUCKDB REF_DB "Q1 Q9 Q10 Q13 Q16 Q18 Q20 Q21 Q22"`
executes the same query owner without protocol costs. `bytes` reports allocated column-buffer
footprints; `profile` adds EXPLAIN ANALYZE. Its subtree timings execute subtrees separately,
so they are not additive operator self-times. The baseline was `ccee6d0`; the candidate changed
`exec.vok` membership builds/probes and `optimize.vok` selective semi-join placement. Both were
compiled with the same compiler/runtime and used the same private SF1 database copy and DuckDB
reference. Three process pairs ran before/after, after/before, before/after. Each query had one
first execution and five measured repeats; every cell and width matched the typed DuckDB oracle
on every execution. All 22 TPC-H queries also passed six executions in both versions.

The table pools all 15 subsequent samples per version, without selecting the best sample.
External host activity remained uncontrolled (load average 15.5–18.8 at process starts);
the integration test/build and replication workloads were paused during paired timing.

| Query | Before median [range], ms | Candidate median [range], ms |
| --- | ---: | ---: |
| Q1 | 25 [18–32] | 26 [21–38] |
| Q9 | 139 [104–229] | 122 [103–150] |
| Q10 | 306 [272–520] | 265 [206–705] |
| Q13 | 300 [278–346] | 272 [255–317] |
| Q16 | 122 [93–187] | 103 [84–160] |
| Q18 | 827 [543–1204] | 284 [246–352] |
| Q20 | 92 [62–135] | 77 [64–175] |
| Q21 | 199 [163–307] | 211 [161–314] |
| Q22 | 118 [113–248] | 113 [105–133] |

Q18's first executions were 777/900/865 ms before and 268/271/302 ms after. Its semi join now
keeps 57 orders before the customer/lineitem joins, whose output is 399 rows; the original plan
expanded 6,001,215 joined rows before applying membership. Both return the same 57 final rows.
The 2.91x pooled-median improvement has a corresponding reduction in intermediate rows and
nonoverlapping sample ranges. Other ratios have overlapping ranges and do not establish a
general speedup. Peak process RSS was 4.82–5.15 GiB before and 4.84–5.11 GiB after, including
the fixture's resident TPC-H/OLAP tables and transient allocator memory: no memory gain proved.

An independent buffer inventory measured Q18's named full-column payload at 148,519,440 bytes,
including each dictionary/null mask/high-word/scale buffer present in this fixture. Subsequent
1 GiB CPU read tests measured median 34.0 GB/s on one thread (20.2–35.2) and 67.8 GB/s on all
16 threads (45.9–74.9), five observations each under resumed shared load. Reading that payload
once at the measured all-thread median would take 2.19 ms; this conditional model does not count
Q18's two lineitem scans, grouping/join buffers, visibility/index state or actual cache misses.
It does not prove the query can run in 2.19 ms. High-cardinality grouping/materialization and
time-series ASOF/window acceptance remain further work before any kdb+ replacement claim.

### GROUP BY on small keys through one slot number (2026-10-11)

A GROUP BY whose keys are dictionary text, small-range integers or constants (any number of them, a
NULL being one more value) combines a row's keys into one slot number and looks the group up once per
distinct combination (`denseGroupIds` in `db/sql/exec/exec.vok`); before, every row built a string of its
keys. 6M rows of lineitem-shaped data, least mean of chunks of 10 runs, DuckDB 1.4.1's own timer
averaged over 200 runs, same host at load 20-30: `GROUP BY rf, ls` + `count(*)` 29.6 -> 3.1 ms
(DuckDB 3.2), `sum(qty)` 31.4 -> 4.3 (3.7), `GROUP BY rf` + count, sum 42.8 -> 11.7 (14.8), the
Q1 shape (four decimal sums, three averages) 38.7 -> 15.5 (9.7). An integer key with NULLs also
groups through the array now.

### Typed ASOF (2026-10-11)

Prepare one fresh checkpoint with `bin/vok bench/db/engine/asof.vok DIR prepare`, then run
`bin/vok bench/db/engine/asof.vok DIR` (`VOK_THREADS=1` in front of it runs on one core). The fixture has
100,000 quotes and 1,000,000 trades for each of BIGINT and TIMESTAMP clocks, with 128 keys.
Integer clocks start at 2^53 and timestamps in year 2501. Every one of the three cells in each
result row is checked against an independent integer formula. Each clock reports its first
execution and five further samples; query timing includes ordering and result materialization,
with the oracle afterward. A process-first sample is not a cold-cache measurement.

Six retained executables ran in three reversed-order pairs over the same checkpoint, compiler,
runtime and current engine, differing only in the ASOF sorting/probing owner restored from
`937b0b4` versus the typed implementation. Both used parallel execution on the same 16 CPUs;
the old implementation ignored the serial setting, so it is not a serial-policy baseline.
The controlled window lasted 67 seconds, with other team workloads held and external host
activity uncontrolled (one-minute load 3.37–3.70). All 72 queries checked one million rows,
returning hash `2096720013197096483` for both clocks.

| Clock | Before warmed median [range], ms | Typed warmed median [range], ms |
| --- | ---: | ---: |
| BIGINT | 183 [167–195] | 157 [146–210] |
| TIMESTAMP | 186 [167–198] | 160 [149–180] |

Each median pools all 15 warmed samples. BIGINT samples were 174,178,167,188,191 /
183,184,178,183,176 / 187,185,175,195,177 before and 168,161,179,164,155 /
150,151,210,159,146 / 157,160,155,157,157 after. TIMESTAMP samples were
179,186,189,198,184 / 192,192,196,186,192 / 171,179,171,184,167 before and
153,155,150,160,180 / 149,154,159,161,165 / 163,161,160,173,163 after.
First BIGINT observations were 229/230/215 versus 184/176/188ms; TIMESTAMP first observations
were 201/200/174 versus 157/173/157ms. The roughly 14% lower query medians have overlapping
ranges; they do not isolate binary-search cost. Peak RSS was 670,124–673,372KiB before and
673,680–684,044KiB after, so no memory improvement is established. Generic value clocks,
string keys and materialized output remain; this fixture does not measure physical read bytes
or establish a bandwidth lower bound.

## Lane widths: lanes.vok

`bin/vok run bench/db/engine/lanes.vok [ROWS] [TASKS]` runs one compiled filter, `a <> 7 AND a < 5`, over ROWS rows of
a column within 8 bits, read as 64-bit values and as 32-, 16- and 8-bit lanes (docs/internals/database.md "Column kernels"). It
prints the best time a pass and the rows kept, which are the same for each width. a shared dev host (Ryzen AI MAX+ 395,
LPDDR5X), 200M rows, 8 tasks, 2026-10-21:

| Width | ms a pass | Against 64-bit | Against 32-bit |
| --- | ---: | ---: | ---: |
| 64-bit values | 23.3 | 1.0 | |
| 32-bit lanes | 8.3 | 2.8 | 1.0 |
| 16-bit lanes | 6.0 | 3.9 | 1.4 |
| 8-bit lanes | 4.0 | 5.8 | 2.1 |

## Statistical analytics harness

`bench/db/engine/statistics.vok` prepares one immutable seeded checkpoint, and checks OLS fit, model summaries and prediction.

### Run

Prepare a new empty checkpoint directory one time, and use it for every comparison. Keep the
executables, record their source, compiler and runtime hashes, then alternate baseline and candidate runs:

```sh
bin/vok build bench/db/engine/statistics.vok -o /tmp/statistics
mkdir -p /tmp/statistics-data
/tmp/statistics prepare /tmp/statistics-data 1000000
/tmp/statistics check /tmp/statistics-data
VOK_THREADS=4 taskset -c 12,14,16,18 /tmp/statistics measure /tmp/statistics-data 100000 ols group 0
VOK_THREADS=4 taskset -c 12,14,16,18 /tmp/statistics measure /tmp/statistics-data 100000 summary group 0
VOK_THREADS=4 taskset -c 12,14,16,18 /tmp/statistics measure /tmp/statistics-data 100000 predict whole 0
```

| Argument | Values |
| --- | --- |
| Size | 5,000, 100,000 or 1,000,000 rows |
| Operation | `ols`, `summary`, `predict`, `predict_column` |
| Scope | `whole` or `group` (`VOK_THREADS=1` runs on one core) |
| Unit index | 0..5 |
| Warmed samples | Optional. Default 5. |

The unit pairs `(predictor,response)` are `(1,1)`, `(-1,1)`, `(1e-120,1)`, `(1e120,1)`, `(1,1e-120)`
and `(1,1e120)`. Unit conversion expressions are part of the measured query.

### Data and oracles

- Seed 20261011 and a coprime key permutation make each prefix block of 500 rows contain all 100 keys and five values of x.
- Group k has coefficient `(k%7-2,2+k%3)` and orthogonal noise `[-1,2,0,-2,1]`. Thus its RSS is two times its row count.
- The global coefficient is exactly `(0.95,2.99)`. Residual squares are calculated independently in integers at scale 100 over one balanced block.
- Summary validation checks count, rank and df, coefficients, RSS, sigma, every covariance entry and standard error.
- Prediction checks every returned row against the closed-form fitted line. Grouped prediction checks the known group mean.
- Numerical error is normalized in the applicable coefficient or result units, and checked against 1e-12, also for zero intercepts.
- No reference output is generated from the result that is measured.

### Prediction

- Prediction trains the global summary one time, outside the prediction clock, and reports that training time separately.
- `predict` broadcasts that model as a parameter.
- `predict_column` joins a two-row VALUES relation that contains two text spellings of the same trained model.
  It is a dictionary-model control, with its join cost. Profile before and after at the owner level
  before you say that JSON decoding causes the difference.

### Clocks and memory

- The query clock includes binding, execution and result materialization.
- Every result check and `/proc/self/status` read occurs after that clock.
- The first query and each warmed sample are kept separately. None is a cold-page-cache measurement. The first prediction query follows its training query.
- VmRSS and the process-lifetime VmHWM are taken after verification. They include the fixture open and checks, and are not an allocation or peak measurement for each query.
- The output also records the allowed CPU affinity, the effective task cores and the maximum normalized numerical error.
- `check` runs the 5,000-row correctness matrix one time for each case, and publishes no latency claim.

### Status

- No R or kdb+ comparator has been measured by this harness.
- Candidate timings under the load of another suite are diagnostic only.
- Accepted performance results need an explicitly quiet, matched baseline/candidate window,
  identical checkpoint, affinity, compiler and runtime, and all oracles passing.

## GBM-perf: gradient boosting through pgml.train, against xgboost and LightGBM (2026-10-17)

[ml/gbm.vok](ml/gbm.vok) runs [GBM-perf](https://github.com/szilard/GBM-perf) in VokDB: the airline data of
benchm-ml (1M train rows, 100,000 test rows, 8 features), 100 rounds, eta 0.1. xgboost runs `hist` to depth 10;
LightGBM runs leaf-wise to 512 leaves. `pgml.train` reads the rows, encodes the categorical columns as integer codes,
fits and scores the test rows. The references are xgboost 3.4.1 and LightGBM 4.7.0 from Python on the same rows and
CPUs. The benchmark host, CPUs 6-11 and 18-23 (6 cores, 12 threads), one run (host load 7 from other tenants).

| Run | Fit | Score 100k rows | AUC |
| --- | ---: | ---: | ---: |
| VokDB, xgboost settings | 1.84 s | 0.041 s | 0.7545 |
| xgboost (with DMatrix) | 1.98 s | 0.046 s | 0.7549 |
| VokDB, LightGBM settings | 2.37 s | 0.074 s | 0.7644 |
| LightGBM, integer codes | 1.91 s | 0.085 s | 0.7635 |
| LightGBM, native categoricals | 2.40 s | 0.144 s | 0.7650 |

- The fit keeps the gradients as f32, bins each feature to one or two bytes, builds histograms in tiles on the threads
  with the subtraction trick, and splits a whole level (or a batch of leaves) at a time. Leaf-wise growth splits the
  leaves in LightGBM's best-first order exactly: each round replays that order over the known gains, splits the first
  half of the open leaves together, and prunes the splits that the order does not reach.
- The cut of a bin is the midpoint below its quantile, as xgboost places it. With LightGBM's settings a child's row count
  for min_child_samples is its hessian times the leaf's rows over the leaf's hessian, as LightGBM counts it, so the
  histogram keeps only g and h.
- No row walks a new tree to update its training score: each leaf knows its rows, and a last level's parent sends
  its rows one step down.
- Score walks 4 rows at a time through a branch-free table of each tree, on the threads.
- `CREATE TABLE scored AS SELECT ..., (pgml.predict_proba('Airline', (...)))[2]` over the 100,000 rows takes 1.38 s
  (0.92 s with the LightGBM model). One row walks each tree in place: the flat tables of the batch walk cost more
  than a few rows. Most of the time is SQL around the model: the record of the features and the real[] go through text, and the table writes its rows.

The other classifiers run on 100,000 of the train rows against scikit-learn 1.9.1 (`random_forest`: 100 trees to depth 10,
`n_jobs=12`; `linear`: logistic regression with its defaults), at 1a6cbc02:

| Run | Fit | Score 100k rows | AUC |
| --- | ---: | ---: | ---: |
| VokDB, random forest | 0.633 s | 0.046 s | 0.7141 |
| scikit-learn RandomForestClassifier | 0.824 s | 0.067 s | 0.7108 |
| VokDB, logistic regression | 0.015 s | 0.008 s | 0.6847 |
| scikit-learn LogisticRegression (lbfgs, not converged) | 1.620 s | 0.003 s | 0.6197 |

k-means (`kmeans`: 8 clusters on the 8 features of the train rows, the silhouette of the first 1,000 test rows) against
scikit-learn KMeans with its defaults:

| Run | Fit | Silhouette |
| --- | ---: | ---: |
| VokDB | 0.070 s | 0.3073 |
| scikit-learn KMeans (lloyd, 44 iterations) | 0.144 s | 0.2809 |

- The forest grows its trees on the threads. Each feature's row order is sorted once and shared by every tree; a node
  keeps its rows in each order and parts them stably at a split, so no node sorts.
- Logistic regression takes Newton steps: the (d + 1)-square Hessian costs one pass over the rows, as the gradient does,
  and reaches the minimum in a few passes. On the unscaled features lbfgs stops after its 100 iterations far from it.
- k-means finds the nearest center of the rows on the threads, in k-means++ seeding and in each Lloyd step, and sums
  in row order, so the centers are those of one thread.
