# HTTP server benchmarks

This folder measures keep-alive HTTP/1.1 serving: plaintext, static files, gzip, reverse proxy and TLS. This README owns the results.

## Retained sources

| File | Result it supports |
| --- | --- |
| `run.giz` | Throughput comparisons with Bun, nginx and Caddy, CPU time, and instructions for each request. It writes the nginx and Caddy configurations, the test files and the certificate into the harness scratch folder. |
| `server.giz` | The Gizlang server in all measurements. It returns `hello ` and the request path. With more arguments it also serves files, gzip, a reverse proxy and TLS, on the routes of the nginx and Caddy comparison. |
| `server.ts` | The Bun comparison server. It returns the same text. |
| `router.giz` | Route matching at 10 to 4,096 routes: compile time and ns for each resolve (WEB-ARCHITECTURE §11). |
| `load.c` | The epoll load generator for these results and the GizApp server benchmarks (`bench/app/app/README.md`). |

The Rust hyper comparison source is not in this folder. nginx, Caddy and wrk are external tools (see Run).

## Run

Run from the repository root. Set `SERVER_CPUS` and `LOAD_CPUS` to separate allowed CPUs.
The defaults are `0-3` and `4-11`.

```sh
bin/gizlang bench/app/http/run.giz
bin/gizlang build bench/app/http/server.giz -o "$GIZLANG_BUILD/http-server"
GIZLANG_WORKERS=1 bin/gizlang bench/app/http/run.giz cpu 18091 "$GIZLANG_BUILD/http-server"
GIZLANG_WORKERS=1 bin/gizlang bench/app/http/run.giz instructions 18091 "$GIZLANG_BUILD/http-server"
```

The first command compares Gizlang with Bun. Each server uses one process for each server CPU.
It makes three load runs. Each run lasts three seconds, with 256 connections and eight load threads.
The harness selects the ports and holds the scratch directory.

The `cpu` mode pins the server to CPU 0 and the load to `12,14,17,20`.
It reads user and system CPU time from the process tree through `tools/harness.giz`.
It reports microseconds for each 1,000 requests.

The `instructions` mode needs Valgrind and `callgrind_annotate`.
It makes two runs, with four and eight seconds of load and 32 connections.
It divides the difference in instructions by the difference in request counts.
This removes startup cost. These runs are not pinned.
Valgrind does not run AVX-512 code. On a host with AVX-512, force the v3 code with `GIZLANG_CPU=v3`.

The `counts` mode prints the context switches and the system calls of the server per 1,000 requests.
It makes two runs, each with three seconds of load on 64 connections, on the CPUs of `cpu`.
The switches run has no tracer: it sums the voluntary and involuntary switches of the server's process tree, over
every thread, before and after the load. A voluntary switch is a sleep that ended in a wakeup.
The calls run wraps the server in `strace -c -f`, and the summary prints when the trace is interrupted.
The load's p50 and p99 print with the switches run. Run it with `PORT` 18091, the server's default port.

```sh
bin/gizlang bench/app/http/run.giz counts 18091 "$GIZLANG_BUILD/http-server"
```

Netem: the load's latency with a delay on the loopback interface. Run the mode in a user network namespace, which
needs no root:

```sh
unshare -rn sh -c 'ip link set lo up && tc qdisc add dev lo root netem delay 5ms &&
  exec bin/gizlang bench/app/http/run.giz counts 18091 "$GIZLANG_BUILD/http-server"'
```

Both modes accept `PORT COMMAND...`. For nginx, use one process with `master_process off`.
Configure the comparison server to listen on `PORT` and to answer `/bench`.
`bench/app/lib/serve.giz` supplies load generation, server startup, and server shutdown.
It uses `tools/harness.giz` for processes, ports, and resource readings.

### nginx and Caddy comparison

```sh
flock "$LOCK" bin/gizlang bench/app/http/run.giz nginx [CASE...]
```

The `nginx` mode compares Gizlang with nginx and Caddy on the same machine, with the same files,
upstream and certificate. The cases are `plaintext`, `static-1k`, `static-64k`, `static-1m`,
`static-304`, `gzip`, `proxy`, `proxy-new-connection` and `tls`. With no case, it runs all of them.

