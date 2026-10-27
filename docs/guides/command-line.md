---
description: "The daily work with the giz command: make a project, run it, check it, test it and build it."
---
# Use the Gizlang command line

This guide shows the daily work with the `giz` command: make a project, run it, check it,
test it, format it, build an executable, update it live, and use packages. It also shows the
editor setup and the machine-readable output for AI agents.

- This guide is task-oriented. The command reference gives each option.
- Each example shows real output from the current toolchain. Long output is trimmed (`…`).
- To install the toolchain, refer to the [installation guide](../quickstart.md).

## Before you start

Run `giz help`. It prints what Gizlang is, the ten commands you use first, examples and the docs address, and exits
with status 0. `giz` with no arguments does the same, and `giz help --all` lists every command by group.

```sh
giz help
giz help check
```

```text
Gizlang 0.1.0: natively compiled TypeScript, with the whole stack built in.

Usage: giz COMMAND [ARGUMENT...]

Commands:
  init [DIR]       Create a project (--template desk or todo for an app)
  run FILE         Build and run a program (.giz, .ts, .js or .py)
  …
```

- `giz help COMMAND` and `giz COMMAND --help` print the flags, examples and exit codes of one command.
- An unknown command prints `unknown command NAME` on stderr, with the command it is a typo of, and exits with status 2.
  A program that does not exist (`giz run mian.giz`) is named as you typed it, with the file of its folder it is a typo
  of, and exits with status 1.
