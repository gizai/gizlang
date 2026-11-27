# Gizlang contributor guide

Rules of this repository for people and coding agents alike. `CLAUDE.md` links to this file. Read only the documents
your change needs.

## Judgment

- **Know why.** Understand why a change is needed, and let that reason decide what to change and how much to spend.
- **Subtract first.** Remove or reuse before you add. The same value with less code and fewer features is better. No
  speculative features, defensive layers, fallbacks or compatibility paths until 1.0, on-disk and wire formats of our
  own included: a format change replaces the old version, and deletes its reader, its migration and its samples. Data
  that an older build wrote is not read. Compatibility with other systems' formats and protocols stays.
- **First principles.** Design from what developers need and from the physical limits, not from what other tools do.
  Keep an inherited mechanism only when a measurement shows it is the best.
- **One owner, one copy.** Each decision and fact has one place. Extend the module that owns a subject; never add a
  parallel module, a second way or a local copy of a general helper (search first).
- **One path.** One job has one path: one store, one protocol, one wait, one auth check. A change that adds a path
  removes the old one in the same change. A change that leaves two paths does not land.
- **Fix the owner, once.** A defect is one of a class. Before the fix, find every site of the same shape. More than one
  site means copies: make them one owner, then fix there. A fix at one of several like sites, or a retry, a second
  check or a guard beside the owner, does not land.
- **One design system.** A screen is a `.ghtml` template of GizApp's parts (`app/components/`) and tokens (`app/theme/`).
  A product's stylesheet holds only its own layout: no copy of a part, no raw color or size, no inline style. Add a
  missing part to GizApp.
- **No dead or needless code.** Delete what nothing uses, and code, docs or tests that repeat another place. Never add
  generated or speculative text. Never wait with a sleep loop; wait on the owner's `Task.Cell`.
- **Smallest meaningful check.** Verify with the cheapest check that answers the question: the touched tests, a small
  input, a profile. Never relax a check to make a failure pass.
- **Change the method, not the guess.** When fixes repeat without the root cause, improve visibility or fix the class.
- **Smoke until the end.** While a change still improves, measure with smoke runs only: the rows in question, a few
  seconds each, or a profile of a few seconds. Run the full benchmark once, after the last improvement, and report the
  best of 3 runs. A full run in between is waste: the next change makes it old.
- **Gizlang only.** Tools, tests, benchmarks and scripts are Gizlang, one-off conversion and analysis scripts too. Do not
  run Python, Perl, a shell script or another script language for a task, a check or an edit. One exception: a
  reference model may run in its own Python, outside the repository, only to make the outputs a port is compared
  with; prefer the files it published when they answer the question. `giz structure` refuses a script file (rule `script`)
  that is not a declared source of its package: the Python a Gizlang engine runs, an installer, a file another
  system's format sets. Edit source with the Edit tool. When Gizlang lacks something or is slow, fix the language, SDK
  or compiler with a reproduction rather than working around it.

## Writing

- All code, comments, commit messages, and documentation are strictly English in short, plain sentences. Never write or commit Korean text in documents, code comments, or error messages (except explicit unicode/locale test fixtures).
- Documents under `docs/` state what is true today. A behavior change comes with its test in `tests/`
  ([tests/README](tests/README.md)).
- At easily misread code, one comment line says the intent and what breaks if it changes.
- A function that can fail declares `T throws E`, returns its value and `throw`s; it never returns `Result.ok`/`Result.err`.
  The compiler's workspace is the one exception ([COMPILER](docs/internals/compiler.md#workspace-and-limits)).

## Where to read

| When working on | Read |
| --- | --- |
| Writing Gizlang (differences from TypeScript) | [TYPESCRIPT](docs/reference/typescript.md), then [LANGUAGE](docs/reference/language.md) |
| Compiler, bootstrap, goldens | [COMPILER](docs/internals/compiler.md) |
| Runtime, memory, tasks, system | [RUNTIME](docs/internals/runtime.md), [MEMORY](docs/internals/memory.md), [SYSTEM](docs/internals/system.md) |
| macOS: a port, a fix, tests on a Mac | [MACOS](docs/internals/macos.md) |
| The command line and tools | [TOOLS](docs/internals/tools.md) |
| Debugging a program: stops, values, faults, sessions for agents | [DEBUGGING](docs/guides/debugging.md) |
| Markup files (`.ghtml`, pages) | [GHTML](docs/reference/ghtml.md) |
| GizApp | [APP-ARCHITECTURE](docs/internals/app.md), [app/README](app/README.md) |
| GizDB | [DATABASE](docs/internals/database.md) |
| Measurements, profiles | [PERFORMANCE](docs/guides/performance.md), [BENCHMARKS](docs/operations/benchmarks.md), `bench/*/README.md` |

## Commands

Before browser verification, run `agent-browser --help`.

