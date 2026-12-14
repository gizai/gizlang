# HttpArena

The [HttpArena](https://www.http-arena.com/) entry of Gizlang, and the local measurement that
projects it onto the board. This README owns the results.

| File | Owns |
| --- | --- |
| `server.giz` | The H/1.1 entry: every scored route on 8080, and over TLS on 8081. |
| `arena.giz` | Runs the scored profiles with the load generators and arguments of the board, scaled to 8 server CPUs and 8 load CPUs. It runs in a private network namespace, so that every framework keeps ports 8080 and 8081. The best of `RUNS` runs goes to `results/FRAMEWORK.json`. |
| `score.giz` | Projects the results of Gizlang onto the board, through the references measured at the same time (actix, bun, dusty), and calculates the default composite of the board again. |
| `data.giz` | What both read and write: JSON as the board has it, durations, bandwidths. |

## Work directory

`HTTPARENA_WORK` holds:

- `arena/`: an HttpArena checkout;
- `tools/`: gcannon, wrk, zrk and liburing;
- `hrun/`: `data/` and `certs/`;
- `happ/gizlang-arena` and `ref/`: the built reference servers.

It receives `results/`.

## Run

```sh
bin/gizlang build bench/app/httparena/server.giz -o "$HTTPARENA_WORK/happ/gizlang-arena"
for fw in gizlang actix bun dusty; do
  unshare -rn bin/gizlang bench/app/httparena/arena.giz $fw baseline limited-conn async json-tls \
    json-comp-4096 json-comp-16384 latency-10k latency-1m 8gbit
done
bin/gizlang bench/app/httparena/score.giz
```

The comparison sources are in the external HttpArena checkout and `ref/`.
`arena.giz` uses `bench/app/lib/serve.giz` for CPU selection, server startup, and server shutdown.
It uses `tools/harness.giz` for load processes and process-tree CPU readings.

## Results

- The H/1.1 entry is `bench/app/httparena/server.giz`: every scored route, TLS on 8081 by
  `Tls.serve`, and gzip by `gizlang/compress`.
- `bench/app/httparena/arena.giz` measures it with the tools and arguments of the board: 8 server
  CPUs, 8 load CPUs, pinned rates / 8.
- `score.giz` projects the result onto the board: the composite of the board, with ratios to
  actix and bun measured at the same time.

### 2026-10-13

Machine: AMD Ryzen AI MAX+ 395, 16 of 32 logical CPUs online. Server CPUs
0,16,2,18,12,28,9,11 (three SMT pairs and two single threads), load CPUs
14,17,20,22,23,24,26,31. The host was shared: load average 9 to 28 during the runs. Best of 3
runs (latency profiles: 2). Compiler and SDK of HEAD 1095ecc.

The published results are `bench/results/app/httparena.json`: `giz bench show app/httparena` prints them, and
[platform.gizstack.com/docs/operations/benchmarks](https://platform.gizstack.com/docs/operations/benchmarks) shows them. `giz bench run app/httparena` measures them again.

Every framework held the fixed rates of the latency profiles (rate ratio 0.97 or more), except
dusty in 8gbit (0.91). A ratio of CPU or latency is best reference / Gizlang.

Gizlang per profile on the board: baseline 925, json-tls 936, 8gbit 979, async 858,
latency-10k 787, limited-conn 707, latency-1m 614, json-comp 534. Dusty has no row on the board,
so the projection uses actix and bun.

Profiles (callgrind, one process, portable build, 16 connections):

- json-comp: `Compress.gzip` takes 91% of the server instructions, 1.28 M instructions for each
  response of about 11 KB. `search` (sdk/core/compress.giz:301) is 41%, about 500 instructions for
  each call: the byte compare loop (sdk/core/compress.giz:315) walks up to 32 chain candidates.
  `deflate` with the inlined `tokenize` (sdk/core/compress.giz:348) is 21%. Vector growth through
  `gizlang_block_resize` and `memcpy` is 8%: `previous`, `tokens` and `out` grow from empty.
- json-tls: the JSON body takes 42% of the instructions (62 K for each response of 21 items on
  average): `writeInteger` (sdk/core/json.giz:315) 13%, about 150 instructions for each call, and
  `writeString` (sdk/core/json.giz:284) 14%, about 220 for each call. `SSL_read` and `SSL_write` take
  35%.
- 8gbit and json-tls: `gizlang_tls_server` (runtime/tls.c:288) makes a new `SSL_CTX` and parses
  the PEM key again for each connection (one `PEM_read_bio_PrivateKey` and one RSA blinding setup
  for each accept). With 16 connections, this setup took 30% of the echo instructions, as much
  as the RSA signature of the handshake. `SSL_read` takes 49% of echo. `memcpy` takes 16%: the
  10 KB body is copied by `fill` (sdk/net/http.giz:146), `readRest` (sdk/net/http.giz:257) and the
  response.

This host gives uid 1000 a hard `RLIMIT_MEMLOCK` of 8 MiB, which other io_uring users hold.
gcannon, zrk and dusty (zio) run on io_uring, so on this host they run as sub-uid 1 of the
user namespace: `unshare -U --map-auto --map-root-user -n` replaces `unshare -rn`, and
`tools/gcannon/gcannon`, `tools/zrk/zrk` and dusty's binary are `setpriv --reuid=1` wrappers.
