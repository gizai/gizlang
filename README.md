<div align="center">

# Gizlang

**Natively compiled TypeScript, with the whole stack built in: a modern web framework and server, OLTP and OLAP SQL
(PostgreSQL- and Oracle-compatible), vector search, key-value, distributed POSIX and S3 storage, GPU tensors,
and local LLM, image and video generation.**

[Docs](https://gizstack.com/docs) · [Playground](https://gizstack.com/play) ·
[Tour](https://gizstack.com/docs/tour) · [Benchmarks](https://gizstack.com/docs/benchmarks) ·
[Discussions](https://github.com/gizai/gizlang/discussions)

[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![install: npm install -g @gizai/cli](https://img.shields.io/badge/install-npm%20install%20--g%20%40gizai%2Fcli-cb3837)](https://gizstack.com/docs/start)

</div>

You already know the syntax. Gizlang compiles it through LLVM to one native executable, and each part of a modern
backend is a library of the same toolchain, not another server to run. There is no `node_modules` folder, no Docker
and no separate database.

```sh
npm install -g @gizai/cli
giz init my-chat --template chat && cd my-chat
giz run main.giz            # then open http://127.0.0.1:8080
```

The first Gizlang command downloads the toolchain (about 190 MB). It runs on Linux x86-64; on Windows use WSL 2, and
anywhere use the [Playground](https://gizstack.com/play). [Start](https://gizstack.com/docs/start) takes five minutes.

## A local AI app in two files

<p align="center"><img src="docs/images/chat.png" alt="The chat app: asked to draw a red fox in the snow and film it running, the agent drew the picture and filmed the clip on the local GPU" width="820"></p>

An agent chat in the spirit of ChatGPT that also draws pictures and films video clips: conversations, plans,
sub-agents, tools that wait for your approval, file attachments, MCP plugins, stop, and a choice of models. The language, image and
video models run on your computer, and every open tab shows the answer live. The program is this file, and the page
is [`pages/index.ghtml`](examples/chat/pages/index.ghtml), one file of HTML with state. There is no API route, no
client script and no build step.

```ts file="examples/chat/main.giz"
// A local AI chat app of agents: conversations, plans, sub-agents, tools that wait for approval, attachments and a
// choice of models. The models run on this computer, or come from your giz.ai account (`giz auth login`) or any
// OpenAI-compatible API (AI_URL, AI_API_KEY). The page (pages/index.ghtml) writes a message as a row; Chat.serve runs
// the agent and writes its answer as rows while it comes, and every open page shows them live.
// The orb beside + talks: the agent hears the person (the speech-to-text model LISTEN_MODEL, on this computer by
// default) and answers aloud, a sentence at a time, through the API's speech model (SPEAK_MODEL and SPEAK_VOICE).
// Run: giz run main.giz, then open http://127.0.0.1:8080. With TLS_DOMAINS=chat.example.com set, it gets its
// certificate and serves HTTPS with HTTP/2 and HTTP/3.
import {System} from "gizlang:system";
import * as Pages from "gizweb:pages";
import * as Chat from "gizweb:chat";
import * as Studio from "gizai:studio";
import * as Agent from "gizai:agent";
import {site} from "./pages/.routes";

/** Draws a picture. */
type Picture = {
    /** What the picture shows, in detail: the subject, the place, the light and the style. */
    prompt: string;
};
/** Films a video clip of about four seconds. */
type Clip = {
    /** What happens in the clip, in detail. */
    prompt: string;
};
/** The address of the file the tool made. */
type Made = { file: string; };

function main(sys: System): i64 {
    const app = Pages.app(sys, site, Chat.shapes());
    const ai = Studio.studio(sys);
    const draw = Agent.tool<Picture, Made>(
        "draw", (p: Picture): Made => ({ file: app.file(ai.image(p.prompt), "png") })
    );
    const film = Agent.tool<Clip, Made>("film", (c: Clip): Made => ({ file: app.file(ai.video(c.prompt), "mp4") }));
    const agent = Agent.agent(ai.model(), "You are a helpful assistant. Draw or film when asked to.", [draw, film]);
    Chat.serve(app, ai, agent, ["Draw a fox in the snow, then film it running", "Plan three days in Kyoto in spring"]);
    // The talk button: the element records the person and plays the spoken answer (Chat.voiceScript).
    const talking = app.enhance("giz-voice", Chat.voiceScript(), b"")!;
    return talking.listen(8080);
}
```

```sh
npm install -g @gizai/cli
giz init my-chat --template chat && cd my-chat
giz run main.giz                 # then open http://127.0.0.1:8080
giz build main.giz -o chat       # or one native binary: server, database and model runtime in it
```

The first answer downloads Qwen 3.5 4B from Hugging Face (about 9 GB) into `~/.cache/gizlang`. Chat runs on the CPU,
and much faster on a GPU (NVIDIA, or AMD through ROCm). Pictures and video need a GPU and download their models on
first use: Z-Image Turbo, then LTX-2.5, whose license you accept on Hugging Face before you set `HF_TOKEN`. On a Radeon
8060S the first picture takes a few minutes while the models load, then a picture takes about 40 s and a 4 s clip
about 4 minutes. Pick another model in the page, or set `AI_URL` for
any OpenAI-compatible API.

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

Each row is a published result with its date, machine and method, and the command that measures it again:
[benchmarks](https://gizstack.com/docs/benchmarks). We ran them on our own hardware. The same page shows where
Gizlang is still behind, such as some analytics queries against DuckDB and gzip against nginx.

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