- `giz --version` (or `giz version`) prints the identity of the toolchain. `giz capabilities` gives it as JSON ([agents](#identify-the-toolchain)).
- `giz doctor` checks this machine: the system and its glibc, the toolchain, `giz` on PATH, free disk space, each GPU
  with its memory and driver, the models downloaded and the release host. Each line says `ok`, `warn` or `fail`, and
  under a problem the one step that fixes it. It exits with status 1 when a check fails. Paste its output into a bug
  report.
- `source <(giz completion bash)` loads the bash completion.
- `giz doc NAME` prints the docs of a module, a declaration or a command, for example `giz doc Json.get`.

## Make a project

`giz init NAME` makes a folder with `main.giz`, `main.test.giz` and a `package.json` that names the entry file and the
toolchain version. It pins no hash of your own files, so you edit them and add new ones freely.
`giz init NAME --template desk` copies the canonical GizDesk application instead; `visits` (a
web server over SQL).
You can also make the files yourself, as this section shows.

```sh
giz init hello
```

### A program of one or more files

A program is a `.giz` file with a `main` function. Relative imports bring in more files. No
manifest is necessary.

Make a folder `hello` with these three files.

`main.giz`:

```typescript gizlang title="main.giz"
import {System} from "gizlang:system";
import {greeting} from "./greet.giz";

function main(sys: System): void {
    const args = sys.arguments();
    let name = "world";
    if (args.length > 0) { name = args[0]; }
    print(greeting(name));
}
```

`greet.giz`:

```typescript gizlang title="greet.giz"
export function greeting(name: string): string {
    return "Hello, " + name + ".";
}
```

`greet.test.giz` (the tests of `greet.giz`):

```typescript gizlang title="greet.test.giz"
import {equal} from "gizlang:test";
import {greeting} from "./greet.giz";

function testGreeting(): void {
    equal(greeting("Ada"), "Hello, Ada.");
}
```

Run the program:

```sh
cd hello
giz main.giz Ada
```

```text
Hello, Ada.
```

The first run compiles the program. The next runs use the cache: in this test, the first run
took 0.66 s and the second run took 0.08 s.

### A package project

Use a `package.json` manifest when you want pinned sources, dependencies or publication. The
[next section](#the-project-manifest) shows the manifest. The Playground also exports a
project of this type ([start](../quickstart.md)).

## The project manifest

The `gizlang` section of `package.json` declares the package. It is the same contract that the
compiler uses ([packages](packages.md)).

```json
{
  "name": "geo",
  "version": "1.0.0",
  "gizlang": {
    "entry": { "path": "main.giz" },
    "modules": { "shapes": { "path": "shapes.giz" } }
  },
  "license": "MIT"
}
```

| Key | Meaning |
| --- | --- |
| `name`, `version` | The package identity. `giz publish` uses them. |
| `gizlang.version` | The toolchain release that runs the project; `giz` installs and runs it in the folder and below ([install](../quickstart.md#keep-the-toolchain-current)). `giz init` from a release writes it. |
| `gizlang.entry` | The executable entry source. A library may declare public modules without an entry. Its `sha256` pin is optional (see below). |
| `gizlang.modules` | Optional: the sources that other packages import by name, each with an optional pin. A relative import (`"./shapes.giz"`) needs no entry. |
| `gizlang.requires` | The lowest registry versions that the package needs, for example `{"geo": "1.0.0"}`. `giz get` writes it. |
| `gizlang.dependencies` | Package folders inside this package (`vendor/NAME`), each pinned by the sha256 of its `package.json`. `giz get` writes it. |
| `native` (on an entry or module) | The C libraries that the source can declare, for example `"native": ["m"]`. |

A module imports another module of its package by name (`"shapes"`), or a module of a
dependency as `"geo:shapes"`.

### Pin the sources

A source of your package needs no pin: the compiler reads it from your folder. A source that has a
sha256 pin must match it. When you change a pinned source, its pin becomes stale, and the package does
not compile:

```text
app/3:252: error E_PACKAGE_INTEGRITY: package manifest or pin problem
```

To refresh the pins, run `giz get DIR`. For a package without `requires`, it only writes
the pins (and runs npm when the package has npm dependencies). A package that you publish needs
its pins, because it becomes a dependency of other packages, and every source of a dependency is pinned.

```sh
giz get geo
```

The command prints nothing and exits with status 0. Then `geo/package.json` contains the pins:

```json
    "entry": {
      "path": "main.giz",
      "sha256": "d4f817e71aebdbbe930308588ec05fe6c5ad2cbcb4d2b47033d55681dc10a611"
    },
```

For a package with `requires`, `giz get DIR` also resolves the requirements from the
registry. Use `giz pin DIR` to refresh only the pins.

`giz pin DIR` refreshes the pins of `DIR/package.json`, and
of the manifests in its dependency folders first.

## Run a program

| Task | Command |
| --- | --- |
| Run a file | `giz main.giz ARG...` |
| Run a file (the same, explicit) | `giz run main.giz ARG...` |
| Run a package | `giz package.json ARG...` |
| Record the inputs of a run | `giz run --record run.log main.giz ARG...` |
| Run again from the record | `giz run --replay run.log main.giz` |

```sh
giz run main.giz Bob
```

```text
Hello, Bob.
```

A package runs from its manifest:

```sh
giz geo/package.json
```

```text
5
```

Here `main` prints `distance(Point(3.0, 4.0))`. When `main` returns a number, that number is the exit status of
the process; nothing prints it.

### Scripts

A `.giz` file can start with `#!/usr/bin/env giz`. Make it executable, and run it directly.
`giz` must be on `PATH`.

```sh
printf '#!/usr/bin/env giz\nfunction main(): void {\n    print("Hello from a script.");\n}\n' > script.giz
chmod +x script.giz
./script.giz
```

```text
Hello from a script.
```

### Record and replay

`--record LOG` writes the inputs of the run (arguments and other inputs) to LOG. `--replay LOG`
runs the program again with those inputs.

```sh
giz run --record run.log main.giz Zed
giz run --replay run.log main.giz
```

```text
Hello, Zed.
Hello, Zed.
```

## Check a program

`giz check FILE...` checks the types and effects of each FILE. A FILE is a `.giz` file, a
`.gizgraph` file or a `package.json`. `--json` takes one FILE. Then the command runs the tests of FILE and of each
`X.test.giz` file beside its sources. It runs only the tests whose meaning changed since they
passed.

```sh
giz check main.giz
```

```text
0 cached, 1 run, 0 failed
```

An error shows its file, line, column, code and source line. The exit status is 1.

```sh
giz check bad.giz
```

```text
bad.giz:2:11: error E_TYPE in main: type mismatch: expected i64, got string
        const n: i64 = "text";
              ^
```

| Exit status | Meaning |
| --- | --- |
| 0 | The source checks, and its tests pass. |
| 1 | An error or a failed test. |
| 2 | A usage error (for example, no FILE). |

For JSON diagnostics without tests, use `giz check --json FILE`
([agents](#source-diagnostics-as-json)).

## Test a program

A test is a function `testName(): void` with no parameters, or a vitest test. It passes when it returns without a
fault. The asserts are in `gizlang:test` (`equal`, `differ`, `check`, `refute`, `includes`, `equalLines`,
`equalItems`).

A vitest or Bun test file runs as it is. `vitest` and `bun:test` are `gizlang:test`:

```typescript gizlang title="math.test.giz"
import {describe, expect, test} from "vitest";

function add(a: number, b: number): number { return a + b; }

test("adds two numbers", () => {
    expect(add(1, 2)).toBe(3);
    expect(add(1, 2)).not.toBe(4);
});

describe("lists", () => {
    it("holds its items", () => {
        expect([1, 2, 3]).toHaveLength(3);
        expect([1, 2, 3]).toContain(2);
    });
});
```

- `test("name", () => { ... })` and `it` declare a test at the top of a file or in a `describe` group. `.skip` leaves
  one out. A group holds tests and groups only.
- `expect(actual)` takes `toBe`, `toEqual`, `toStrictEqual`, `toHaveLength`, `toContain`, `toMatch` (a part of a
  string), `toBeTruthy`, `toBeFalsy`, `toBeGreaterThan`, `toBeGreaterThanOrEqual`, `toBeLessThan`,
  `toBeLessThanOrEqual`, `toBeCloseTo`, `toBeUndefined`, `toBeNull` and `toBeDefined`, each also after `.not`. Each is
  the assertion of `gizlang:test` that says the same, so a failure shows the values.

Run the tests of one file:

```sh
giz test math.test.giz
```

```text
✓ math.test.giz  2 passed
```

Run them again. A test that passed at the same meaning does not run again:

```text
✓ math.test.giz  2 cached
```

The meaning of a test does not include names, comments or layout. Thus a rename or a comment
causes no test to run again.

A failed assert shows the values, the line of the test, and a replay test:

```text
✗ math.test.giz  1 failed, 1 passed
  ✗ adds two numbers  R004
    gizlang: R004 assertion failed
        at equal (gizlang:test) (actual = 3, expected = 4)
        at adds two numbers (math.test.giz:6)
    gizlang: replay: function testReplayEqual(): void { equal(3.0, 4.0); }
```

- `giz test FILE...` runs only the tests in each FILE, in turn, and fails when one of them fails. `giz test greet.giz` does not run
  `greet.test.giz`. Use `giz check greet.giz` to run both.
- `giz test package.json` runs the tests of the package sources.
- `giz test` with no argument runs every `*.test.giz` file under the current folder, outside
  hidden folders and `node_modules`. With more than one file, the totals follow:

  ```text
   Test Files  1 failed | 2 passed (3)
        Tests  1 failed | 5 passed | 2 cached (8)
  ```

- `giz test --watch [FILE...]` runs the tests again after each change of a file in the folders of their sources. A
  test whose meaning did not change stays cached, so a run after an edit runs only the tests that the edit reaches.
- In a terminal, the marks are in color and each file shows its time.
- At the top of a Gizlang checkout, `giz test` with no argument runs the toolchain's own cases and suites; there
  and below, a FOLDER, a FILTER or `--shard I/N` runs some of them ([the guide to the tests](https://github.com/gizai/gizlang/blob/main/tests/README.md)).

## Format source files

`giz fmt FILE...` sets the indentation by bracket depth (4 spaces for each level) and the
spaces between tokens. It writes a file only when the tokens stay the same. Thus it cannot
change the meaning of a file. Before the layout, it rewrites old spellings, such as
`join(v, s)` and `"n=" + string(n)`, to the modern `v.join(s)` and `` `n=${n}` ``, where the
checker proves them the same, and removes unused imports.

```sh
giz fmt --check messy.giz main.giz greet.giz
```

```text
messy.giz
```

`--check` lists the files that are not formatted, and exits with status 1. Without `--check`,
the command formats the files and lists the changed files.

```sh
giz fmt messy.giz
```

Before:

```typescript gizlang
function twice(x:i64):i64{
return x*2;
}
```

After:

```typescript gizlang
function twice(x: i64): i64 {
    return x * 2;
}
```

`giz fmt` rewrites a `Result<T, E>` function as `T throws E` only when the function is not exported, because the
callers of an exported function can be in other programs. `giz fmt --tree ROOT...` checks every program under the
ROOTs (each package, and each `.giz` file outside a package) and rewrites each exported function that no program
reads in another way: a call that keeps its `Result` ([LANGUAGE](../reference/language.md#errors)), or a local
that holds the `Result` and goes on as an argument where a `Result` is due. `--count` before the ROOTs lists these
functions and their count, and changes nothing. `-- AREA...` after the ROOTs limits the rewrite to the files under
the AREAs. If a program does not check, the command lists it and changes nothing.

```sh
giz fmt --tree --count . ../app
giz fmt --tree . ../app -- lib/
```

## Build an executable

`giz build FILE -o OUT` writes `OUT.licenses` beside the executable. Keep
this file when you distribute the program. Each notice gives the component,
its source or system package version, its SPDX identifier and its full license
text. The link inputs select the components. A library outside those inputs is
not listed.
The runtime includes libuv. On Linux and macOS the program loads it from the toolchain's versions folder
(`libgizlang_runtime.so` or `.dylib`, with OpenSSL), so a copy that runs on a machine without the toolchain is built with
`GIZLANG_RUNTIME_STATIC=1`. The native driver also adds system inputs.
The Wasm runtime has no third-party link inputs, so its notice file is empty.

To print the native notices without building an executable, run:

```sh
giz licenses main.giz
```

The text matches the native build's notice file on the same toolchain and
system. The command emits link declarations and asks the driver for its link
command. It does not run the linker. A missing component mapping, version or
license text is an error. The toolchain holds the component mappings and their license texts.

`giz build FILE` compiles FILE (a `.giz` file or a `package.json`) to a native executable
for this CPU. It prints the path of the executable.

```sh
giz build main.giz -o hello
./hello Eve
```

```text
hello
Hello, Eve.
```

| Option | Result |
| --- | --- |
| (none) | An executable for any x86-64 or ARM64 CPU, in the build directory (`…/build/main`). A Linux program runs on glibc 2.35 and later. |
| `-o PATH` | The executable at PATH. It may come before or after FILE. |
| `--fast` | Link fast: -O0. The test runner builds its suites so, and every build inside a suite is linked so too. Do not use it for a program that you ship. |
| `--release` | Link optimized (-O2, ThinLTO) inside a test run as well, for a suite that measures speed. |
| `--store` | Build into the machine store only, with no output file. |
| `--wasm` | A wasm64 module. |

`giz run FILE` (and running a `.giz` file directly) is optimized without waiting: it runs the optimized program when the store has it; otherwise it runs a -O0 build at once and builds the optimized one in the background, which the next run takes. `run --release` waits for the optimized build; `run --fast` always takes -O0.

- The build directory is `$GIZLANG_CACHE/build` for an installed toolchain
  ([environment variables](#environment-variables)).
- No build is for the CPU of the machine that builds it, so you can copy an executable to
  another machine of the same architecture. On x86-64, each function that uses SIMD types
  also has copies for x86-64-v3 and v4, and runs the copy for the highest level that the CPU has.

### WebAssembly

A wasm64 module gets only the console. A program that uses `System` (for example
`sys.arguments()`) does not link as a module.

```sh
giz build --wasm plain.giz -o plain.wasm
giz wasm plain.giz
```

```text
plain.wasm
Hello from wasm.
```

- `giz wasm FILE` runs the module in Node (`runtime/wasm.mjs`). An installed release does
  not have this host. It refuses the command and tells you to use `build --wasm`.

## Live updates

`giz live FILE` runs `main`. When a `.giz` file or `package.json` in the folder of FILE
changes, the command builds a new generation. It publishes that code when the code checks. With
`--tests`, it also runs the tests first, also the `X.test.giz` files, and publishes the code only
when they pass. The generation itself holds those tests: the command links no separate test
program, and it runs them in a new process that loads the generation
(`gizlang-live --run-tests`). A deployed host (`live --accept`, `deploy --live`)
always tests a change.

The live host keeps one builder worker resident. A warm edit reuses its package closure and resident compiler; a worker failure retries the generation with a fresh CLI and keeps the previous generation serving. Publication is atomic at the complete-generation boundary, so a signature, type, global, initialization or route change cannot mix layouts from different generations.

`tick.giz`:

```typescript gizlang
import * as Task from "gizlang:task";

function message(): string {
    return "version 1";
}
function main(): void {
    let i = 0;
    while (i < 40) {
        print(message());
        Task.sleep(500);
        i += 1;
    }
}
```

```sh
giz live tick.giz
```

Change `"version 1"` to `"version 2"` in the file while the program runs. The output (status
lines go to standard error):

```text
gizlang: generation built: prepare 136 ms, emit 30 ms, tests 5 ms, link 1910 ms
gizlang-live: generation 1 published (10 functions, loaded in 0 ms)
version 1
version 1
…
gizlang: generation built: prepare 9 ms, emit 16 ms, tests 7 ms, link 82 ms
gizlang-live: generation 2 published (10 functions, loaded in 0 ms)
version 2
version 2
…
```

- The loop of `main` keeps the code that it started with. Thus, put the work that you want to
  change in named functions or lambdas: a lambda that the loop calls, such as an `Http.serve`
  handler, runs its new code at its next call.
- When the new code does not check (or, with `--tests`, a test fails), the program continues
  with the old code:

  ```text
  tick.giz:4:5: error E_TYPE in message: type mismatch: expected string, got i64
          return 7;
          ^^^^^^
  gizlang-live: generation rejected; generation 1 keeps running
  ```

### Deploy to a live host

A deployed program runs under a live host too. Send it only the files that you changed. The
process, its named state and its open connections stay.

1. On the server, run the program as a deployed host. KEYS is a file of the hex Ed25519 public
   keys that the host trusts, one on each line (`giz public-key SEED` prints one):

   ```sh
   giz live --accept 0.0.0.0:7070 --trusted /etc/app/keys \
     --tls-chain /etc/app/chain.pem --tls-key /etc/app/key.pem app/main.giz
   ```

   With `--tls-chain` and `--tls-key` (a PEM certificate chain and its key) the files travel over
   TLS. Without them they travel as plain HTTP, readable on the way: use that only on loopback or
   inside a tunnel.

2. In the folder of the program on your machine, send the changed files. `GIZLANG_SIGNING_KEY`
   is the file of your 32-byte seed:

   ```sh
   giz deploy --live https://server:7070 --json main.giz
   ```

   ```text
   {"result":"published","generation":2,"error":"","ms":57}
   ```

The host writes the files into the folder of its program. Then it checks, tests and compiles
them as for an edit, and publishes them into the running process. `ms` is the time from
signing to the new code serving. The host refuses a unit, and the old code keeps serving, when:

| Cause | Status |
| --- | --- |
| The unit has no signature, a key that the host does not trust, or a signature that does not verify. | 403 |
| The unit was signed more than 5 minutes from the time of the host, or is older than the last unit taken. | 403 |
| The compiler or runtime of the sender is not the compiler and runtime of the host. | 409 |
| The unit does not check, or a test fails. The host takes its files out again. | 409 |

The endpoint is plain HTTP. The signature authenticates each unit, but the source is not
encrypted. Put a TLS proxy in front of the host when the network is not trusted.

## Dependencies and packages

### Registries

The registry is `$GIZLANG_REGISTRY`. It is one of these:

- a local folder of `NAME/VERSION` packages;
- that folder served over HTTP or HTTPS.

When `GIZLANG_REGISTRY` is not set, the registry is `https://gizstack.com/packages`. A version
never changes after its publication.

The examples below use a local folder registry:

```sh
export GIZLANG_REGISTRY="$PWD/registry"
```

### Publish a package

`giz publish DIR` publishes the package in DIR under the `name` and `version` of its
manifest. Pin the package first (`giz get DIR`).

```sh
giz publish geo
```

```text
geo@1.0.0
```

The optional second argument asserts the identity. A different identity fails:

```sh
giz publish geo geo@2.0.0
```

```text
gizlang: publish identity does not match package.json
```

A version that exists already fails:

```text
gizlang: geo@1.0.0 is published already or publication failed; a version never changes
```

The local registry now has `registry/geo/1.0.0/` with `package.json`, `main.giz` and
`shapes.giz`.

Publication to an HTTPS registry needs
`GIZLANG_REGISTRY_TOKEN`, `GIZLANG_REGISTRY_ORG` and
`GIZLANG_REGISTRY_VISIBILITY=public` or `private`. Without them, the command stops with
"set GIZLANG_REGISTRY_TOKEN, GIZLANG_REGISTRY_ORG and GIZLANG_REGISTRY_VISIBILITY=public|private
to publish". Get the token at [gizstack.com/token](https://gizstack.com/token) after you sign in.

### Add a dependency

Make a package `app` that uses `geo`. `app/main.giz`:

```typescript gizlang error=E_MODULE
import {Point, distance} from "geo:shapes";
function main(): void {
    print(string(distance(Point(6.0, 8.0))));
}
```

`app/package.json`:

```json
{
  "name": "app",
  "private": true,
  "gizlang": {
    "entry": { "path": "main.giz", "sha256": "" },
    "modules": {}
  }
}
```

`giz get DIR NAME@VERSION` raises the requirement, puts the selected version in
`DIR/vendor/`, and refreshes the pins. It prints each selected package.

```sh
giz get app geo@1.0.0
giz app/package.json
```

```text
geo 1.0.0
10
```

The manifest now has `requires` and `dependencies`:

```json
    "requires": {
      "geo": "1.0.0"
    },
    "dependencies": {
      "geo": {
        "path": "vendor/geo",
        "sha256": "75009ea412cc175d868e6fd2280ea329ccf16084f5c063acd588a5d01d89fa4a"
      }
    }
```

- For each name, `get` selects the highest version that the requirement graph asks for
  (minimal version selection). The build changes only when a requirement changes.
- A new major version is a new name.
- Run `giz get DIR` again with no versions to restore the requirements and refresh the
  pins. This reads the registry. With the default registry, `get` stops with an error when the
  registry does not have a required package (for example
  `gizlang: package.json: registry returned HTTP 404`).

### Validate a package offline

`giz get --frozen DIR` validates the pinned package closure that is on disk. It does not
write files, select versions or use the network. Use it in CI and before a release.

```sh
giz get --frozen app
```

```text
geo 1.0.0
```

A changed dependency source fails:

```text
gizlang: vendor/geo/shapes.giz is missing or does not match its sha256
```

### npm packages

`giz get DIR npm:NAME@SPEC` runs
`npm install --prefix DIR --save-exact --ignore-scripts` and records the package in the npm
`dependencies` of `DIR/package.json`. Installation scripts never run. A program loads it
on the VM in its own process: `Vm.javascript(sys).load("NAME")`
([SYSTEM](../internals/system.md#javascript-and-python)).

## The REPL

`giz repl` reads, checks, runs and prints. Declarations stay in the session. Statements
run after the earlier statements. The REPL prints the value of an expression.

```sh
printf 'function square(x: i64): i64 { return x * x; }\nconst n = square(7);\nn + 1\n:quit\n' | giz repl
```

```text
Gizlang REPL. :show, :reset, :quit
giz> giz> giz> 50
giz>
```

In a terminal, type the same lines after the `giz>` prompt.

| Command | Effect |
| --- | --- |
| `:show` | Prints the program of the session. |
| `:reset` | Starts a new session. |
| `:quit` | Stops the REPL. |

An entry continues on the next line while a bracket or a string is open.

## Editor setup

`giz lsp` runs the language server on standard input and output (LSP 3.17). Editors use
the same toolchain as the CLI.

The server gives diagnostics on open and change, document symbols, hover with signatures and
inferred effects, definitions, references, completion (the members of a value after `.`), signature help,
formatting (as `giz fmt`), rename (checked by the compiler), semantic tokens, folding ranges and workspace
symbols. Positions use UTF-16.

A framed session with an `initialize` request and a `didOpen` of a file with a type error
gave:

```text
{"jsonrpc":"2.0","id":1,"result":{"capabilities":{"positionEncoding":"utf-16","textDocumentSync":{"openClose":true,"change":1},"documentSymbolProvider":true,"hoverProvider":true,"definitionProvider":true,"referencesProvider":true,"completionProvider":{"triggerCharacters":["."]},"signatureHelpProvider":{"triggerCharacters":["(",","],"retriggerCharacters":[")"]},"documentFormattingProvider":true,"renameProvider":{"prepareProvider":true},"semanticTokensProvider":{"legend":{"tokenTypes":["type","enum","interface","function","method","variable"],"tokenModifiers":["declaration"]},"full":true},"foldingRangeProvider":true,"workspaceSymbolProvider":true,"inlayHintProvider":true,"codeActionProvider":{"codeActionKinds":["quickfix"]}},"serverInfo":{"name":"gizlang-lsp","version":"0.1"}}}
{"jsonrpc":"2.0","method":"textDocument/publishDiagnostics","params":{"uri":"file:///…/a.giz","version":1,"diagnostics":[{"range":{"start":{"line":1,"character":10},"end":{"line":1,"character":11}},"severity":1,"code":"E_TYPE","codeDescription":{"href":"https://gizstack.com/docs/reference/language#compile-errors"},"source":"gizlang","message":"E_TYPE in main"}]}}
```

### VS Code

:::status{of="lsp"}
:::

The toolchain release carries the Gizlang extension. Install it, and again after each upgrade:

```sh
giz vscode
```

This runs `code --install-extension` on the release's `share/gizlang/vscode/gizlang.vsix`. It finds VS Code on `PATH`
(`code`, `code-insiders`, `codium`) or in its standard install folder (`/Applications` on macOS, where a first install
leaves `code` off `PATH`; `%LOCALAPPDATA%\Programs` on Windows). Without VS Code it says how to install it on your system.
With only `@gizai/cli` installed, `giz vscode` first installs the toolchain.

It starts `giz lsp` and adds the Test Explorer, debugging (see [Debugging](#debugging)), the `giz` task type and the
Run, Debug, Check and Test File commands. Set `gizlang.path` to your `giz` when it is not on `PATH`.

### Neovim

For Neovim 0.11 and later, put this in `init.lua`. The lspconfig plugin is not necessary.

```lua
vim.filetype.add({ extension = { giz = 'gizlang' } })
vim.lsp.config('gizlang', {
  cmd = { '/absolute/path/to/gizlang', 'lsp' },
  filetypes = { 'gizlang' },
  root_markers = { 'package.json', '.git' },
})
vim.lsp.enable('gizlang')
```

## Debugging

`giz build --debug` builds a program for a debugger: unoptimized, with DWARF for its `.giz` lines, functions,
arguments and locals.

```sh
giz build --debug main.giz -o app
gdb ./app
```

In gdb, `break main.giz:12` or `break total` stops there, `next` and `step` go by source line, `bt` shows the Gizlang
functions and lines, and `info args`, `info locals` and `print` show values by their Gizlang names:

```text
Breakpoint 1, show (n=4, label=...) at main.giz:8
(gdb) info locals
p = {x = 4, y = 1.5}
words = {data = 0x555555a60060, length = 4}
flag = true
(gdb) print *words.data@words.length
$1 = {1, 2, 3, 4}
```

A `string`, `bytes` or `Vec` value is `{data, length}`. A record shows its fields. lldb reads the same information.

In VS Code, the Gizlang extension debugs the open file with F5 or **Gizlang: Debug File**. It builds the file with
`giz build --debug` and runs it under gdb 14 or later (`gdb -i=dap`), or under lldb-dap with `"debugger": "lldb-dap"`
in `launch.json`. Breakpoints, stepping, the call stack and the variables work as in any other language:

```json
{
  "type": "gizlang",
  "request": "launch",
  "name": "Debug Gizlang file",
  "program": "${file}",
  "args": []
}
```

## Environment variables

| Variable | Effect |
| --- | --- |
| `GIZLANG_CACHE` | The store of compiled units, test passes and executables. The default is `$XDG_CACHE_HOME/gizlang`, else `$HOME/.cache/gizlang`. One store serves all projects on the machine. Once an hour a command removes what nobody used for seven days, then the least recently used files past `GIZLANG_CACHE_GB` (default 150, at most half of its disk). |
| `GIZLANG_REGISTRY` | The package registry: a folder, or an HTTP or HTTPS URL. The default is `https://gizstack.com/packages`. |
| `GIZLANG_REGISTRY_TOKEN` | The bearer token for an HTTPS registry. Not sent over plain HTTP. |
| `GIZLANG_REGISTRY_ORG`, `GIZLANG_REGISTRY_VISIBILITY` | The organization and the visibility (`public` or `private`) of a remote publication. |
| `GIZLANG_SHARED_CACHE`, `GIZLANG_TRUSTED_KEYS` | A shared store of units and executables that other machines built, and the hex Ed25519 public keys (comma separated) whose signatures you accept. A file without a trusted signature is not used. |
| `GIZLANG_SIGNING_KEY` | A file with a 32-byte Ed25519 seed. The machine signs what it builds, for a shared store. |

To set the cache for one command:

```sh
GIZLANG_CACHE="$HOME/tmp/gizlang-cache" giz main.giz Cy
```

```text
Hello, Cy.
```

The cache folder then contains `clang`, `linked`, `locks`, `runs` and `units`. You can remove
the cache folder. The next command builds again.

The same hourly pass removes the temporary folders of Gizlang programs (`$TMPDIR/gizlang-XXXXXX`, else
`/tmp/gizlang-XXXXXX`) that are older than a day and that no process has open or works in. These folders are what a
program that was killed left behind.

`giz public-key SEED` prints the public key of a signing seed, for `GIZLANG_TRUSTED_KEYS`:

```sh
giz public-key seed.key
```

```text
1974b90e9fc9dd005bafce07b5914fd1b03c04c5cc18507f2980a2b26ff55a45
```

## Machine-readable output for agents

Humans, editors and agents use the same `giz` command. Read the exit status together with
the output. Refer also to [Gizlang for agents](https://gizstack.com/docs/platform/agents).

| Task | Command | Output |
| --- | --- | --- |
| Identify the toolchain and its operations | `giz capabilities` | JSON (`gizlang.capabilities.v1`) |
| Get source diagnostics, without tests or execution | `giz check --json FILE` | JSON, or nothing |
| Read declarations, effects and the source hash | `giz outline --json FILE` | JSON |
| Change declarations in one checked transaction | `giz edit FILE` (request on standard input) | Report, or JSON (`gizlang.edit`) |
| Read the declarations about some words | `giz context FILE WORD...` | Source text |
| Read the canonical source, with sugar written out | `giz project FILE` | Source text |
| Make JSON functions for record types | `giz codec FILE TYPE...` | Source text |
| Validate pinned packages offline | `giz get --frozen DIR` | One line for each package |

### Identify the toolchain

```sh
giz capabilities
```

```text
{"schema":"gizlang.capabilities.v1","toolchain":{"id":"c1b4eff5e7c7e66d","runtime":"164448871966e74d","mode":"source","releaseTarget":null,"revision":null,"moduleAbi":null},"operations":[{"command":"FILE.giz","usage":"giz FILE.giz ARG...       run FILE (also as #!/usr/bin/env giz)","available":true,"requiresPrivateSource":false},…],"safety":{…}}
```

- `operations` lists each command with its `group` (as `help` shows it), `available` and `requiresPrivateSource`.
- `safety` states the guarantees, for example: "check --json performs source diagnostics
  without tests or program execution".
- The output grants no authority. Keep the same toolchain for all of an operation.

### Source diagnostics as JSON

`giz check --json FILE` prints nothing and exits with 0 when the source checks. It does
not run tests. An error is one JSON object, and the exit status is 1:

```sh
giz check --json bad.giz
```

```text
{"error":{"code":"E_TYPE","token":8,"error_id":"gizlang.native.E_TYPE.8","stable_id":"main","location":{"buffer":"prepared_input","encoding":"utf8_bytes","start":55,"end":56,"source":{"path":"","start":55,"end":56}},"call_site":null,…,"counterexample":{"available":false,…},"replay":{"available":false,…}}}
```

- `code` is the error code. `stable_id` names the declaration.
- The byte offsets in `location` are offsets in the prepared compiler input, not always in
  your file. For line and column, use the text output of
  `giz check FILE`.

### Outline

```sh
giz outline greet.giz
```

```text
greet.giz:1  export function greeting(name: string): string  effects {fail}
```

A script reads the same as JSON:

```sh
giz outline --json greet.giz
```

```text
{"hash":"1da311351ed16034","entry":"","declarations":[{"name":"greeting","kind":"function","start":0,"end":85,"location":{"path":"","start":0,"end":85},…,"effects":"fail","exported":true,"parameters":[{"name":"name","type":"string",…}],"result":"string",…}],"files":[…],"symbols":[…],"bindings":[…]}
```

- `hash` is the base of an edit request.
- For a program of more than one file, `location` gives the file and the byte span in that
  file. `start` and `end` are offsets in the compiler input.

### Edit declarations

`giz edit FILE` applies a JSON edit request from standard input as one transaction. The edits change declarations
by name:

```sh
echo '{"base": "1da311351ed16034", "edits": [{"replace": "greeting", "with": "export function greeting(name: string): string { return `Hi, ${name}.`; }"}]}' | giz edit greet.giz
```

- An edit is `{"replace": NAME, "with": TEXT}`, `{"delete": NAME}` or `{"insert": TEXT}`. Instead of these, a request
  can hold only renames (`[{"rename": NAME, "to": NEW}]`) or one move to another module
  (`[{"move": NAME, "from": MODULE, "to": MODULE}]`), which also rewrites the importers.
- `base` is the `hash` of `giz outline`. When the source changed since then, the edit is refused before anything is
  written. The edited program must also pass the full check, or no file changes.
- The report names what changed, the effects that changed, the functions whose behavior can change and the tests
  that cover them. `--json` gives it as `gizlang.edit`.

### Context

```sh
giz context greet.giz greeting
```

```text
// 1 of 1 declarations mention greeting

export function greeting(name: string): string {
    return "Hello, " + name + ".";
}
```

### Canonical source and codecs

`giz project FILE` prints the source with sugar written out:

```text
function twice(x: i64): i64 {
return (x * 2);
}
```

`giz codec FILE TYPE...` prints `encodeT`, `decodeT`, `writeT` and `readT` for the record
types:

```sh
giz codec types.giz Item
```

```text
import {JsonReader, JsonError, reader, writeString, writeInteger, writeNumber} from "gizlang:json";
…
export function encodeItem(value: Item): string { let out = b""; writeItem(out, value); return string(out); }
export function decodeItem(text: string): _JsonCodecCore.Result<Item, JsonError> {
…
```

`giz bind HEADER LIB NAME...` prints `declare` lines for
the named C functions of a header. Review the lines before you paste them.

---

## Verified CLI, editor, debugger and test workflows

This section records the verified examples and measurements for this topic. The source and test paths in this document remain authoritative.

## 1. Project Scaffolding: `giz init`

The `giz init` command establishes project boundaries from canonical templates:

```sh
giz init <directory> [--template NAME]
```

### Supported Official Templates:
- Default (no template): A minimal starter project with `main.giz`, `main.test.giz`, and `package.json`.
- `--template desk`: Scaffolds the standalone GizDesk AI agent workspace with multi-model chat, artifacts pane, and tool integrations.
- `--template todo`: Scaffolds a collaborative real-time web application over a typed GizDB table with multi-tab live synchronization.
- `--template visits`: Scaffolds a high-throughput HTTP web service with SQL data persistence.

```sh
giz init hello-project
cd hello-project
ls -la
```

---

## 2. Fast Static Diagnostics: `giz check`

`giz check <files...>` runs lexical analysis, AST parsing, and type-checking without emitting LLVM IR or executing machine code. It provides instantaneous feedback on syntax errors, type mismatches, and ownership violations (`E_IMMUTABLE`):

```sh
giz check main.giz
```

If errors exist, diagnostics pinpoint the file, line, column, and error code:
```text
main.giz:12:15: error E_TYPE in compute: type mismatch: expected i64, got string
    return "invalid";
           ^^^^^^^^^
```

---

## 3. Idempotent Code Layout: `giz fmt`

`giz fmt <files...>` reformats source code according to the canonical AST formatting grammar. It operates idempotently and ensures zero stylistic drift across team checkouts.

---

## 4. In-Terminal Documentation Lookup: `giz doc`

`giz doc <symbol>` queries the built-in SDK symbol database (`share/gizlang/reference.json`) and prints function signatures, parameter descriptions, return types, and doc comments directly in the terminal:

```sh
giz doc Json.get
```

### Verified CLI Output:
```text output
function Json.get(self: Json, key: string): Option<Json>    (gizlang:json#Json.get)

The value under `key` of an object; none for a missing key or another kind.
```

---

## 5. Machine Health & Hardware Auditing: `giz doctor`

`giz doctor` audits host compatibility, CPU features, glibc versions, disk space, and GPU accelerator readiness:

```sh
giz doctor
```

### Verified Machine Audit:
```text output
ok   system   Linux 6.17.0-41-generic x86_64, glibc 2.39
ok   giz      giz source (compiler 8fb609a069641bc6, runtime 62d78532220f497b)
ok   PATH     /home/you/.nvm/versions/node/v24.14.0/bin/giz
ok   disk     48.0 GB free in /home/you/.cache/gizlang
ok   GPU      AMD card0, 32.0 GB VRAM, ROCm ready
ok   models   6 in /home/you/.cache/gizlang/huggingface
ok   network  gizstack.com answers

No problems found.
```

---

## 6. AI Agent Toolchain Metadata: `giz capabilities`

`giz capabilities` emits an authoritative JSON specification (`gizlang.capabilities.v1`) listing available commands, compiler flags, supported file extensions, and execution constraints. Autonomous AI agents query this endpoint to self-discover toolchain capabilities dynamically without parsing human-targeted `--help` text.

---

## Verified CLI, editor, debugger and test workflows

This section records the verified examples and measurements for this topic. The source and test paths in this document remain authoritative.

## 1. Extension Architecture

The official Gizlang VS Code extension (`tools/vscode/`) provides first-class language intelligence for `.giz` source files and `.ghtml` (GSX reactive web templates).

Instead of maintaining a separate TypeScript-based parser or regex heuristics in the editor, the extension delegates directly to the native `giz lsp` process. As a result, the diagnostics, completions, and type hints shown in the editor are identical to those generated by the AOT compiler:

```
┌─────────────────────────────────┐
│     VS Code Editor GUI          │
│   (Syntax, Tests, DAP Debug)    │
└──────────────┬──────────────────┘
               │ JSON-RPC (stdio)
               ▼
┌─────────────────────────────────┐
│        giz lsp Daemon           │
│   (AOT Compiler AST & Types)    │
└─────────────────────────────────┘
```

---

## 2. Language Server Protocol (LSP) Capabilities

1. **Diagnostics As You Type**: Static type checking, syntax verification, and ownership rules are verified continuously. Diagnostic messages include the compiler error code (e.g. `E_IMMUTABLE`, `E_TYPE`, `E_PARSE`) and automated quick-fix edits.
2. **Inlay Type Hints**: Variable bindings without explicit type annotations receive subtle inline type hints derived by the compiler's Hindley-Milner-style inference engine.
3. **Semantic Highlighting**: Distinguishes between value types, mutable bindings, function parameters, imported modules, and tagged union constructors.
4. **Symbol Navigation & Rename**: Supports Go to Definition (`F12`), Find All References (`Shift+F12`), Document Symbols (`Ctrl+Shift+O`), and Workspace Symbol Search (`Ctrl+T`). Renaming a symbol renames all references atomically across the codebase after compiler type verification.
5. **Format-On-Save**: Automatically runs `giz fmt` on save, guaranteeing uniform code styling.

---

## 3. Test Explorer Integration

The extension automatically scans workspace files matching `*.test.giz` and populates the native VS Code Test Explorer panel:
- Discovers top-level `test...` functions and `Test.case(...)` blocks.
- Allows running or debugging individual test cases or entire test trees with a single click.
- Leverages the `giz test` caching engine: tests whose code dependencies have not changed indicate instant passed status without re-compilation.

---

## Verified CLI, editor, debugger and test workflows

This section records the verified examples and measurements for this topic. The source and test paths in this document remain authoritative.

## 1. DWARF Generation & Native Debugging

Gizlang compiles directly to native machine code. Debugging does not rely on JavaScript source maps; instead, the compiler emits native **DWARF 5 debug symbols** directly into the binary when built with the `--debug` flag:

```sh
giz build --debug main.giz -o debug_app
```

The DWARF tables map machine instructions directly to source lines, filenames, function scopes, and memory variable layouts.

---

## 2. VS Code `launch.json` Configuration

In VS Code, pressing `F5` in an active `.giz` file triggers the DAP integration:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "gizlang",
      "request": "launch",
      "name": "Debug Gizlang file",
      "program": "${file}",
      "args": [],
      "debugger": "gdb"
    }
  ]
}
```

### Configuration Options:
| Field | Type | Description |
| :--- | :--- | :--- |
| `program` | string | Target `.giz` entry file to compile and debug. |
| `args` | array | Arguments passed to the target program. |
| `debugger` | string | Debugger backend: `"gdb"` (default, uses `gdb -i=dap`) or `"lldb-dap"`. |
| `debuggerPath` | string | Optional custom path to GDB or LLDB binary if not in host `$PATH`. |

---

## 3. Variable Inspection & Native Data Layouts

During an active breakpoint pause, the VS Code Variables panel displays native Gizlang values using their actual memory representation:

1. **Primitive Scalars (`i64`, `u64`, `f64`, `bool`)**: Displayed directly as numerical and boolean values.
2. **Strings (`string`)**: Rendered as UTF-8 string text. In memory, a string consists of a `{ const char* data, int64_t length }` struct.
3. **Byte Buffers (`bytes`)**: Rendered with length and hex byte preview.
4. **Vectors (`Vec<T>`)**: Displayed with length and expandable elements. In the GDB/DAP debug console, inspecting raw memory slice can be executed via:
   ```text
   -exec print *v.data@v.length
   ```
5. **Records & Tagged Unions**: Field members are displayed by their record key names, with union tag variants prominently identified.

---

## Verified CLI, editor, debugger and test workflows

This section records the verified examples and measurements for this topic. The source and test paths in this document remain authoritative.

## 1. The `giz test` Runner Architecture

Running tests via `giz test [path]` executes functions matching `test*` across all `*.test.giz` files:

```sh
giz test tests/language/types
```

### Verified Execution Output:
```text output
gizlang: running on host1 (slot 1)
0 cached, 171 passed, 0 failed
```

### Semantic Hashing & Instant Caching
Unlike traditional test runners that rerun all tests regardless of modifications, the Gizlang test harness computes a cryptographic hash over the AST tokens of each test function and all transitively imported module dependencies. If neither the test nor its dependencies have changed, `giz test` returns an instant cached pass in 0 milliseconds, reserving compute power for modified paths.

---

## 2. Golden Test Verification (`.expected`)

For compiler output, parser ASTs, and CLI tools, the test runner compares the exact standard output against golden reference files (`*.expected`):

```sh
tests/sdk/text/text.giz ──> executes ──> matches tests/sdk/text/text.expected
```

If the output diverges by even a single byte, the test runner fails and displays a unified color diff.

---

## 3. Native Browser End-to-End Journeys via CDP (`cdp.giz`)

Gizlang includes a native, zero-dependency Chrome DevTools Protocol client ([`tools/browser/cdp.giz`](https://github.com/gizai/gizlang/blob/main/tools/browser/cdp.giz)) that directly communicates with headless Chrome over WebSocket.

A journey opens a page with `browser.goto(url)` and waits with `browser.until(expression, ms)` until a JavaScript
condition holds on it, such as `document.querySelectorAll('li[data-k]').length === 2` after another client added a
row: the page updated live, without a reload. The live-sync journeys of
[`tests/web/live/run.giz`](https://github.com/gizai/gizlang/blob/main/tests/web/live/run.giz) drive several clients
this way.

This ensures that UI tests run directly against real Chromium rendering engines without Playwright or Puppeteer dependencies.