| Case | Request | Gizlang | nginx | Caddy |
| --- | --- | --- | --- | --- |
| `plaintext` | `GET /bench` | `gizlang/http` `serve` | `return 200` | `respond` |
| `static-1k`, `static-64k`, `static-1m` | A text file of 1 KiB, 64 KiB or 1 MiB | `gizapp` `fileReply` | `alias`, `sendfile on` | `file_server` |
| `static-304` | The 1 KiB file with `If-None-Match` and the ETag of the server | `fileReply` | `alias` | `file_server` |
| `gzip` | `docs/reference/language.md` (60,993 bytes), `Accept-Encoding: gzip` | `compressed(file(...))` | `gzip on`, level 1 | `encode gzip 1` |
| `proxy` | `GET /proxy/bench` to the upstream | `gizlang/http` `proxy` on a `Pool` | `proxy_pass`, upstream `keepalive 64` | `reverse_proxy` |
| `proxy-new-connection` | The same, nginx only | none | `proxy_pass` without upstream keep-alive, as `gizlang/http` `proxy` did before 2026-10-13 | none |
| `tls` | `GET /bench` over TLS 1.3, ECDSA P-256 | `gizlang/tls` `serve` | `ssl_protocols TLSv1.3` | `tls`, `protocols tls1.3` |

- Each server gets one worker for each CPU of `SERVER_CPUS` (default `0,2,9,11`):
  `GIZLANG_WORKERS` for Gizlang, `worker_processes` for nginx, `GOMAXPROCS` for Caddy.
- The load runs on `LOAD_CPUS` (default `14,17,20,22,23,24,26,31`): `load.c`, or wrk for `tls`.
  Each run has 256 connections, eight threads and `SECONDS` seconds (default 5).
- The proxy upstream is an nginx with two workers on `UPSTREAM_CPUS` (default `12,28`).
- The mode makes `ROUNDS` rounds (default 3). The server order rotates in each round.
  It prints each run, the load average, and a table with the best and median rate,
  the median p50 and p99 latency, and the median CPU of the server process tree.
- Before each run, the mode checks one answer: status 200, 304 for `static-304`, and
  `content-encoding: gzip` for `gzip`. A failed request fails the run.
- The mode reads nginx, Caddy and wrk from `NGINX`, `CADDY` and `WRK`. The defaults are
  `nginx/sbin/nginx`, `caddy` and `wrk` in `~/.cache/gizlang-bench/tools`.
  Build nginx from the nginx.org source with `--with-http_ssl_module --with-http_v2_module`
  and the system OpenSSL. Use the Caddy release binary. Build wrk 4.2.0 with `make WITH_OPENSSL=/usr`.
- Hold a lock (`flock`) during the run when other benchmarks share the machine. Build the
  server once before, so that the run does not wait for a build slot while it holds the lock.

## Results

### Plaintext on one core against nginx (2026-10-22)

a build host's bench CPUs: the server on CPU 8, wrk with 4 threads and 256 connections on CPUs 10 to 13, 6 s
after a 2 s warm-up, two rounds. Gizlang is `server.giz` at 24ae9c210 (release, `GIZLANG_WORKERS=1`); nginx has one
process, `master_process off` and `return 200`. `sudo perf stat -p` counts the server process over the load window.

| Server | Requests/s | User instructions | Kernel instructions | User cycles | Kernel cycles | CPU per request |
| --- | --- | --- | --- | --- | --- | --- |
| nginx | 109,819 / 110,150 | 6,729 / 6,709 | 30,390 / 30,253 | 3,829 / 3,792 | 33,098 / 32,927 | 9.0 µs |
| Gizlang | 112,584 / 114,709 | 8,954 / 8,968 | 30,124 / 30,308 | 4,230 / 4,118 | 31,987 / 31,797 | 8.7 µs |

Both servers use the whole core. The kernel is 89% of the cycles of a request for each. Gizlang spends about 300
user cycles more and 1,100 kernel cycles less than nginx.

### Plain requests and proxy after the peer, buffer and pool changes (2026-10-18)

2 workers on CPUs 0 and 2, load on 8 CPUs, 3 rounds of 4 s, a quiet machine. Gizlang plaintext costs 11.5k instructions
a request (13.3k before).

