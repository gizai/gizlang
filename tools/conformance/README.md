# Conformance runners

These runners measure how much TypeScript and JavaScript the Gizlang compiler can compile and run. Each
compiler milestone runs them again. The numbers are in
[JavaScript and Python](../../docs/guides/javascript-python.md#conformance).

## Files

| File | Job |
| --- | --- |
| `conformance.giz` | The command line. It picks the suite and the engine. |
| `harness.giz` | The core, with no language in it: options, a process with a timeout, the pinned checkout, the parallel pool, the result files, the section tables. |
| `typescript.giz`, `test262.giz`, `node.giz`, `npm.giz`, `sql.giz`, `cpython.giz`, `wasm.giz` | One adapter for each suite: case discovery, prelude, expected outcome. |
| `wast.giz` | The WebAssembly spec's script format: the text format encoded to binary, and its commands run on gizvm/wasm. |
| `check.giz` | The compiler as a checker (`--engine check`), with its diagnostics. |
| `host262.cjs` | `print` and `$262` for test262 under the `node` engine. |

A new suite (for example the CPython tests) is a new adapter. It calls the pool and `save`. The core does not change.

## Commands

Run from the repository root. Run heavy suites on a build host, inside a build slot, never on a shared dev host.

```sh
bin/gizlang tools/conformance/conformance.giz test262 fetch
bin/gizlang tools/conformance/conformance.giz test262 run --engine node --jobs 16
bin/gizlang tools/conformance/conformance.giz test262 run --engine gizlang --filter built-ins/Array/
bin/gizlang tools/conformance/conformance.giz node run --engine node
bin/gizlang tools/conformance/conformance.giz typescript run --compiler $PWD/build/gizlang
bin/gizlang tools/conformance/conformance.giz npm run --engine node --limit 10   # package code in a bwrap sandbox
bin/gizlang tools/conformance/conformance.giz npm run --engine gizlang                # then the same packages on Gizlang, against Node
bin/gizlang tools/conformance/conformance.giz sql fetch
bin/gizlang tools/conformance/conformance.giz sql logic --engine gizdb:GIZDB --jobs 6            # sqllogictest
bin/gizlang tools/conformance/conformance.giz sql regress --engine "gizdb:GIZDB pg:127.0.0.1:5432:postgres"   # PostgreSQL 16 regression
bin/gizlang tools/conformance/conformance.giz wasm fetch
bin/gizlang tools/conformance/conformance.giz wasm run --jobs 8                       # the WebAssembly spec on gizvm/wasm, in process
```

| Option | Meaning |
| --- | --- |
| `--engine` | What runs a case. `gizlang` is `bin/gizlang run --fast FILE`: the case compiles alone against the prebuilt SDK, which the first run builds before any case is timed. `node` is the reference. `check` is the compiler that only compiles. Any other value is a command, and the file is added at its end. TypeScript always uses `check`. | SQL: `gizdb:BINARY` (a new server and data folder for each database) or `pg:HOST:PORT:USER` (a new database on that server); `regress` names the reference PostgreSQL 16 after a space. |
| `--filter TEXT` | Run the cases whose path contains TEXT (npm: package names; sql regress: any of comma-separated TEXTs, and a TEXT that names a file of `sql/` outside the schedule, such as `numeric_big`, runs that file too). `--limit N` runs the first N. |
| `--shard I/N` | Run only the cases at positions I, I+N, … of the sorted list (test262; `giz farm` sets GIZLANG_SHARD). `test262 merge --from DIR` merges the result files of shards that farm fetched with `--collect DIR --fetch cache/results`. |
| `--jobs N`, `--timeout S` | Cases at once (4), and the time for each case (30 s; Node suite 120 s; npm 1,500 s). |
| `--cache DIR` | The data folder. Default `~/.cache/conformance`, on a local disk: an install writes thousands of small files, and on NFS (`~/data`) one package took minutes. |
| `--compiler`, `--cli`, `--node`, `--host`, `--packages`, `--candidates`, `--report` | Paths. See the header of `conformance.giz`. |
| `--unsafe` | npm only. Run the package code as the current user, without the sandbox. |

## Data

Everything is below `~/.cache/conformance`. Git never sees it.

| Path | Content |
| --- | --- |
| `test262/`, `typescript-vX/`, `node-vX/` | The pinned suites. Pins are in the adapters: test262 commit 2e0a567, TypeScript tag v6.0.3, the Node tag of the local `node`, WebAssembly/spec tag wg-2.0 (`wasm-spec-wg-2.0/`). |
| `npm/`, `npm-store/` | The package clones at their release commit, and the tarball store of `tools/npm`. |
| `results/SUITE-ENGINE.json` | Sections (cases, pass, fail, skip) and every case. `.tsv` has the same cases, one a line, for `diff`. |

## What the numbers mean

- **Pass.** The engine did what the suite expects. A positive test passes with exit 0. A test that expects an
  error passes only with that error type, and for parse, early and resolution errors only when nothing of the
  test ran. A refused negative test is not a measure of the language: test262 is always shown for all tests and for
  positive tests only.
- **Skipped.** The runner cannot judge the case: a multi-file TypeScript case, a test that needs `$262.agent`, a test of
  a feature that Node 24 lacks (`node` engine only). A skipped case is not in "pass rate, cases that ran".
- **Pass rate** is pass over all cases. The second rate is pass over pass and fail.
- **test262** runs a test in sloppy and strict mode when its flags allow both. It passes when both runs pass.
- **TypeScript.** A case passes when the compiler gives no error where the baseline has none, or errors on exactly
  the lines of the baseline.
- **Node.** A test of `test/parallel` passes with exit 0.
- **CPython.** Each test module runs in its own temporary working directory. Parallel modules cannot overwrite each other's relative files. The engine's standard-library payload includes its generated platform files as well as `Lib/`.
- **npm.** A package passes when its own test command exits 0 with the engine as `node` (a shim for other engines). "Tests
  passed" comes from the summary of its test runner.

## Rules of the TypeScript runner
- A case is a file of `tests/cases/conformance`. The runner removes its `// @name: value` directive lines,
  as the TypeScript harness does, so line numbers agree with the baselines.
- **Skipped cases** are counted apart, not as fails: files other than `.ts` (`.tsx`, `.js`, `.d.ts`,
  `.mts`, `.cts`), cases with several files (`@filename`), and cases whose baselines differ between
  option variants (`name(target=es5).errors.txt` against `name(target=es2015).errors.txt`).
- Only the baseline errors with a place in the case file count. Option errors without a place (TS5107,
  "target=ES5 is deprecated") do not.
- The **first diagnostic** of a fail is the first compiler error on a line where the baseline has no
  error. `missing error` means that the compiler accepted lines where TypeScript reports errors. The
  ranking counts the cases that each first diagnostic blocks: fix the top rows first.
- Until the compiler takes `.ts` (and `.js`) sources, each case is checked as the same text in a `.giz`
  file. The report states which extension was used.

Pass rate by date (TypeScript v6.0.3, `tests/cases/conformance`; run cases leave out the cases whose baseline has a
type error):

| Date | Run cases | Raw, all cases that ran | First classes |
| --- | ---: | ---: | --- |
| 2026-10-14 | 1923/2388 (80.5%) | 1923/4376 (43.9%) | decorators 29 fail (experimentalDecorators, parameter decorators), es6 74, async 29, classes 26 |

## npm

- `npm run` runs the code of the packages. As the unprivileged user `jsbench` (see [bench/compiler/js](../../bench/compiler/js/README.md)) it runs
  them directly. As any other user it runs the prep and test commands in a bwrap sandbox: the system read-only, an
  empty `/home` and `/tmp`, no network, and the package folder writable. The Gizlang build folder and the shared
  build cache stay writable, because the `gizlang` engine builds each case there. Without bwrap the runner refuses;
  `--unsafe` runs without the sandbox.
- Each finished package is appended at once to `results/npm-ENGINE.journal.tsv`, under the Gizlang commit and engine. A
  rerun on the same commit and engine takes the packages of the journal and runs only the others, so a killed sweep
  loses only the packages that were running. Each command runs in one memory scope (`GIZLANG_MEMORY_MAX`, default 8G):
  a cold build of a test runner takes up to 2 GB, so give 3 jobs 16G.
- An engine other than `node` is compared with the saved `node` run (`results/npm-node.json`): the table has a
  "Node tests" column, the report has one pass-rate line (packages that build, that run their tests, whose suite
  passes, and the tests that pass of those that pass on Node), and the failures ranked by class. A class is
  `build: ` and the first compiler error, `run: ` and the first uncaught error, `fault: ` and a runtime fault, else the exit code.
- npm only resolves: `npm install --package-lock-only --ignore-scripts` writes the lockfile and runs no package code. The files come
  from the resolver and store of `tools/npm`, and the runner makes the `node_modules/.bin` links. Only package code
  (prep and test commands) finds the engine as `node`; `npm` and `npx` there, and the runner's own npm and git, run
  on Node, because npm is the harness and not code under test.
- The set is the packages of `bench/compiler/js/candidates.txt` that have a test command in `bench/compiler/js/packages.json`. A longer
  list gives top-N. Add a package with its test command to `packages.json`.

Pass rate by date (packages whose own test suite passes, engine `gizlang`, against `node` on the same packages):

| Date | Packages | Node | Gizlang | First classes |
| --- | ---: | ---: | ---: | --- |
| 2026-10-14 | first 12 (11 with tests) | 10/11 | 0/11 | extensionless bin 8, prep exit 2, sha1-only lock 1; then Node builtins |
| 2026-10-15 | first 200 (70 with tests), 7f689aa9 | 59/70 | 0/70 (41 build) | buffer bindings not on main 20, timeout at 300 s with 3 jobs sharing build slots 9 (braces and is-fullwidth-code-point alone: buffer bindings), direct eval 11, E_LIMIT 9, E_LEX 9, install 7 (sha1-only lock, 5; a tarball path with `//` and zero padding after the gzip member, fixed), exit 1 5 |
| 2026-10-17 | first 200 (70 with tests), 1e390b77, bench host | 59/70 (10/15) | 30/70 | test exit 1 21 (most `xo && ava`), timeout at 1,200 s 3 (debug, semver, jsesc), `getCallerLocation` 3 (fixed in a118f969), find-up and locate-path `length` 2, missing module 4 (iconv-lite, estraverse, object-assign, resolve), express R014 in resumeCoro 1, acorn E_LEX 1, lodash http tarball 1 |
| 2026-10-17 | rerun of the 40 failures above, de7eae11, bench host | 59/70 (10/15) | 33/70 | new passes: debug (DEP0169 noise), escape-string-regexp and wrap-ansi (runtime ESM); still failing: ava "Failed to exit" 6 (ava 10 s timeout during cold unit compiles and per-unit folder scans: fixed in 3a99d30b, fork IPC to a real Node child in 6b0598dd), `#imports` (chalk), others as above |

Targeted checks on 2026-10-26 at d7997a46, Node v24.14.0 and the Gizlang VM, on the development host:

| Package | Node reference tests | Gizlang tests | Result |
| --- | ---: | ---: | --- |
| micromatch 4.0.8 | 1954/1954 | 1954/1954 | Pass |
| picomatch 4.0.7 | 1983/1983 | 1982/1983 | One Mocha 2000 ms timeout in `should support character classes` |

These are selected compatibility checks, not a new 70-package pass rate or a performance comparison. The micromatch
run exposed three VM defects: CommonJS export getters were not invoked, dynamic import refused URL objects, and
the Node scandir binding returned OS order rather than sorted names. Their owners now use JavaScript property access,
specifier string conversion with Promise rejection, and sorted directory entries. The package tests stay unchanged.

## Sweeps on the run hosts

test262 is fetched into the data store as `tools/conformance/data/test262-2e0a567.tar.xz` (pinned commit, `test/` and `harness/`; `tests/data.lock`). A sweep ships that archive and a prebuilt engine to the run hosts and merges the shards:

```sh
bin/gizlang farm --shards 12 --unpack tools/conformance/data/test262-2e0a567.tar.xz --collect OUT --fetch cache/results \
    tools/conformance/conformance.giz test262 run --engine ENGINE --cache cache
bin/gizlang tools/conformance/conformance.giz test262 merge --from OUT --engine ENGINE --report REPORT.md
```

A sharded run and the same run unsharded give the same result files (checked with `--engine node --limit 300`, two shards).

## SQL

`sql.giz` measures GizDB as a SQL database over the PostgreSQL wire protocol (`gizlang/sql/postgres`).

| Part | Case | Pass |
| --- | --- | --- |
| `logic` | One file of sqllogictest (gregrahn/sqllogictest c93ac41, the SQLite corpus), on a new empty database. Records with `skipif postgresql` or `onlyif` another system are skipped. | A record (statement or query) gives the expected result: values printed by their column type, sorted as the record says, or the same MD5 of them. |
| `regress` | The files of `parallel_schedule` of PostgreSQL REL_16_4, in order, after `test_setup`, in one database on the engine and one on the reference. psql commands are dropped except `\set`; variables are replaced; `COPY ... FROM 'FILE'` sends FILE as COPY FROM STDIN. | A statement gives the same command tag, column type OIDs and rows as PostgreSQL (in order under a top-level ORDER BY, else as a multiset), or fails with the same SQLSTATE. |

- The rates count records and statements, not files. A file is a case only for the pool and the result files.
- A statement has 30 s. A timeout restarts the engine (a new empty database), so the statements after it in that
  file or run usually fail too.
- The report ranks the failures by kind: the SQLSTATE and the message with names and numbers removed. One kind
  is one engine gap.
- Run it on a quiet host with PostgreSQL 16 there as the reference.

## WebAssembly

`wasm.giz` runs the core tests of the WebAssembly 2.0 spec (`test/core/*.wast` and `test/core/simd/*.wast` of WebAssembly/spec at tag wg-2.0) in
this process on gizvm/wasm, so `--engine` does not apply. A script is a section, and each of its commands is a case:
a module, an action, or an assertion. Results of 2026-11-08: 52,893 of 53,984 commands pass and none fails. The 58 SIMD scripts hold 25,987 of the commands, and 25,477 of them pass.

- The 1,091 skipped cases are `assert_malformed` of a quoted module: they test a parser of the text format, and gizvm
  reads only the binary format.
- `assert_invalid`, `assert_malformed` and `assert_unlinkable` pass when the module is refused, whatever the message.
  `assert_trap` compares the message.
- `tests/vm/wasm.test.giz` keeps each engine fault that the suite found as a small script.
