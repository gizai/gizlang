<div align="center">

# Gizlang

**A native language with TypeScript syntax, SQL, live web apps, storage, GPU compute and AI in one toolchain.**

[Docs](https://gizstack.com/docs) · [Playground](https://gizstack.com/play) ·
[Tour](https://gizstack.com/docs/tour) · [Benchmarks](https://gizstack.com/docs/benchmarks) ·
[Discussions](https://github.com/gizai/gizlang/discussions)

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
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

## Explore the whole stack

| Part | What it provides | Guides |
| --- | --- | --- |
| Language and runtime | Types, errors, native compilation, tasks and live code changes | [Language](docs/guides/language.md) · [TypeScript differences](docs/reference/typescript.md) |
| SDK and development tools | Files, networking, tests, formatter, LSP, debugger and packages | [CLI](docs/guides/command-line.md) · [Packages](docs/guides/packages.md) |
| GizDB | Transactions, analytics, SQL, search, key-value data and change streams | [Database](docs/guides/data.md) · [Vector search](docs/guides/vector.md) · [Server operations](docs/guides/gizdb-server.md) |
| Application data | Typed records, validation, transactions, permissions and external databases | [Model your data](docs/guides/model.md) · [Data access](docs/guides/data-access.md) |
| GizWeb | Pages, components, forms, actions, authentication and live views | [Web apps](docs/guides/web.md) · [Sign-in](docs/guides/auth.md) |
| GizFS | Files, objects and block volumes, snapshots and replicated storage | [Storage](docs/guides/storage.md) · [Operate a range](docs/guides/storage-range.md) |
| Compute and generative AI | CPU/GPU tensors, kernels, autodiff, training, LLMs, images, video and serving | [Compute and generative AI](docs/guides/compute.md) |
| Hardware | Device discovery, GPU compute, sensors, cameras and audio | [Hardware and devices](docs/guides/hardware.md) |
| Classical ML | Standalone and SQL training, validation, preprocessing and model artifacts | [Machine learning](docs/guides/ml.md) |
| Agents | Typed tools, model selection, MCP/A2A, approvals and execution limits | [Agent SDK](docs/guides/agent.md) |
| Compatibility and interop | A JS/TS/Python VM and calls to C/C++ code | [JavaScript and Python](docs/guides/javascript-python.md) · [C and C++](docs/guides/c-cpp.md) |
| Moving an existing system | Port native code or assess protocol and VM compatibility | [Migration](docs/guides/migrate.md) |
| Account services | Models, Drive, Computers, Apps and Agents from the CLI | [Giz account](docs/guides/giz-account.md) |
| GizDesk | The open-source agent platform and application | [Use GizDesk](docs/guides/desk.md) |

The [documentation map](docs/README.md) links these tasks to the [API reference](docs/reference/README.md)
and implementation internals. Each library can be used without adopting the entire stack.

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

## Inspect the performance evidence

The [published benchmarks](docs/benchmarks.md) cover native programs, complete web apps, HTTP, database queries,
storage, task switching and model inference. The site reads the numbers from [bench/results](bench/results);
there is no separately maintained performance table here.

Each result identifies its workload, hardware, date and method. These are our measurements, not official
leaderboard results or a claim that every application is faster. The tables also disclose slower workloads,
historical measurements and reproduction limits. Some historical results were imported from earlier notes, and
some suites need the private GizStack sources to reproduce.

## Applications and cloud services

Gizlang provides the libraries above. [GizDesk](desk/README.md) is the AGPL-3.0-licensed agent platform built from them;
[GizStack](https://gizstack.com) is the separately operated cloud service. Cloud hosting is in preview and its service
source is private. Neither a GizStack account nor GizDesk is required to use the language and libraries.

### GizDesk — an open-source AI agent platform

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

Open `http://127.0.0.1:8080`. See the [GizDesk guide](docs/guides/desk.md) for model setup, features, current limits and
authentication before exposing it beyond localhost.

## Documentation

All documentation is at [gizstack.com/docs](https://gizstack.com/docs). The same pages are in [`docs/`](docs/README.md).

## Status

Gizlang is young: versions are `0.y.z`, and a new minor version can change the language until 1.0. The
[changelog](docs/changelog.md) says what changed. Releases are for Linux x86-64 today. The compiler and runtime
have had no independent security review yet, so do not run code you do not trust in the same process.

## Build from source

The [contribution guide](CONTRIBUTING.md#build-and-test) owns build prerequisites and commands.
Clone this repository, install those prerequisites, and run `bin/giz bootstrap` to build the compiler from its seed.
The [source documentation](docs/README.md) includes the architecture and testing guides.

## Community

Questions and ideas go to [Discussions](https://github.com/gizai/gizlang/discussions), bugs to
[Issues](https://github.com/gizai/gizlang/issues), and vulnerabilities to [SECURITY.md](SECURITY.md), never to an
issue. [GizStack](https://gizstack.com) hosts Gizlang apps (`giz deploy`); you do not need it to use Gizlang. If
Gizlang saves you time, you can [sponsor its development](https://gizstack.com/sponsor).

## License

Apache-2.0 ([LICENSE](LICENSE)), except [GizDesk](desk/), which is AGPL-3.0-only ([desk/LICENSE](desk/LICENSE)). Every file
states its license in SPDX form ([REUSE](https://reuse.software) compliant: `REUSE.toml`, `LICENSES/`). The components that Gizlang ships keep their own licenses ([NOTICE](NOTICE)).
