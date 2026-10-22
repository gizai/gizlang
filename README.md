# Gizlang

Gizlang is a programming language with the syntax of TypeScript that compiles to native code through LLVM. Its types
also record effects, ownership and contracts, so a change that breaks code it did not touch fails to compile. Values
are counted, not collected.

One toolchain gives the language and the libraries for the work around it: a database, a web framework, storage,
tensors and AI models, and device access. It also runs JavaScript, TypeScript and Python programs.

```typescript
type Shape = | { kind: "circle"; r: f64; } | { kind: "square"; side: f64; };

function area(s: Shape): f64 {
    match (s) {
        Shape.circle(r) => { return 3.14159 * r * r; }
        Shape.square(side) => { return side * side; }
    }
}

function main(): void {
    for (const s of [Shape.circle(1.0), Shape.square(2.0)]) { print(`area ${area(s)}`); }
}
```

Try it in the browser at [gizstack.com/play](https://gizstack.com/play), with no install.

## The parts

| Part | Import | What it gives | Start here |
| --- | --- | --- | --- |
| The language | | Records, unions, `match`, `Result`, generics, effects, contracts, markup | [Language guide](docs/guides/language.md) |
| Standard library | `gizlang:NAME` | System, files, text, JSON, HTTP, crypto, tasks, time, tests, formats, network | [Reference](docs/reference/README.md) |
| GizDB | `gizdb` | A SQL database in the program, or a PostgreSQL-protocol server: transactions, analytics, search, vectors, ML in SQL | [Use GizDB](docs/guides/data.md) |
| GizWeb | `gizweb` | Server-rendered web apps from pages, models and actions, with live views | [Build a web app](docs/guides/web.md) |
| GizFS | `gizfs` | Buckets and objects, embedded or on a range of machines | [Use storage](docs/guides/storage.md) |
| GizML | `gizml` | Tensors on the CPU and GPU, gradients, GPU kernels, language, image and video models | [Compute](docs/guides/compute.md), [AI models](docs/guides/ai.md) |
| GizHW | `gizhw` | GPUs, NPUs, cameras, audio, video codecs, sensors and other devices | [Compute](docs/guides/compute.md) |
| The VM | | JavaScript, TypeScript and Python programs, with npm packages and Node's modules | [JavaScript and Python](docs/guides/javascript-python.md) |
| The `giz` command | | Run, check, test, build, format, live code swap, packages, the language server | [Command line](docs/guides/command-line.md) |

The [tour](docs/tour.md) shows each part in one short program that runs.

## Install

```sh
curl -fsSL https://gizstack.com/install | sh       # macOS and Linux
```

```powershell
irm https://gizstack.com/install.ps1 | iex         # Windows
```

The installer puts `giz` in `~/.giz` and needs no administrator account. It checks the signature (Ed25519) and the
SHA-256 of every file before it installs anything. Then:

```sh
giz init hello && cd hello
giz run main.giz       # Hello, world
giz test               # runs main.test.giz
giz live main.giz      # edit main.giz while it runs: the new code replaces the old
```

[Start](docs/start.md) has the install options, the other channels and the next steps.

## Documentation

| You want to | Read |
| --- | --- |
| See what Gizlang can do | [Tour](docs/tour.md) |
| Install it and run a first program | [Start](docs/start.md) |
| Do a task, from an empty folder to a result | [Guides](docs/README.md#guides) |
| Run a server in production | [Operations](docs/README.md#operations) |
| Find an exact fact | [Reference](docs/reference/README.md) |
| Change Gizlang itself | [Internals](docs/README.md#internals), [CONTRIBUTING](CONTRIBUTING.md) |

Every page is listed in [the documentation index](docs/README.md). The same pages are at
[gizstack.com/docs](https://gizstack.com/docs).

Gizlang is young. Versions are `0.y.z`: until 1.0, a new minor version can change the language, and the
[changelog](docs/changelog.md) says what changed. The compiler, LLVM and the C runtime are trusted code with no
independent security review yet; do not run code you do not trust in the same process.

## Build from source

You need Linux (the tested platform), `clang`, `cmake`, `xz` and `curl`.

```sh
git clone https://github.com/gizai/gizlang
cd gizlang
bin/giz bootstrap                              # builds the compiler from its seed, to a fixed point
bin/giz tests/language/examples/norm.giz       # prints 15
bin/giz test language                          # the language tests
```

`bin/giz` builds the compiler and the CLI from this checkout and runs them. It takes every command of the released
`giz`.

| Folder | What |
| --- | --- |
| `compiler/` | The compiler, written in Gizlang. It compiles itself to a fixed point and emits LLVM IR. |
| `bootstrap/` | The seed: the compiler's own LLVM IR. |
| `runtime/` | The C platform layer: heap, I/O on libuv, processes, files. |
| `sdk/` | The standard library (`gizlang:NAME`). |
| `db/`, `web/`, `fs/`, `ml/`, `hw/` | The libraries `gizdb`, `gizweb`, `gizfs`, `gizml` and `gizhw`. |
| `vm/` | The VM that runs JavaScript and Python. |
| `tools/` | The `giz` command and the developer tools, in Gizlang. |
| `tests/`, `bench/`, `examples/` | Tests, benchmarks with their published results, and programs that must build. |
| `docs/` | The documentation. |

## Run it in the cloud

[GizStack](https://gizstack.com) hosts Gizlang apps: `giz deploy` puts the app in the current folder online at its own
address, with its database, storage and AI models. You do not need it to use Gizlang; everything in this repository
works on your own machines.

## Contribute

Bug reports, fixes and new tests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to build, test and send
a change, and [AGENTS.md](AGENTS.md) gives the rules of the code to people and coding agents alike. Questions go to
[Discussions](https://github.com/gizai/gizlang/discussions), bugs to [Issues](https://github.com/gizai/gizlang/issues),
and vulnerabilities to [SECURITY.md](SECURITY.md), never to an issue.

## Sponsor

Gizlang is free. If it saves you time, you can [sponsor its development](https://gizstack.com/sponsor).

## License

MIT ([LICENSE](LICENSE)). The components that Gizlang ships keep their own licenses ([NOTICE](NOTICE)).
