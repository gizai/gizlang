# Server frameworks

TechEmpower's own Express, Fastify and Nest apps (`frameworks/JavaScript` and `frameworks/TypeScript`
at commit 57d92fbe, unchanged) under Node, Bun, Deno and Gizlang's JS VM, beside Gizlang's native
server of the same tests. The published result is `bench/results/app/frameworks.json`
(`giz bench show app/frameworks`).

| File | Owns |
| --- | --- |
| `run.giz` | The measurement: fetches the apps and their packages, builds the programs, starts PostgreSQL as TechEmpower configures it, and loads each test under each runtime in turn. |
| `suite.giz` | The rows of `giz bench`. |

A Gizlang JS VM program is `giz build --release` of the app's script. Gizlang native is
[`../techempower/server.giz`](../techempower/server.giz) on the same database: one server, measured
again in each framework's turn.

```sh
GIZLANG_LOCAL=1 bin/gizlang bench run app/frameworks                 # 3 rounds of 5 s a test, about 45 minutes
GIZLANG_LOCAL=1 JSRT_ONLY=express ROUNDS=1 SECONDS=3 SERVER_CPUS=8-11,24-27 LOAD_CPUS=12-15,28-31 \
    bin/gizlang bench/app/frameworks/run.giz                         # one framework, with latency and memory
```

The run is in a private network and mount namespace: PostgreSQL 16 with TechEmpower's settings and
`create-postgres.sql` on `tfb-database:5432`, the server on 8080, and wrk with TechEmpower's
arguments (64 connections, plaintext pipelined 16 deep, 20 rows a query). An app starts one worker
for each CPU of the machine, so the server gets 8 CPUs and wrk 8 others. The driver's table also
has p50 and p99 latency, failed responses, the memory (PSS) of the server's process tree and the
cold start (`ready ms`, from spawn to the first 200 answer).
