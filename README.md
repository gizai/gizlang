# Gizlang

Gizlang is a native programming language with the syntax of TypeScript. Its types also record effects, ownership
and contracts, so a change that breaks code it did not touch fails to compile. A program builds into one native
executable through LLVM, with no garbage collector. The same toolchain has a web framework (GizWeb) and a database
(GizDB) that speaks the PostgreSQL protocol.

```typescript
export type Point = { x: f64; y: f64; };

function norm(point: Point): f64 {
    return sqrt(point.x * point.x + point.y * point.y);
}

export function main(): void {
    const points: Vec<Point> = [{ x: 3.0, y: 4.0 }, { x: 6.0, y: 8.0 }];
    let total = 0.0;
    for (const point of points) { total = total + norm(point); }
    print(`${total}`);   // 15
}
```

Try it in the browser at [gizstack.com/play](https://gizstack.com/play), with no install.

## Install

```sh
curl -fsSL https://gizstack.com/install | sh       # macOS and Linux
```

```powershell
irm https://gizstack.com/install.ps1 | iex         # Windows
```

The installer puts `giz` in `~/.giz` and needs no administrator account. It checks the signature (Ed25519) and the
SHA-256 of every file before it installs anything. Today the released platform is Linux x86-64; on other platforms,
[build from source](#build-from-source).

## Your first program

```sh
giz init hello
cd hello
giz run main.giz       # Hello, world
giz test               # runs main.test.giz
giz live main.giz      # edit main.giz while it runs: the new code replaces the old
```

The [quickstart](https://gizstack.com/docs/start) goes on from here, and
[Gizlang for TypeScript programmers](docs/TYPESCRIPT.md) is the one page to read first.

## What is in it

| | |
| --- | --- |
| **Checked effects** | Each function has a row of `read`, `write`, `fail`, `console` and `io` effects. When a pure function starts to write, every caller that declared less fails to compile. |
| **Values and borrows** | Records, unions and `Vec` are values. `View` and `MutableView` are borrows that cannot escape. A closure captures only immutable values. |
| **Exact arithmetic** | `i64` and `u64` overflow is a fault, conversions are explicit, `f64` is strict IEEE. |
| **Contracts** | `requires` and `ensures` are code, checked at run time, with no effects. |
| **Live replacement** | `giz live` swaps the code of a running program when the new version checks and its tests pass. |
| **Native speed** | LLVM code for any CPU of the architecture, SIMD types, and copies of SIMD functions for AVX2 and AVX-512. [PERFORMANCE](docs/PERFORMANCE.md) has the rules and the measurements. |
| **GizWeb** | Pages, actions, static files and realtime from one program ([web/](web/README.md)). |
| **GizDB** | Transactions, analytics and search in one engine, on the PostgreSQL wire protocol ([DATABASE](docs/DATABASE.md)). |

Gizlang is young. The language, the compiler, the SDK and the runtime are in daily use, and every document under
`docs/` describes behavior that a test checks today. Versions are `0.y.z`: until 1.0, a new minor version can change
the language, and the [changelog](docs/developer/changelog.md) says what changed. The compiler, LLVM and the C runtime
are trusted code with no independent security review yet; do not run code you do not trust in the same process.

## Build from source

You need Linux (the tested platform), `clang`, `cmake`, `xz` and `curl`.

```sh
git clone https://github.com/gizai/gizlang
cd gizlang
bin/giz bootstrap                              # builds the compiler from its seed, to a fixed point
bin/giz tests/language/examples/norm.giz       # prints 15
bin/giz test language                          # the language tests
```

`bin/giz` builds the compiler and the CLI from this checkout and runs them; it takes every command of the released
`giz`. The first build takes a few minutes and downloads libuv at a pinned commit, checked by its SHA-256.

| Folder | What |
| --- | --- |
| `compiler/` | The compiler, written in Gizlang. It compiles itself to a fixed point and emits LLVM IR. |
| `bootstrap/` | The seed: the compiler's own LLVM IR. |
| `sdk/` | The standard library, imported as `gizlang:NAME`. |
| `runtime/` | The C platform layer: heap, I/O on libuv, processes, files. |
| `tools/` | The `giz` command and the developer tools, in Gizlang. |
| `db/`, `web/`, `storage/` | GizDB, GizWeb and GizFS, the global storage layer: packages imported as `gizdb`, `gizweb` and `gizfs` (`gizdb:typed` is `db/typed.giz`). |
| `vm/` | The JavaScript and Python engines that run npm and Python code. |
| `tests/`, `bench/`, `examples/` | Tests, benchmarks against other languages and systems, and programs that must build. |
| `docs/` | The design documents and the developer documentation of gizstack.com. |

Start with the [documentation index](docs/README.md): [LANGUAGE](docs/LANGUAGE.md), [SYSTEM](docs/SYSTEM.md),
[TOOLS](docs/TOOLS.md), [COMPILER](docs/COMPILER.md) and [RUNTIME](docs/RUNTIME.md).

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
