# PostgreSQL client compatibility

Run `bin/vok test db/pgwire`. PostgreSQL 16 psql and pgbench must be installed.
The suite starts private servers on allocated ports. It checks repaired behavior first.
It records each client probe, all 43 ClickBench queries, and all 22 TPC-H queries.
Each benchmark query starts a new process over the committed fixture. This keeps a
failed query's cleanup from changing the next query's result. All children are reaped.
A recorded unsupported probe is not a passing assertion. The final acceptance checks
require successful psql `\d` and preserved native resource error codes. These checks
remain failing until the unresolved server and database error owner gaps are fixed.

The ClickBench SQL files are unmodified PostgreSQL fixtures from
[ClickHouse/ClickBench](https://github.com/ClickHouse/ClickBench/tree/main/postgresql).
They retain the upstream [CC BY-NC-SA 4.0 license](https://github.com/ClickHouse/ClickBench/blob/main/LICENSE).
SHA-256: queries `a7d6673357348ee9680443216b6f26f30d1dce9f313b419d38502417b2c2a219`;
schema `42d28575fd59fb4ae5d556683323c17937daaae8ff800e9089ddaaf91d1b2be7`.
The suite creates 64 synthetic hits. It uses the repository's TPC-H queries with
`tpch-small.sql`. These fixtures check SQL compatibility. They do not measure performance.

To audit an already running vokdb, run `bin/vok tests/db/pgwire/run.vok PORT DIRECTORY`.
DIRECTORY must hold `click-schema.sql` and `click-queries.sql`.
