<div align="center">

# Gizlang

**Natively compiled TypeScript, with the whole stack built in: a modern web framework and server, OLTP and OLAP SQL
(PostgreSQL- and Oracle-compatible), vector search, key-value, distributed POSIX and S3 storage, GPU tensors,
and local LLM, image and video generation.**

[Docs](https://gizstack.com/docs) · [Playground](https://gizstack.com/play) ·
[Tour](https://gizstack.com/docs/tour) · [Benchmarks](https://gizstack.com/docs/benchmarks) ·
[Discussions](https://github.com/gizai/gizlang/discussions)

[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![npm](https://img.shields.io/npm/v/@gizai/cli?label=npm%20%40gizai%2Fcli)](https://www.npmjs.com/package/@gizai/cli)

</div>

You already know the syntax. Gizlang compiles it through LLVM to one native executable, and each part of a modern
backend is a library of the same toolchain, not another server to run. There is no `node_modules` folder, no Docker
and no separate database.

```ts file="examples/visits/main.giz"
import {System} from "gizlang:system";
import * as Http from "gizlang:http";
import * as Store from "gizdb:store";

function main(sys: System): i64 {
    const db = Store.open(sys, "visits").unwrap();
    db.exec("CREATE TABLE IF NOT EXISTS visits (path TEXT)").unwrap();
    const listener = sys.listen("127.0.0.1", 8080)!;
    Http.serve(listener, (request: Http.Request): Http.Response => {
        db.query("INSERT INTO visits VALUES ($1)", [request.path]).unwrap();
        const count = db.query("SELECT count(*) FROM visits", []).unwrap().rows[0][0]!;
        return Http.text(200, `Hello! You are visitor ${count}.\n`);
    })!;
    return 0;
}
```

```sh
giz run main.giz                 # then open http://127.0.0.1:8080
giz build main.giz -o server       # or one native binary, the web server and the SQL database in it
```

## What is built in

- **Language**: TypeScript syntax, compiled through LLVM to one native executable.
- **Web**: GizWeb, a modern web stack in one process: pages from files, layouts and components, Web Components, typed
  routes and actions, forms with validation, sessions and sign-in, live updates over one WebSocket, streaming, static
  sites, and an HTTP/1.1, HTTP/2 and HTTP/3 server with automatic TLS certificates. No client framework to ship,
  no hydration.
- **Database**: GizDB, OLTP and OLAP SQL in the program, or a server that PostgreSQL and Oracle clients connect to
  (both wire protocols, PL/SQL included), with vector and full-text search and a Redis-protocol key-value store.
- **Storage**: GizFS, a distributed file system for one disk or many regions. One store serves POSIX files (a FUSE
  mount), S3 objects and block volumes at the same time. It replicates with Raft, places data by the measured cost and
  latency of each region, moves cold files to object storage, and takes snapshots and clones.
- **AI**: tensors and GPU kernels, LLM chat with an OpenAI API server, and image and video generation, on your GPU.
- **JavaScript, TypeScript and Python**: a VM with a JIT that runs them, with npm packages, and calls them from
  Gizlang.
- **Tools**: tests, formatter, language server, live code reload, one command (`giz`).

## Measured against the best-known tools

| Workload | Gizlang | The other tool |
| --- | --- | --- |
| [LangArena](https://github.com/kostya/LangArena), 50 programs, runtime score | **90.7** | Rust 90.6, C 90.2 |
| Web app (same app, one CPU), requests/s | **1,739** | Next.js 16: 197 |
| Web app, JavaScript sent to the browser | **26 KB** | Next.js 16: 593 KB |
| Todo app JSON API, 8 CPUs, requests/s | **608k** | nextrs (Rust + React): 352k |
| [HttpArena](https://www.http-arena.com/) baseline profile, requests/s | **303k** | Bun 270k, actix 212k |
| HTTPS (TLS 1.3), requests/s | **202k** | nginx 193k |
| 1,000,000 switches between 100 tasks | **18 ms** | Go: 73 ms |
| Key-value writes, each on disk before its answer, /s | **9,616** | Redis: 4,989 |
| pgbench TPC-B, one client, transactions/s | **394** | PostgreSQL 16: 340 |
| Image edit, FLUX.3 klein, same GPU | **4.25 s** | ComfyUI: 6.63 s |
| Text-to-video request, MiniMax H3, same GPU | **31.5 s** | WanGP: 85 s |
| Start a JavaScript program that loads 3 npm packages | **2.1 ms** | Bun 6.9 ms, Node 17.7 ms |

Each row is a published result with its date, machine and method, and the command that measures it again:
[benchmarks](https://gizstack.com/docs/benchmarks). We ran them on our own hardware. The same page shows where
Gizlang is still behind, such as some analytics queries against DuckDB and gzip against nginx.

## Why Gizlang

- **One tool.** `giz` runs, tests, formats, checks, builds and live-reloads. The database is a library in your
  program, or a server that `psql` and PostgreSQL drivers talk to. It also speaks the Redis protocol.
- **Safe by type.** Unions with `match`, `Result` with `try`, and `Option` for a value that can be absent. Types also
  record effects and ownership, so a change that breaks code it did not touch fails to compile.
- **Use what exists.** Gizlang programs call JavaScript, TypeScript and Python libraries, and run `.js`, `.ts` and `.py`
  programs, with npm packages.

New to it? [Differences from TypeScript](https://gizstack.com/docs/reference/typescript) is the one page to read
first.

## Install

```sh
npm install -g @gizai/cli
giz init hello && cd hello
giz run main.giz       # Hello, Gizlang!
giz test               # runs main.test.giz
giz live main.giz      # edit it while it runs
```

The first `giz` command downloads the native toolchain (about 1 GB: compiler, LLVM, libraries) into `~/.giz` and
checks its signature. It runs on Linux x86-64 (on Windows, in WSL 2); macOS comes later. Node is used only by npm.
[Start](https://gizstack.com/docs/start) has the details, and the [Playground](https://gizstack.com/play) runs
Gizlang in the browser with no install.

## Documentation

All documentation is at [gizstack.com/docs](https://gizstack.com/docs). The same pages are in [`docs/`](docs/README.md).

## Status

Gizlang is young: versions are `0.y.z`, and a new minor version can change the language until 1.0. The
[changelog](docs/changelog.md) says what changed. Releases are for Linux x86-64 today. The compiler and runtime
have had no independent security review yet, so do not run code you do not trust in the same process.

## Build from source

On Ubuntu or Debian:

```sh
sudo apt install clang cmake xz-utils curl libssl-dev libbrotli-dev libsqlite3-dev
git clone https://github.com/gizai/gizlang && cd gizlang
bin/giz bootstrap                              # builds the compiler from its seed (a few minutes)
bin/giz tests/language/examples/norm.giz       # prints 15
bin/giz test language                          # the language tests
```

`bin/giz` builds the compiler and the CLI from this checkout and runs them. It takes every command of the released
`giz`. [CONTRIBUTING.md](CONTRIBUTING.md) explains the layout of the repository and how to send a change.

## Community

Questions and ideas go to [Discussions](https://github.com/gizai/gizlang/discussions), bugs to
[Issues](https://github.com/gizai/gizlang/issues), and vulnerabilities to [SECURITY.md](SECURITY.md), never to an
issue. [GizStack](https://gizstack.com) hosts Gizlang apps (`giz deploy`); you do not need it to use Gizlang. If
Gizlang saves you time, you can [sponsor its development](https://gizstack.com/sponsor).

## License

MIT ([LICENSE](LICENSE)). The components that Gizlang ships keep their own licenses ([NOTICE](NOTICE)).
