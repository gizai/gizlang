# Records: typed records against DuckDB

This folder owns the workload and its commands. The results are published in
[bench/results/db/records.json](../../../../vok/bench/results/db/records.json): `bin/vok bench show db/records` prints them, and
`bin/vok bench run db/records` measures them again.

The work is what a program's author writes, not SQL text: one million `Order` records
(`id`, `customer`, `status`, `cents`, `at`) go in through `Db.insertAll` and come back through `Query`.

| Line | Work |
| --- | --- |
| `open` | Start the engine, open the `Db`, make the table |
| `load-records` | Store 1,000,000 records that the program holds as values (five loads of 200,000) |
| `filter-count` | Count the records of one status above an amount |
| `group-status` | Count and sum by status (3 groups) |
| `group-customer-top10` | Sum by customer (10,000 groups), the 10 largest |
| `top10-rows` | The 10 records with the largest amount of one status |
| `sum-range` | Sum an amount over a range of time |
| `fetch-100k-records` | Read 100,000 records back as values of the program |
| `point-read-x1000` | Read one record by its key, 1,000 times |
| `insert-one-x1000` | Insert one record, 1,000 times, each its own commit |
| `update-one-x1000` | Change one record by its key, 1,000 times, each its own commit |

Each read changes a constant each round, so no engine answers from a result cache. A value is the least of 5 rounds
after one warm-up, and the median of 3 process runs. Every engine prints `answer=`; `suite.vok` skips an item whose
answers differ.

## Run

From a checkout, `bin/vok bench run db/records` runs `run.vok` (VokDB) and `duck.vok` (DuckDB's own program, the
release `tools/duckdb.vok` pins) in both modes, three times each.

To run one program by hand:

```sh
bin/vok run --release bench/db/records/run.vok memory
bin/vok run --release bench/db/records/run.vok disk
bin/vok run bench/db/records/duck.vok memory
bin/vok run bench/db/records/duck.vok disk
```

`memory` keeps the database in memory (`Embedded.memory`; DuckDB with no file). `disk` keeps it in a temporary folder
and syncs each commit (`Embedded.serve`; DuckDB in a file). DuckDB runs every statement of one script, and its timer
gives each statement's time. The published results before 2026-11-23 also had Polars, through its Python API; Polars
has no program of its own, so it is no longer measured.
