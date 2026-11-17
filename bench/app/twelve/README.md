# The $12 server challenge

[github.com/arjaythedev/twelve-dollar-server-challenge](https://github.com/arjaythedev/twelve-dollar-server-challenge):
how many users can one 1 vCPU / 2 GB server hold? The API is a feed of five endpoints on SQLite
(`SPEC.md` there). The score is the most k6 users that pass a 5-minute hold with p95 < 500 ms,
p99 < 1 s and under 1 % failed requests.

- `server.giz`: the API in Gizlang. It is served directly by `gizlang/http`, with SQLite through
  `gizlang/sql/sqlite` and HS256 JWTs through `gizlang/crypto`. It passes the challenge's
  `test/test.sh` (42 of 42).
- `load.giz`: the challenge's k6 user model (`bench/load.js`) as Gizlang tasks. Each user keeps
  its own keep-alive connection and does this loop: feed, think 3-7 s, one post, think 3-8 s,
  like 15 %, write 2 %, idle 5-15 s. k6 needs too much memory for 80,000 users on one host.

```sh
SQLITE_PATH=feed.db JWT_SECRET=twelve-dollar-challenge HOST=0.0.0.0 PORT=3000 GIZLANG_WORKERS=1 bin/gizlang bench/app/twelve/server.giz
GIZLANG_WORKERS=1 bin/gizlang bench/app/twelve/load.giz 3000 USERS RAMP_S HOLD_S seed/tokens.json 8
```

## Results (2026-10-14)

Conditions:

- Host: the bench host, on its bench CPUs.
- Server: one core (CPU 6, its SMT sibling idle).
- Load generator: CPUs 7-11 and 19-23.
- Ramp: 30 s, then a 60 s hold (the challenge holds 5 min).
- Users: spread over 127.0.0.1-8.
- Database: a fresh copy of the seed for each run.
- Not enforced: the 2 GB memory limit. Peak RSS is given instead.

The other three servers are the open submissions as they are:

- C: `c-epoll-TheFirstIstari`, PR 64, epoll, SQLite built with PGO and LTO.
- Node: `node-net-barrard`, PR 78, Node 24.21 `node:net`.
- Bun: `bun-elysia-brocchirodrigo`, PR 80, Bun 1.4.2 with Elysia.

| 80,000 users | Result | p95 ms | p99 ms | Failed | Server CPU s | Peak RSS MB |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Gizlang | PASS | 11 | 29 | 0 | 29 | 135 |
| C | PASS | 22 | 38 | 15 | 20 | 42 |
| Node | PASS | 27 | 51 | 0 | 39 | 383 |
| Bun | PASS | 49 | 85 | 0 | 44 | 133 |

About 7,500 requests per second come from 80,000 users with these think times. So the limit is
CPU per request and memory per idle connection, not peak throughput. More than half of
Gizlang's CPU is in SQLite: the system `libsqlite3`, which is thread-safe, against C's
single-thread build with PGO.

Before 7011db74, Gizlang failed at 80,000 users (p99 60 s, RSS 519 MB) for two reasons:

- A Ready set accepted at most 65,536 connections. The others waited in the backlog until idle
  connections timed out.
- Each idle connection kept a 16 KiB read buffer.
