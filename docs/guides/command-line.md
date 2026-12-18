---
description: "The daily work with the giz command: make a project, run it, check it, test it and build it."
---
# Use the Gizlang command line

This guide shows the daily work with the `giz` command: make a project, run it, check it,
test it, format it, build an executable, update it live, and use packages. It also shows the
machine-readable output for AI agents. Editors and debuggers have their own guide:
[Editors](editors.md) and [Debugging](debugging.md).

- This guide is task-oriented. The command reference gives each option.
- Each example shows real output from the current toolchain. Long output is trimmed (`…`).
- To install the toolchain, refer to the [installation guide](../quickstart.md).

## Before you start

Run `giz help`. It prints what Gizlang is, every command by group, examples and the docs address, and exits with
status 0. `giz` with no arguments does the same. The repository's own commands are listed only in a source checkout.

```sh
giz help
giz help check
```

```text
Gizlang 0.1.0: natively compiled TypeScript, with the whole stack built in.

Usage: giz COMMAND [ARGUMENT...]

Commands:
  init [DIR]       Create a project (--template todo or visits for an app)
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

`giz init NAME` copies [examples/start](https://github.com/gizai/gizlang/tree/main/examples/start) (`main.giz` and
`main.test.giz`) and writes a `giz.json` manifest naming the package, entry file, and toolchain version.
`--template todo` copies the Native Gizlang live todo app (`examples/apps/todo-giz`, with `main.giz`, `model.giz`, `seed.giz`, and `giz.json`). `--template todo-ts` copies the TypeScript todo app (`examples/apps/todo`), and `--template visits` copies an API over SQL (`examples/app/service`). TypeScript (`app.ts`) templates keep `package.json`
for Node/npm interoperability. You can also make the files yourself, as this section shows.

```sh
giz init hello
```

### A program of one or more files

A program is a `.giz` file with a `main` function. Relative imports bring in more files. No
manifest is necessary.

Make a folder `hello` with these three files.

`main.giz`:

```typescript gizlang title="main.giz"
import {greeting} from "./greet.giz";

