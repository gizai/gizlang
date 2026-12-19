# VokDB kv against Redis and Valkey

`db/kv/main.vok` is VokDB's Redis-protocol server. The suite compares it with `redis-server` and `valkey-server` under
the same durability guarantee, one guarantee at a time: no persistence, a sync every second, or a sync before each
answer. Each server runs on one CPU (`SERVER_THREADS` adds more), and `redis-benchmark` loads it from other CPUs of the
same host.

## Run it

It needs Linux (`taskset` pins each process), and `redis-server`, `redis-benchmark`, `redis-cli` (Redis 7.4) and
`valkey-server` on the PATH. In a checkout of vok:

```sh
bin/vok bench run db/kv                 # the durability rows, 100,000 requests a row (std)
bin/vok bench run db/kv --size full     # 200,000 requests a row: the size record publishes
bin/vok bench run db/kv --size quick    # 20,000 requests a row
bin/vok bench compare db/kv/b-set       # one row beside its published value
bin/vok bench show db/kv                # the published rows
```

The suite builds `db/kv/main.vok` unless `KV_SERVER` names a built VokDB kv server. `REDIS_SERVER` names the Redis
binary (default `redis-server`), `VALKEY_SERVER` the Valkey binary (default `valkey-server`). `bin/vok bench record
db/kv` measures at full size and writes `bench/results/db/kv.json`; the rows it does not measure stay as they are.

## Rows

| row | what it measures |
| --- | --- |
| `a-set` | SET, no persistence |
| `b-set` | SET, synced every second |
| `b-set16` | SET pipelined 16, synced every second |
| `b-get` | GET, synced every second |
| `c-set` | SET, synced before each answer |
| `b-cpu` | server CPU for each plain SET, µs |
| `b-memory` | memory after the run (PSS), MB |
| `b-restart` | restart with 100k keys, ms |

With no persistence no server writes a log: VokDB runs without `--dir`, Redis and Valkey with `--appendonly no`.

## Environment

The suite runs the durability part of `run.vok` (`KV_PARTS=durability`). Run the program itself to change its knobs:

- `KV_MODES`: the letters of the durability modes to run (default `abc`), so the slow mode C can run with fewer
  requests.
- `KV_PARTS`: `durability` (the guarantees above), `families` (every command family of `redis-benchmark`, then the
  memory after 1M SETs and the log) or both, the default. With `families`, `KV_TESTS` replaces the test list,
  `VOKDB_REQUESTS` sets the request count of VokDB alone and `MEMORY_KEYS` the key count of the memory row.
- `SERVER_THREADS`: the threads of each server (default 1): VokDB's shards, Redis's and Valkey's I/O threads.
- `KV_SERVER`, `REDIS_SERVER`, `VALKEY_SERVER`: the binaries.
- `SERVER_CPUS`, `LOAD_CPUS`: the CPU lists. By default they split the CPUs the process may use
  (`bench/app/lib/serve.vok`).

The published results are `bench/results/db/kv.json`: `vok bench show db/kv` prints them, and
[vok.sh/docs/operations/benchmarks](https://vok.sh/docs/operations/benchmarks) shows them. `vok bench run db/kv` measures them again.

To print every command family as Markdown tables, best of three rounds:
`KV_PARTS=families bin/vok bench/db/kv/run.vok 200000 3`.

`floor.vok` is the floor of a Vok RESP server: the Ready loop, the RESP parser of `db/kv` and one `Map`, with an
AOF write a pass under `--dir`. Under the same load on one CPU it ran SET at 177.6k a second at pipeline 1 (Redis
163.1k) and 1.60M at pipeline 16 (Redis 1.14M) on 2026-10-31: what the server adds to it is the server's own cost.

## Results

The published rows are in `bench/results/db/kv.json`; `bin/vok bench show db/kv` prints them. They were measured on
2026-11-02 on a 12-core AMD Ryzen 9 5900X under Linux 7.0: one shard on one CPU, one I/O thread each, Redis 7.4.7 and
Valkey 8.1.7, the load from 6 other CPUs of the same host, 2,000,000 requests a row (200,000 synced before each
answer), best of 3 runs.

| row | VokDB | Redis | Valkey |
| --- | ---: | ---: | ---: |
| SET pipelined 16, no persistence | 1,333,333 | 1,142,204 | 1,142,204 |
| SET, synced every second | 153,810 | 148,126 | 148,126 |
| SET pipelined 16, synced every second | 799,360 | 614,628 | 614,628 |
| GET, synced every second | 181,801 | 177,761 | 177,761 |
| SET, synced before each answer | 5,543 | 5,151 | 4,723 |
| SET pipelined 16, synced before each answer | 79,840 | 57,028 | 57,028 |
| Restart with 100k keys, ms | 82 | 59 | 301 |
| Memory, synced every second, MB | 25.8 | 25.2 | 27.1 |

A plain SET or GET (no pipeline) is near 175,000 a second on all three: there `redis-benchmark` is the limit, not the
servers. Synced before each answer, VokDB's p99 was 9.9 ms against 18 to 19 ms: one sync covers every client that
wrote while the last one ran (`db/kv/README.md`, Storage).

Large values, no persistence, pipeline 16, best of 3 short runs on 2026-11-02 (same host and CPUs; 40,000 requests
over 1,000 keys for 64 KiB, 400,000 over 100,000 keys for 4 KiB). These were short runs, not the published suite:

| row | VokDB | Redis |
| --- | ---: | ---: |
| SET 4 KiB | 532,623 | 320,000 |
| GET 4 KiB | 533,333 | 533,333 |
| SET 64 KiB | 52,770 | 39,700 |
| GET 64 KiB | 53,262 | 53,300 |

At 64 KiB, `redis-benchmark` reading the replies is the limit of GET for both. SET writes each value once into the
log. The runtime reuses each connection's read buffer, so a pipelined batch of a megabyte does not fault in fresh pages.
