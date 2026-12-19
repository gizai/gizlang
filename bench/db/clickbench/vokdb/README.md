# VokDB on ClickBench

This folder is VokDB's entry in the layout of [ClickBench](https://github.com/ClickHouse/ClickBench): copied into a
ClickBench checkout as `vokdb/`, with `create.sql` and `queries.sql` from the folder above (the same files as
ClickBench's `postgresql/`), `./benchmark.sh` runs ClickBench's own driver, `lib/benchmark-common.sh`. Nothing here
is a submission. Its results are self-measured until ClickBench accepts them.

```sh
bin/vok bench/db/clickbench/official.vok WORK MACHINE vokdb duckdb
```

`official.vok` checks out ClickBench at a pinned commit in WORK, puts these files into it, runs the driver for DuckDB 1.5.6
(ClickBench's own `duckdb/` folder, with the DuckDB of `tools/duckdb.vok`) and then for VokDB, and writes
`results/YYYYMMDD/MACHINE.json` in each system's folder from its log. It writes no result for a run with a failed or
missing query, or a failed query in the concurrent test. Nor does it for VokDB when one of its 43 answers differs from
DuckDB's on the same rows: a tie at a LIMIT may pick other rows of the last key (or the first, after an OFFSET), and a
LIMIT without an order, or with an order the output does not show, may pick any rows of the same count.
DuckDB answers with PostgreSQL's regular expressions, whose `.` matches a newline (`(?s)`; 61 of Q28's Referers hold
one). `official.vok answers WORK` runs that check alone.

## What the driver does

- **Data**: the 99,997,497 rows of `hits.tsv` (`lib/download-hits-tsv`). `load` runs `create.sql`, one server-side
  `COPY hits FROM 'hits.tsv'`, `ANALYZE` and `CHECKPOINT`; the driver's load time ends after its `sync`.
- **Runs**: each of the 43 queries 3 times through psql (`query`; psql's `\timing`, at the client). Before each query's
  first run the driver stops the server, waits until it is gone, drops the page cache and starts it again, so the first
  run is a true cold run. VokDB has no query result cache. A failed query is `null`.
- **Data size**: `du` of the database folder: tables, indexes and the write-ahead log.
- **Concurrency**: the driver's concurrent test runs with its own settings (`BENCH_CONCURRENT_CONNECTIONS` 10,
  `BENCH_CONCURRENT_DURATION` 600 s), because VokDB is a server that all connections share.
- **Settings**: the server's defaults. A tuned variant, if there is one, is a separate system (`vokdb-tuned`).

## Installation

`install` installs the published VokDB server with `curl -fsSL https://vok.sh/install | sh -s -- --with db,native
--version VOKDB_VERSION` and psql from the distribution. `VOKDB` names another server binary, such as the `bin/vokdb`
of a release candidate. `env` holds the version, the binary and the port.

## Result files

`results/YYYYMMDD/MACHINE.json` holds the template's fields and the run's load time, data size, concurrent rate and
error ratio and the 43 rows of 3 times. A machine that is not one of ClickBench's AWS types is named by its CPU, and
this README names its hardware.