function main(): void {
    const args = sys.arguments();
    let name = "world";
    if (args.length > 0) { name = args[0]; }
    console.log(greeting(name));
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
import {expect, test} from "gizlang/test";
import {greeting} from "./greet.giz";

test("greeting", () => {
    expect(greeting("Ada")).toBe("Hello, Ada.");
});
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

Use `giz.json` for scoped dependencies, lockfiles (`giz.lock`), modular components (`giz component`),
and registry publication. The [Packages and components guide](packages.md) owns the manifest, components,
registries, supply-chain security, and npm packages.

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

Use `giz run FILE` for Gizlang, JavaScript, TypeScript and Python. Use `giz run --node server.ts` for Node.js globals
and built-in modules. For scripts, `--no-jit` selects the interpreter and `--dump` prints bytecode. Use `giz run --python -c CODE`
for inline Python.

A `.giz` file can start with `#!/usr/bin/env giz`. Make it executable, and run it directly.
`giz` must be on `PATH`.

```sh
printf '#!/usr/bin/env giz\nfunction main(): void {\n    console.log("Hello from a script.");\n}\n' > script.giz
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
`.gizgraph` file or a `package.json`. With no FILE it checks each `.giz` file that git shows changed or new in the
working tree: an edit of a module that the checked program does not import is checked too. `--json` takes one FILE. Then the command runs the tests of FILE and of each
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
([agents](#source-diagnostics-as-json)). To check many files and run no tests, use
`giz check --types FILE...`. To fail CI on any compiler warning in your project (including unhandled
`throws` calls reported as `W_UNHANDLED_THROW`), pass `--deny-warnings` (combinable with `--types` or `--json`):

```sh
giz check --deny-warnings main.giz
```

`giz check --costs FILE` lists the lines of FILE's program with the most calls that its text does not show: copies of
a value that is shared (`copy`), drops (`drop`), reads and writes of module state such as a module `let` (`state`), and
allocations (`alloc`). The counts are call sites in the unoptimized program, so a line in a loop costs that much each
turn. Use it before a profile to see where a value is copied or a module name is looked up:

```sh
giz check --costs main.giz
main.giz:12  copy 2 drop 3 state 1 alloc 0  const t = find(name);
```

`giz check --faults FILE...` lists each call of FILE that throws where neither its function nor a `try` block takes
the failure, and each `f()!`: a failure there is a fault (R004). Compare the list before and after an edit of error
handling: a call that the edit moved out of a `try` block is a new line.

```sh
giz check --faults main.giz
main.giz:9: step(n)
```

## Test a program

A test is `test("name", () => { ... })` of `gizlang/test`. It passes when it returns without a fault. A vitest or Bun
test file runs as it is: its imports of `vitest` and `bun:test` are `gizlang/test`, which has `expect` and its matchers:

```typescript gizlang title="math.test.giz"
import {describe, expect, it, test} from "vitest";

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

- `test("name", () => { ... })` and `it` declare a test at the top of a file or in a `describe` (or `suite`) group.
  The name `giz test` shows is the groups' names and the test's, joined by ` > `, as vitest shows it.
- A test that reads files, opens sockets or reads the clock takes the System of its World, as `main` does:
  `test("saves", () => { ... })`. A test with no parameter gets no authority but the console.
- A group holds tests, groups, hooks and statements its tests share (`let db = open();`). The hooks `beforeAll`,
  `beforeEach`, `afterEach` and `afterAll` run at the top of a file or in a group. The before hooks run from the
  outermost group; the after hooks run from the innermost, also after a `return`.
- Each test runs in its own World, in parallel with the others. So a test never sees what another test changed, and
  `beforeAll` and the shared statements run again for each test, as `beforeEach` does. A failed expectation ends the
  World at once: the after hooks of that test do not run.
- `.each(rows)` declares one test (or group) for each row. A row that is an array gives the arguments; other rows
  give the first argument. `.for(rows)` gives each row as the first argument. A name formats its row as vitest does:
  `%s`, `%d`, `%i`, `%f`, `%j`, `%o` take the next argument, `%#` is the row's index, `%%` a `%`, and `$name` a
  field of an object row. The rows are written in place.
- `.skip`, `.todo` (with no function too), `.only`, `.fails` (passes when it fails), `.skipIf(condition)`,
  `.runIf(condition)`, a time limit (`test(name, fn, ms)`, or `{ timeout: ms }` before the function), and options
  `{ skip: true }`, `{ todo: true }`, `{ fails: true }`, `{ only: true }`. `.concurrent`, `.sequential` and `.shuffle`
  change nothing: the tests always run at once. A test takes at most 10 s unless it sets its own limit. It is over
  the limit when both its time and its own CPU time pass it, so the tests that run beside it do not make it fail. A
  test that waits is over at six times the limit.
- `expect(actual)` takes `toBe`, `toEqual`, `toStrictEqual`, `toHaveLength`, `toContain`, `toContainEqual`,
  `toMatch`, `toBeTruthy`, `toBeFalsy`, `toBeGreaterThan`, `toBeGreaterThanOrEqual`, `toBeLessThan`,
  `toBeLessThanOrEqual`, `toBeCloseTo`, `toBeNaN`, `toBeUndefined`, `toBeNull`, `toBeDefined`, `toBeOneOf`,
  `toSatisfy`, `toThrow` and `toThrowError`, each also after `.not`. `fail(message)` fails the test. A failure says
  why, as vitest does (`expected 3 to be 4`), with a diff of the two values (`gizlang/inspect` writes them).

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

A failed expectation shows why, a diff of the two values, and the line of the test. With `toBe(4)` in the first
test:

```text
✗ math.test.giz  1 failed, 1 passed
  ✗ adds two numbers  R004
    gizlang: R004 thrown expected 3 to be 4 // Object.is equality

    - Expected
    + Received

    - 4
    + 3
        at adds two numbers (math.test.giz:6)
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

- `giz test --json [FILE...]` writes one JSON line for each file, for an editor or an agent: its counts, an `error`
  that kept its tests from running (`""` when none) and each test with its `status` (`passed`, `failed`, `cached`,
  `skipped` or `todo`), its time in `ms`, and for a failure its `message` and its `line` in the test file:

  ```json
  {"file":"m.test.giz","passed":1,"failed":1,"cached":0,"skipped":0,"todo":0,"error":"","tests":[{"name":"adds","status":"passed","ms":0,"message":"","line":0},{"name":"breaks","status":"failed","ms":0,"message":"…expected 4 to be 5…","line":5}]}
  ```

- `giz test --watch [FILE...]` runs the tests again after each change of a file in the folders of their sources. A
  test whose meaning did not change stays cached, so a run after an edit runs only the tests that the edit reaches.
- A test that passed is not run again (`cached`) while its meaning and each input its run observed are unchanged:
  the files it read, listed or inspected, the variables it read and the Gizlang programs it started. A test that
  started another program, reached past its own process on the network, read a clock or a random number, or
  loaded a foreign library always runs. A cached test that is not
  pure runs again once a day.
- `giz test -t PATTERN [FILE...]` (`--testNamePattern`) runs only the tests whose name the regular expression
  matches, as vitest does: a name is its `describe` labels and its own label, joined by spaces. The others count as
  skipped.
- `expect(value).toMatchSnapshot(hint?)` keeps the value in `__snapshots__/FILE.snap` beside the test file, in
  vitest's format. A run compares the value with the kept one and fails on a difference. A new snapshot is written,
  except in CI (when `CI` is set). `giz test -u` (`--update`) replaces the snapshots that differ and drops the ones that no
  test takes. A file whose tests take snapshots always runs them: none of its tests is cached.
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

## Build an executable

`giz build FILE -o OUT` writes `OUT.licenses` beside the executable. Keep
this file when you distribute the program. Each notice gives the component,
its source or system package version, its SPDX identifier and its full license
text. The link inputs select the components. A library outside those inputs is
not listed.
The runtime includes libuv. A built program links the runtime, so it runs on a machine without the toolchain. A Linux
program is static, so its driver adds no system input; on macOS the native driver adds system inputs.
The Wasm runtime has no third-party link inputs, so its notice file is empty.

To print the native notices without building an executable, run:

```sh
giz licenses main.giz
```

The text matches the native build's notice file on the same toolchain and
system. The command emits link declarations and asks the driver for its link
command. It does not run the linker. A missing component mapping, version or
license text is an error. The toolchain holds the component mappings and their license texts.

`giz build [FILE]` compiles FILE (a `.giz` file or a `package.json`; by default the entry of `giz.json`) to a native executable
for this CPU, in the current folder. It prints the path of the executable.

```sh
giz build main.giz -o hello
./hello Eve
```

```text
hello
Hello, Eve.
```

On an installed toolchain, a program that imports a library (`@giz/model`, `@giz/app`, …) links the domain libraries
of its components. On Linux and macOS these are shared libraries, so the output is a folder of files that stay
together: the executable (`hello`), its code (`hello.so`), the file that names that code (`hello.program`) and the
`libgiz_*` libraries it loads. Copy them together; they need no installed toolchain. On Windows the program links
the archives of those libraries into one executable.

| Option | Result |
| --- | --- |
| (none) | An executable for any x86-64 or ARM64 CPU, in the build directory (`…/build/main`). A Linux program is static: it needs no system C library. |
| `-o PATH` | The executable at PATH. It may come before or after FILE. |
| `--fast` | Link fast: -O0. The test runner builds its suites so, and every build inside a suite is linked so too. Do not use it for a program that you ship. |
| `--release` | Build optimized (-O2) inside a test run as well, for a suite that measures speed. |
| `--debug` | Unoptimized, with DWARF for a debugger; with `--release`, optimized with the same DWARF ([Debugging](debugging.md)). |
| `--store` | Build into the machine store only, with no output file. |
| `--wasm` | A wasm64 module. |
| `--wasm --needs` | Nothing is built. Each runtime function that the program calls and a Wasm module does not have is printed, with the function that calls it. The exit status is 1 when there is one. |

`giz run FILE` (and running a `.giz` file directly) reuses one fast (-O0) program. It prepares only the SDK modules and library objects its dependency closure needs. `run --release` builds and runs the optimized program explicitly; `run --fast` also selects -O0.

- The build directory is `$GIZLANG_CACHE/build` for an installed toolchain
  ([environment variables](#environment-variables)).
- No build is for the CPU of the machine that builds it, so you can copy an executable to
  another machine of the same architecture. On x86-64, each function that uses SIMD types wider than 64 bits
  also has copies for x86-64-v3 and v4, and runs the copy for the highest level that the CPU has.

### WebAssembly

Use a Linux installation to build WebAssembly modules. The macOS and Windows packages omit the Wasm backend and runtime archives.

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
- `giz build --wasm --needs FILE` answers in seconds whether FILE links as a module: it compiles no unit.

## Live updates

`giz live FILE` runs `main`. When a `.giz` file or `package.json` in the folder of FILE
changes, the command builds a new generation. It publishes that code when the code checks. With
`--tests`, it also runs the tests first, also the `X.test.giz` files, and publishes the code only
when they pass. The generation itself holds those tests: the command links no separate test
program, and it runs them in a new process that loads the generation
(`gizlang-live --run-tests`). A deployed host (`live --accept`, `deploy --live`)
always tests a change.

The live host keeps one builder worker resident. A warm edit reuses its package closure and resident compiler; a worker failure retries the generation with a fresh CLI and keeps the previous generation serving. Publication is atomic at the complete-generation boundary, so a signature, type, global, initialization or route change cannot mix layouts from different generations.

`giz live` (Linux: `--engine jit` by default) loads each generation's checked IR in memory with LLVM instead of linking a
shared object, and optimizes it in the background as the native engine does. It uses the LLVM shared library of the
toolchain's clang, or `GIZLANG_JIT_LIBRARY`. Types, values and generations are the same on both engines; `--engine native`
selects the linked shared object engine, which a deployed host (`--accept`) uses.

`tick.giz`:

```typescript gizlang
import * as Task from "gizlang/task";

function message(): string {
    return "version 1";
}
function main(): void {
    let i = 0;
    while (i < 40) {
        console.log(message());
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

## Environment variables

A setting has one name, its environment variable. A flag is for what one command line does; a setting is for what a
machine or a shell session is. `giz env` prints every setting with its value, `giz env NAME` one in full, and
`giz help COMMAND` those that change COMMAND. [Settings](../reference/settings.md) is the same table.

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
the output.

| Task | Command | Output |
| --- | --- | --- |
| Identify the toolchain and its operations | `giz capabilities` | JSON (`gizlang.capabilities.v1`) |
| Get source diagnostics, without tests or execution | `giz check --json FILE` | JSON, or nothing |
| Run tests and read each result | `giz test --json FILE...` ([Test a program](#test-a-program)) | One JSON line for each file |
| Stop at lines and faults and read the frames and variables | `giz debug --json FILE` with DAP requests on standard input, or `--break FILE:LINE`; `giz debug --attach PID` for a running program ([Debugging](debugging.md#for-an-agent-or-a-script)) | DAP messages as JSON lines |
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
import {JsonReader, JsonError, reader, writeString, writeInteger, writeNumber} from "gizlang/json";
…
export function encodeItem(value: Item): string { let out = b""; writeItem(out, value); return string(out); }
export function decodeItem(text: string): Item throws JsonError {
…
```