```sh
bin/gizlang bootstrap              # build the compiler from its seed (after each change of compiler/)
bin/gizlang check FILE.giz         # errors with source lines, then the tests the edit affects
bin/gizlang test FILE.test.giz     # the tests of one file
bin/gizlang test NAME              # the cases and suites under tests/NAME
bin/gizlang FILE.giz ARG...        # run a script
bin/gizlang fmt FILE.giz           # lay out FILE; --check lists and changes nothing
bin/gizlang profile run -- CMD     # record CMD; then explain, phases, critical-path, top, compare (docs/guides/performance.md)
bin/gizlang debug FILE.giz ARG...  # stop at a fault or a breakpoint with the values (docs/guides/debugging.md)
bin/gizlang structure              # package imports, concepts and test data against structure/ (0 violations)
bin/giz auth login                 # giz.ai's commands (tools/cli/npm, Node.js); bin/giz hands the rest to bin/gizlang
bin/gizlang tools/browser/guidebook.giz BASE docs/images/guidebook [NAME...]  # retake the guidebook's GizDesk screenshots from a running Desk
```

- Work in the one main checkout. Make no copy of the tree: no clone, export or temporary folder of it, on this host or
  a build host. Keep no work-in-progress commit and no temporary branch; commit finished work yourself, in fairly large
  batches. Edit, `check` while you edit, then run the tests of the changed paths once. Chain dependent steps with `&&`
  (edit, `check`, build, test): a failed step stops the run, so nothing builds or tests an unchanged file. CI runs the
  rest. Size a command to end within 10 s; run one over 5 s in the background and keep working meanwhile.
- Use the profiler and the debugger first, not timers or prints you add by hand. A slow command is profiled before
  it is tuned: record it with `giz profile run` (on a host without `giz`: `GIZLANG_PROFILE=DIR/profile.%p`, then copy
  DIR), fix the first cause of `explain`, `compare` the two sessions. A wrong value or a fault is read in `giz debug`.
  When a view lacks what you needed, add it to the profiler. Time in clang is measured with `clang -ftime-report` on the unit it builds (`build/module-parts.*`).
- An A/B of one change builds the release program alone, in minutes, not a whole release: `build --release`, with
  `--warmup` for a database's kernels ([PERFORMANCE](docs/guides/performance.md#a-release-build-for-an-ab)).
- After a change of `compiler/`, the first check or test builds the SDK and library units for the new compiler once
  (minutes): start it detached and poll its log; `GIZLANG_LOCAL=1` builds here instead of on a remote slot.
- `compiler/` and `sdk/` carry no sha256 pins: git owns their bytes. A new SDK module is an entry in `sdk/package.json`:
  the compiler reads the names from the bundle the host appends, so no compiler source changes.
  Commit a new seed (`bootstrap/compiler.ll.xz`) only when the committed seed can no longer bootstrap the sources.
- `bin/gizlang fmt` is optional: no push gate checks layout.
- A new source file starts with the SPDX header of its folder: `Apache-2.0`, and `AGPL-3.0-only` under `desk/` and
  `tests/desk/`. Other files take theirs from `REUSE.toml`; `reuse lint` stays compliant.
- GizDesk has one owner per concept: its mailer and office engine in `desk/services.giz` (mail only through
  `gizlang/mail`), the Drive's bytes, shares and S3 in the mount of `desk/drive.giz` (the Desk's adapter of
  `gizdesk/drive`, which never imports the Desk), beside the pages; share-link admission only in `desk/drive/share.giz`
  `admission`; SigV4 only in `gizlang/crypto`. Copy bytes with `Stream.copyTo`, never a read-write loop; an upload's
  body is never read whole on any hop (`desk/drive/home.giz` `inflow` and `relay`); GizStack imports Desk's Drive and
  Computer, never a copy of them. The Drive reaches storage only through its POSIX tree (no object store of its own);
  a tree may be a GizFS mount, so a change to `fs/fuse.giz` or `desk/drive/` passes `tests/desk/drive/*` with
  `TMPDIR` on a mount too.
- A visible change to a GizDesk screen retakes its guidebook screenshot (`tools/browser/guidebook.giz`); images are
  never mocked up.
- `bin/gizlang structure` stays at 0 violations. A module another package uses goes in its package's `public`, a white-box
  test folder in `mirrors`, a data file the repository authors or records in `sources` (`structure/packages`); test
  data goes to the store (`tests/data.lock`). A helper both `tests/` and `bench/` use lives in `tools/`.

## Commits and pull requests

- Commit sources, tests, expected outputs and docs only. Builds, caches and raw measurements stay out of git; a
  suite's published result (`bench/results/AREA/SUITE.json`, written by its `record`) is a source.
- A subject is at most 72 characters; the body says the rest. Sign off every commit (`git commit -s`, the DCO).
- A change that users see carries a `Changelog: TEXT` line (one line of Markdown) for the release notes.
- One pull request is one change. Keep unrelated cleanup out of it.
