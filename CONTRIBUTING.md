# Contributing to Gizlang

Thank you for contributing to Gizlang. Bug reports, root-cause fixes, tests, benchmarks, and documentation improvements are all welcome.

## Before you start

- **A bug:** open an [issue](https://github.com/gizai/gizlang/issues/new/choose) with the smallest `.giz` program that reproduces it, what you expected vs. what happened, and the output of `giz version`.
- **A focused fix** (a bug fix, a documentation correction, a missing regression test): send a pull request directly.
- **A larger change** (a language feature, a new SDK module, a change to a public API or wire/on-disk format): open a [proposal](https://github.com/gizai/gizlang/issues/new?template=proposal.yml) first so the design and ownership are agreed before implementation ([GOVERNANCE.md](GOVERNANCE.md)).

## Repository architecture and package map

Read [docs/internals/platform.md](docs/internals/platform.md) for cross-stack shared concepts and [docs/internals/repository.md](docs/internals/repository.md) for the package dependency graph (`structure/packages`), single-owner concepts (`structure/concepts`), and code ownership (`structure/owners`). Every package directory has its own `README.md`:

- Core toolchain: [compiler](compiler/README.md), [runtime](runtime/README.md), [sdk](sdk/README.md), [tools](tools/README.md)
- Data & storage: [model](model/README.md), [db](db/README.md), [fs](fs/README.md)
- Compute & hardware: [ai](ai/README.md), [hw](hw/README.md)
- Web, UI & polyglot VM: [web](web/README.md), [browser](browser/README.md), [apps](apps/README.md), [vm](vm/README.md), [desk](desk/README.md)

## Build and test

On Ubuntu 24.04 or Debian 12+, install the host build prerequisites:

```sh
sudo apt install clang lld cmake xz-utils zstd curl libssl-dev libsqlite3-dev
```

Clone the full repository history (`git clone https://github.com/gizai/gizlang`, without `--depth 1`): `bin/gizlang` builds the bootstrap compiler against the SDK blobs pinned in `compiler/sdk.pin`.

```sh
bin/gizlang bootstrap                  # build the compiler to a two-stage fixed point (once, and after editing compiler/)
bin/gizlang check FILE.giz             # type-check FILE.giz and run impacted tests
bin/gizlang test FILE.test.giz         # run a single test file
bin/gizlang test NAME                  # run all cases and scenario suites under tests/NAME
bin/gizlang fmt FILE.giz               # apply canonical formatting and semantics-checked modernizations
bin/gizlang structure                  # verify package imports, concepts, duplicates, and generated docs (0 violations)
bin/gizlang test docs                  # verify documentation links, anchors, error codes, settings, SQL catalog, and examples
```

`bin/gizlang` bootstraps `build/gizlang` and `tools/cli` on first run and caches artifacts in `~/.cache/gizlang` by content SHA-256. See [How the toolchain fits together](docs/internals/tools.md#how-the-toolchain-fits-together) for build caching and ThinLTO unit splitting details.

Test corpora outside git (`tests/data.lock`) are fetched by SHA-256 from [gizai/gizlang-testdata](https://github.com/gizai/gizlang-testdata) on first test execution. Every behavioral change must include its regression test under `tests/` ([tests/README](tests/README.md)).

## Documentation contract

Follow [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md):

- `docs/quickstart.md` owns installation; `docs/learning.md` owns the guided platform tour and links to `docs/labs/`.
- Each page under `docs/guides/` owns a user task and must be linked from both `README.md` and `docs/README.md`.
- `docs/reference/` owns exact language, GHTML, SQL, and environment variable specifications. Every compiler diagnostic (`E_*`, `W_*`), environment variable (`GIZ*`), and SQL function is verified against the source tree by `bin/gizlang test docs`.
- `docs/internals/` owns architecture invariants and implementation details; `docs/operations/` owns measured benchmark results and release changelogs.
- Use a `gizlang` fence for a complete checked program, `file="PATH"` for an exact repository file excerpt, and a `text output` fence for verified program output.

## Engineering rules

[AGENTS.md](AGENTS.md) defines the mandatory engineering rules for humans and coding agents:

- **One owner, one copy:** extend the module that owns a concept (`structure/concepts`); never introduce a duplicate helper or parallel subsystem.
- **One path:** when replacing a mechanism or format, remove the legacy path in the same change.
- **Typed errors (`T throws E`):** functions that can fail declare `T throws E` and `throw`; do not introduce new functions returning `Result<T, E>`.
- **Event-driven coordination:** synchronize asynchronous work on `Task.Cell` or channels rather than polling loops.
- **English-only sources:** all code, comments, commit messages, and documentation are written in concise English.

## License headers (REUSE) and DCO sign-off

Every commit must carry a `Signed-off-by` line certifying the [Developer Certificate of Origin](https://developercertificate.org) (`git commit -s`).

- Repository code is licensed under Apache-2.0 ([LICENSE](LICENSE)), except `desk/` and `tests/desk/` which are licensed under AGPL-3.0-only ([desk/LICENSE](desk/LICENSE)).
- Every source file (`.giz`, `.ghtml`, `.c`, `.h`), `*.test.giz`, and `run.giz` starts with the SPDX header of its directory; `REUSE.toml` covers documentation, configuration, and golden fixtures.

## Pull request review

A maintainer reviews pull requests and runs the full CI gate ([.github/workflows/ci.yml](.github/workflows/ci.yml)). Keep each pull request focused on a single cohesive change, with a subject line of at most 72 characters and a `Changelog: ...` trailer for user-visible changes.