The published results are `bench/results/app/http.json`: `giz bench show app/http` prints them, and
[platform.gizstack.com/docs/operations/benchmarks](https://platform.gizstack.com/docs/operations/benchmarks) shows them. `giz bench run app/http` measures them again.

On a loaded machine (load average above 25) the order changes between runs, so compare only rounds of one run.

### Route matching (2026-10-14)

`router.giz` on the bench host, one CPU (6), with 1,000,000 resolves for each case, the
best of 3. The routes come in groups of four (`/gK/items` GET and POST, `/gK/items/{id}` GET and
DELETE). Each request has three segments. 404 is an unknown first segment. 405 is PUT on a known
path. The 405 answer carries the complete `Allow` header. 4,097 routes are refused at compile time.

| Routes | Compile ms | Match ns | 404 ns | 405 ns | Match B | 404 B | 405 B |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 0 | 382 | 276 | 372 | 256 | 256 | 256 |
| 100 | 0 | 394 | 277 | 373 | 256 | 256 | 256 |
| 1,000 | 1 | 412 | 290 | 388 | 256 | 256 | 256 |
| 4,096 | 5 | 401 | 281 | 389 | 256 | 256 | 256 |

The cost of a resolve does not grow with the number of routes. B is the bytes that one resolve
allocates: the smallest `Memory.budgeted` grant in which it completes. They are the path segments
and the parameters. A path is split once and not copied first; with a 1,000-byte capture a resolve
allocates 1,248 B (2,192 B before).

### Kept files and the kept-connection proxy (2026-10-14)

The same machine, CPUs, tools and method as the comparison of 2026-10-13 below. Median rate of
three rounds. The load average was 4 to 19. Compare servers only within one run.

Run C: static files before and after `Files` (`fileReply` keeps the headers and the body of a
file up to 1 MiB, and checks the file at most once a second).

| Case | nginx req/s | Gizlang before | Gizlang after | after / nginx |
| --- | ---: | ---: | ---: | ---: |
| plaintext | 407k, 463k | 180k | 451k | 0.97 |
| static-1k | 148k, 202k | 38k | 417k | 2.07 |
| static-64k | 108k, 109k | 37k | 163k | 1.49 |
| static-304 | 320k, 305k | 183k | 402k | 1.32 |

The nginx column gives the run before, then the run after. The run before had more contention
(Gizlang plaintext 180k at 86 % CPU).

Run D: the proxy after the kept upstream connections of 7d22a28.

| Case | nginx req/s (CPU %) | Caddy req/s (CPU %) | Gizlang req/s (CPU %) |
| --- | ---: | ---: | ---: |
| plaintext | 530k (222) | 81k (185) | 412k (183) |
| proxy | 220k (201) | 23k (203) | 52k (291) |
| proxy-new-connection | 15k (308) | | |

Run D is the re-measurement after the kept upstream connections: proxy is 0.24x nginx.

Run E: proxy instructions under callgrind (one worker, 32 connections, 15 s, upstream nginx). The
Connection options are read once for each message (`hopByHop` compared each header with every
listed option, 21 `sameName` calls for each request), and `utf8Valid` scans an input shorter than
32 bytes as ASCII first (a header value cost about 425 instructions).

| Build | Instructions for each request | Requests under callgrind (req/s) |
| --- | ---: | ---: |
| before | about 69,000 | 3,436 |
| after | about 62,000 | 3,913 |

### nginx and Caddy comparison (2026-10-13)

Machine: AMD Ryzen AI MAX+ 395 (16 cores, 32 threads), 48 GiB, Linux 6.17. nginx 1.30.5 with
OpenSSL 3.0.13, Caddy 2.11.7, wrk 4.2.0. Servers on CPUs `0,2,9,11` (four physical cores),
load on `14,17,20,22,23,24,26,31`, upstream on `12,28`. Three rounds of 5 s, 256 connections.

**Limit.** Other sessions shared the machine. The load average was 4 to 26 in run A and 4 to 50
in run B. The servers got only 55 % to 270 % of their 400 % of CPU. The rates are lower than on
an idle machine (compare the plaintext result of 2026-10-09 below), and they vary from round to
round. Compare servers only within one run. The ratios in run A and run B agree.

Run A: nginx and Gizlang only (before Caddy was added), median of three rounds.

The published results are `bench/results/app/http.json`: `giz bench show app/http` prints them, and
[platform.gizstack.com/docs/operations/benchmarks](https://platform.gizstack.com/docs/operations/benchmarks) shows them. `giz bench run app/http` measures them again.

Run B: nginx, Caddy and Gizlang, median of three rounds, and the median CPU of the server.

- gzip output for the 60,993-byte page: nginx 27,988 bytes, Caddy 27,890, Gizlang 25,594.
- TLS: nginx and Gizlang negotiate `TLS_AES_256_GCM_SHA384`. Caddy (Go) negotiates
  `TLS_AES_128_GCM_SHA256`; Go does not let a server set TLS 1.3 suites.
- Caddy measured 17k to 26k req/s on plaintext also when run alone with 64 or 256 connections.

**Where Gizlang lost on 2026-10-13, measured with callgrind and `strace -c` on one worker (`--portable` build):**

### Plaintext comparison (2026-10-09)

This comparison on 2026-10-09 used four server cores and alternate rounds, on a quieter machine.
Gizlang served more requests in four of five rounds. The table gives the best rate for each server.
Instruction counts exclude startup.

| Server | Instructions for each request | Best requests per second |
| --- | ---: | ---: |
| Gizlang | 6,028 | 1,135k |
| nginx | 596 | 1,043k |

These comparison rates were recorded earlier that day. They are separate from the alternate rounds.

| Server | Requests per second on four cores |
| --- | ---: |
| Rust hyper | 752k |
| Bun | 689k and 645k |

The earlier Gizlang and nginx throughput comparison is superseded by the table above.
An earlier nginx instruction total included startup and is not a valid result.

The record also contains two diagnostic measurements with no retained source:

| Diagnostic | Instructions for each request |
| --- | ---: |
| C serving engine, removed before this source snapshot | 5,899 |
| Minimal Gizlang server over `Ready` | 2,793 |

The retained `server.giz` uses `gizlang/http.serve`. It is not either diagnostic program.
The recorded results are historical measurements. This cleanup does not measure the current source.

## io_uring against epoll for the plain request (2026-10-18)

A minimal C server on one core (accept, one read, one write of the 150-byte reply; 256 loopback connections, load tool
on other cores, server CPU full) was run three ways, three rounds each:

| Engine | Requests per second |
| --- | ---: |
| epoll, `read`, `write` | 403,000 to 475,000 |
| io_uring accept and recv, send by SQE or by `write` | 421,000 to 443,000 |
| the same with `SINGLE_ISSUER` and `DEFER_TASKRUN` | 460,000 to 488,000 |

The loopback TCP work in the kernel is the cost, and a system call entry is small beside it. Only the `DEFER_TASKRUN`
ring gains (about 4%), and it must be run by the loop thread itself, so it cannot sit inside libuv's epoll. The runtime
keeps libuv for sockets; `runtime/uring.c` stays the owner of the rings for passthrough commands and batched file reads.

A user-space cut is the lever that is left: 8,776 user instructions per plain request on 2026-10-22 (callgrind,
release, the runtime linked as ThinLTO bitcode), of which `turn` is 22%; 10,154 after `14baf2dd`.

## Plain requests and proxy on a quiet host (2026-10-18)

Host `main` (14 cores, load 2 to 3), server on cores 2,3, nginx upstream on core 4, load on 6 to 11, 256 connections, 4 s, three
alternating rounds, `GIZLANG_WORKERS=2`, release build of `14baf2dd`.

| Case | nginx req/s | Gizlang req/s | Ratio |
| --- | ---: | ---: | ---: |
| plaintext, 2 cores | 176,714 to 181,956 | 171,932 to 185,650 | 0.97 to 1.02 |
| plaintext, 1 core | 164,804 to 170,555 | 165,366 to 169,592 | 1.00 |
| proxy, 2 cores | 146,704 to 150,470 | 112,555 to 118,096 | 0.76 |
| proxy, 2 cores, after the proxy cuts (37.2k instructions per request, was 41.5k) | 146,533 to 149,993 | 118,451 to 121,620 | 0.81 |
| proxy, 2 cores, lean `Pool.fetch` and block-scanned heads (27.6k instructions per request) | 144,013 to 155,839 | 131,080 to 136,031 | 0.88 to 0.91 |

With two server cores the load generator is the limit of plaintext, so it shows parity, not a lead. With one server core and ten load cores (10 threads) both servers use 100% of the core, so the server is the limit: nginx 167,627 to 172,579 and Gizlang 170,569 to 175,328 req/s, ratio 1.00. The proxy
is behind nginx here; the cause is open.

## Counts and netem (2026-10-22)

One run each, on a shared dev host (not a bench host: a publication number runs on the bench host).
The switches and the load come from the switches run; the calls come from the strace run of the same mode.

| Run | Context switches per 1,000 requests | System calls per 1,000 requests | Requests per second | p50 | p99 |
| --- | --- | --- | --- | --- | --- |
| No netem | 1 | 2,034 | 192,273 | 0.31 ms | 0.55 ms |
| Netem, delay 5 ms on `lo` | 290 | 2,592 | 5,959 | 10.04 ms | 12.47 ms |

The netem delay adds one round trip to each request (10 ms with 5 ms each way), and the p50 shows it. The switches rise
because each connection sleeps through the delay. Calls under strace are counted per request, so their rate is not
the traced run's rate.
