<div align="center">

# Gizlang

**A native language with TypeScript syntax, a full-stack web framework, a database and AI in one toolchain.**

[Docs](https://gizstack.com/docs) · [Playground](https://gizstack.com/play) ·
[Tour](https://gizstack.com/docs/tour) · [Benchmarks](https://gizstack.com/docs/benchmarks) ·
[Discussions](https://github.com/gizai/gizlang/discussions)

[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![install: npm install -g @gizai/cli](https://img.shields.io/badge/install-npm%20install%20--g%20%40gizai%2Fcli-cb3837)](https://gizstack.com/docs/start)

</div>

Build a live web app, query transactional and analytical data, or run an AI agent with tools. Gizlang compiles
`.giz` programs through LLVM to native code. GizWeb, GizDB and the AI libraries run in your program: you can start
with one process and an embedded database, then connect external services when you need them.

- **Less glue.** A typed record drives a table, validated forms and live views. You do not have to write a separate
  JSON API and client state store for the built-in data flow.
- **Change a running app.** `giz live` swaps code while keeping named state. Open pages update in place.
- **AI is part of the stack.** Local models, typed tools, agent delegation, GPU tensors, classical ML, image and
  video generation are libraries you can compose with the same data and web tools.

## Try a live app

Open the [Playground](https://gizstack.com/play) without installing anything, or run the todo app locally:

```sh
npm install -g @gizai/cli
giz init my-app --template todo
cd my-app
giz live main.giz           # open http://127.0.0.1:8080, then edit a source file
```

Open a second tab and change a todo: both tabs update from the same stored record. The template includes the model,
page and server source, so you can see how the complete app works.

You need Node.js 20.12+ to install the CLI. The native toolchain runs on Linux x86-64 (glibc 2.35+), including WSL 2;
macOS support is planned. The first Gizlang command downloads about 190 MB. [Installation details](https://gizstack.com/docs/start).

## How the pieces fit

| Piece | What you use it for |
| --- | --- |
| **Gizlang** | A native language, compiler, runtime and `giz` tools. It uses TypeScript-style syntax; it is not a drop-in TypeScript compiler. A separate VM runs JavaScript, TypeScript and Python, with compatibility still developing. |
| **GizWeb** | Server-rendered pages, typed data and actions, forms, components and live updates. |
| **GizDB** | Transactions, analytics, full-text and vector search, key-value data and change feeds in one engine; embedded or served through PostgreSQL and Redis protocols. |
| **AI and compute** | Models, agents, tools, GPU tensors, classical ML and local media generation. |
| **[GizDesk](desk/README.md)** | The open-source AI agent platform and workspace: conversations, tools, skills, memory, approvals and results. |
| **[GizStack](https://gizstack.com)** | The separately operated cloud service for building, hosting and managing apps and AI work. Cloud hosting is in preview; the service source is private. |

Gizlang and GizDesk are MIT-licensed. You can run them locally without a GizStack account. The
[published measurements](https://gizstack.com/docs/benchmarks) show the performance of individual workloads,
including where this young stack still trails other tools.

## GizDesk — an open-source AI agent platform

Give an agent tools, instructions and reference material, then work with it in a persistent workspace:
**conversation on the left, results on the right**. GizDesk supports agent delegation, tool approvals, MCP
connections, skills, memory, schedules, model comparison and editable documents or code. Voice and character video
use configured speech and media models. The same stack also provides data analysis and ML libraries for tools you
build into your agents.

Run a local model or connect an OpenAI-compatible API. Model downloads and hardware requirements depend on the
model you choose. External tools and media workers require their own configuration.

```sh
giz desk                   # launch the first-class workspace
# From a Gizlang source checkout, for hot reload:
cd desk && ../bin/giz live main.giz
# To start an independently editable GizDesk project:
giz init my-desk --template desk && cd my-desk && giz run main.giz
```

Open `http://127.0.0.1:8080`. See the [GizDesk guide](desk/README.md) for model setup, features, current limits and
authentication before exposing it beyond localhost.

## A live app over typed data

The data is a type. The page reads and writes its records with plain code, and the compiler turns each lambda in
`where` and `count` into a SQL query with parameters. The form checks the type's rules, a change shows in every open
tab by itself, and the person's filter is in the address. No SQL strings, no ORM, no API routes and no client code.

```ts file="examples/todo/model.giz"
import * as Model from "gizdb:model";

/** A thing to do. The key is made when the record is added and sorts by time. */
@Model.Table("todos")
export type Todo = {
    @Model.Key
    id: string;
    @Model.Min(1) @Model.Max(80)
    text: string;
    done: boolean;
};
```

```html file="examples/todo/pages/index.ghtml"
<script>
import {Field, Check, Chip, controlId, describedBy} from "gizweb";
import {Todo} from "../model.giz";

let filter = "all" @url;
const todos = table<Todo>("id desc");
</script>

<title>Todos ({todos.count(t => !t.done)} open)</title>
<h1>Todos ({todos.count(t => !t.done)} open)</h1>
<form create={todos} class="ui-form">
  <Field name="text" label="New todo" hint="">
    <input id={controlId("text")} name="text" placeholder="What next?" aria-describedby={describedBy("text", false)}/>
  </Field>
  <button class="ui-button pri">Add</button>
</form>
<Field name="filter" label="Show" hint="">
  <select id={controlId("filter")} value={filter} aria-describedby={describedBy("filter", false)}>
    <option value="all">All</option>
    <option value="open">Open</option>
    <option value="done">Done</option>
  </select>
</Field>
<ul class="todos">
  <li each={t of todos.where(t => filter === "all" || t.done === (filter === "done"))} key={t.id} class:done={t.done}>
    <Check label={t.text}><input type="checkbox" checked={t.done}/></Check>
    <Chip if={t.done} label="Done" tone="ok"/>
    <button class="ui-button ghost" onclick={todos.remove(t)}>Remove</button>
  </li>
</ul>
<button class="ui-button" onclick={todos.removeWhere(t => t.done)}>Clear done</button>
<p if={todos.length === 0} class="ui-muted">Nothing to do.</p>

<style>
  .todos { list-style: none; padding: 0; }
  .todos li { display: flex; align-items: center; gap: 8px; }
  .done .ui-check span { text-decoration: line-through; }
</style>
```

```sh
giz init todo --template todo && cd todo
giz run main.giz                                     # http://127.0.0.1:8080
TLS_DOMAINS=todo.example.com giz run main.giz        # HTTPS with HTTP/2 and HTTP/3, its certificate fetched for you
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

These are our published measurements of specific workloads on our own hardware, not official leaderboard results
or a claim that every application is faster. The [benchmark tables](https://gizstack.com/docs/benchmarks) give dates,
machines, methods and reproduction commands where available. Some results were imported from earlier measurement
notes and have not been recorded again by their suites; some suites require the private GizStack sources.
The same page shows slower workloads as well.

## Why Gizlang

- **One tool.** `giz` runs, tests, formats, checks, builds and live-reloads. The database is a library in your
  program, or a server that `psql` and PostgreSQL drivers talk to. It also speaks the Redis protocol.
- **Safe by type.** A union narrows by its `kind` and `match` must cover every case, `throw` and `try`/`catch`
  handle failures, and a value that can be absent is `T | undefined`. Types also record effects and ownership, so a
  change that breaks code it did not touch fails to compile.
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

The first Gizlang command (`giz init`) downloads the native toolchain (compiler, LLVM, libraries, the VM and the Python and Node libraries it runs: about 190 MB to download, 1.2 GB installed)
into `~/.giz` and checks its signature. It runs on Linux x86-64 (on Windows, in WSL 2); macOS comes later. Node runs the `giz` command line, not your programs.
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
