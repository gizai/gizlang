# Tests

The tests are the specification. Their layout follows the layout of what they test. The
runner (`bin/gizlang test`, `survey` in `tools/cli/test.giz`) finds each kind of test by its
shape. Thus you do not need to add a new test to a list.

## Kinds of tests

| Kind | Shape | What it checks |
|---|---|---|
| Golden case | `X.giz`, a package folder `X/` or `X.gizgraph`, beside `X.expected`; or `X.giz` alone with `// expect: TEXT` lines in its leading comment (after its SPDX header, if any), one line of the output each | What the language accepts, rejects and prints. The golden contains `ok`, `error CODE`, the output, or `runtime RNNN`. A case runs as a live generation in the live host, as a test file's tests do, on the engine of `giz test --engine` (`jit` by default on a Linux checkout: nothing is linked; `native`: a shared object in the static host). A case that observes Gizlang's own C library, which the JIT host does not run on (its allocator's census), has a line `// engine: native`. A case runs as its program would: started again as `sys.executable()`, it runs the same program. Its pass is reused while its sources and the inputs its run observed are unchanged. The canonical projection of a `.giz` case must also be a fixed point that prints the same output. |
| Test file | `NAME.test.giz` | vitest tests, `test("name", () => { ... })`, that check values with `expect`. A failed expectation shows why, with a diff. A test's pass is reused while its meaning and every input its run observed are unchanged, as a suite's. |
| Scenario suite | A folder with `run.giz` | A tool or system from end to end. A failure ends it with `sys.exit(1)`, `Suite.fail` or a non-zero result of `main` (its exit status). It passes when it exits with 0. A pass is reused while every input it observed is unchanged: the runner as built, each library unit it loads, each file it read, listed or inspected and each variable it read (the runtime notes them, `GIZLANG_INPUTS`). A Gizlang program a suite starts notes its inputs too, and clang and lld count by their files; a run that started any other program (sh, git, node), connected past its own listeners, resolved a name, or wrote a file it had read, always runs again, and every suite runs at least once a UTC day. Suites share `tools/harness.giz`. The other files of a suite are its fixtures. |

## Folders

| Folder | Holds |
|---|---|
| `language/` | The language: `core/` (the numbered cases of the specification), `values/`, `types/`, `functions/`, `control/`, `ownership/`, `syntax/`, `markup/`, `programs/`, `node/` (idiomatic TypeScript programs that print what Node prints), `corpus/` (generated programs), `graphs/` (graph input), `packages/` (manifests and dependencies). |
| `language/typescript/` | TypeScript forms lowered onto the core: templates, conditional and coalescing expressions, arrows, switch, braceless bodies, logical assignment, call spread, const contents, numeric literals and separators, union narrowing, `for (;;)` loops and `++`, destructuring, optional values (`x?: T`, `T \| undefined`, `?.`, `!`) and parameter defaults. |
| `sdk/MODULE/` | Each `gizlang:MODULE`. |
| `compiler/MODULE/` | Compiler module tests, including npm resolution and lockfile readers. |
| `runtime/` | `system/` (files, network, processes, TLS), `tasks/` (tasks, channels, cells, threads, parallel), `ffi/` (C calls). |
| `tools/NAME/` | Each command: `codec`, `edit`, `faults`, `levels` (portable CPU levels), `live`, `lsp`, `repl`, `scripts`, `stable`, `units`, `wasm32`. |
| `db/` | GizDB and the PostgreSQL protocol (`sdk/postgres/cluster/` runs the client against a real server). `db/execution/`, `db/kafka/` and `db/replication/` are nested scenario suites that the runner finds independently. |
| `app/` | The web platform. `browser/app/` runs the browser app's journeys in a real browser, on desktop and phone, through the DevTools protocol (`cdp.giz`). |
| `examples/` | That each official program in `examples/` builds with no warning and the apps pass their tests. `giz test` also runs each recipe of `examples/` as a golden case: its `// expect:` lines. |
| `docs/` | That each runnable example of the docs prints what its page says. |
| `bench/` | That the benchmarks still build and agree. |

## How to run tests

| Command | Runs |
|---|---|
| `bin/gizlang test` | Everything, when run inside this checkout (outside one, the `*.test.giz` files of the current folder). |
| `bin/gizlang test FOLDER` | The cases and suites under `tests/FOLDER`, for example `sdk/json` or `tools`. |
| `bin/gizlang test FILE` | The tests of one file. |
| `bin/gizlang test WORD` | The cases whose path contains `WORD`. |
| `bin/gizlang test --cases AREA` | The cases and test files under `tests/AREA`, without its suites. The health run lists each affected area as `cases/AREA`. |

## Capabilities

A case folder, a suite folder or a folder of test files that needs something that not every host has contains a `needs` file: one capability
a line, for example `node` (it starts Node: a foreign module, `giz wasm`, the edge host),
`gdb` (the debugger on the PATH), `jit` (the LLVM shared library the live JIT loads),
`fuse` (the mount helper `fusermount3` mounts for the slot user and sends the device back; a container whose host confines the helper lacks it),
`xtensa` (Espressif's clang at `~/opt/gizos-emulators/xtensa/esp-clang`, or `GIZLANG_XTENSA_CLANG`),
`cuda` (an NVIDIA GPU; a host runs one cuda job at a time) or a system: `linux`, `macos` or `windows`. A system is
needed when the subject is that system's (/proc, FUSE, glibc, ELF tools, the fleet launcher) or its test uses that
system's toolchain (ld.lld, zstd, readelf); a test of a portable subject uses the SDK, never a system path, and has
none. A host's system is a capability no file declares: `bin/gizlang` reads it (`host_caps`; a build host runs Linux). A test in a `cuda` folder
checks that it found the GPU: a host without one fails it, never passes it. The files of a `cuda` folder run one
at a time, each one test at a time: tests that share one GPU's memory take different paths. The slots file gives each host its capabilities (`caps=`).
`bin/gizlang test` and `bin/gizlang build -o DIR` wait for a free fleet build host, fail when none answers, and never fall back to this machine; `GIZLANG_LOCAL=1` runs them here, at most two at once. A plain `bin/gizlang build` has no fleet form, so it also needs `GIZLANG_LOCAL=1`.
`bin/gizlang test` collects the `needs` of the cases and suites that it selects and runs them only on a host that has
all of them. When no one build host serves every set of needs well, the run is one part per host: each set goes to the
first host in the slots file that has it, one where no person works when one has it, and the parts run at once
(`test_split`). A run already placed on a host (a CI execution) sends each set that its host lacks to a host that
has it the same way. A set that no build host has but the `local` line has (a device of this machine, such as `npu`) runs here; the
health run gives this machine one slot for those capabilities only. When no host has them, it fails at once and names them. On a host that
`bin/gizlang` placed for a test's needs and that lacks one, the runner fails it with `needs CAP: not on this host`. A run
kept on this machine (`GIZLANG_LOCAL=1`, or a machine with no fleet) does not run the tests whose needs it lacks: the
run names each (`not run: tests/fs/mounted: needs linux`), counts it as not run, and exits 75 (not run) unless a test
failed: they neither pass nor fail.
A test never passes without a run, and never decides by itself that it cannot run: no skip line in a test.

## Run time

A suite runs at most 3600 s (`SUITE_MOST_SECONDS` in `tools/cli/test.giz`); past that the runner stops it and it fails with its name.
A suite folder whose `budget` file holds a positive number of seconds gets that cap instead. `ci-execution` sets it to the timeout of its whole run.

## Rules

- A change of behavior comes with its test in this folder.
- Never relax a check, a limit or a golden to make a failure pass.
- A test reads the code's settings, never the shell's: the runner starts each test without the settings that the table
  keeps from tests (accounts, keys, models, stores and releases: `withheld` in `tools/cli/settings.giz`, applied by
  `shellWords` in `tools/cli/test.giz`). A value the runner gives a test is kept. `tests/tools/test-environment` checks both.
- A test takes at most 10 s (`TEST_MOST_SECONDS` in `runtime/process.c`) of both time and its own CPU time, so the
  tests beside it do not make it fail; one that waits (a hang) has six times that. A slower one fails as `over` and
  stops its worker, on every host and in a live run. Split a slow test; a scenario suite (`run.giz`) is for
  a tool or system end to end, not for many checks in one program.
- The limit leaves out the time a test waits on a kernel compile (`gizlang/functions`, `runtime/functions.c`). A new
  kernel source compiles once per host, which is the compiler's time and not the test's. In a test runner these compiles
  run at normal priority. `giz test` prints the time it left out for each test (`kernel compiles, outside the limit`).
