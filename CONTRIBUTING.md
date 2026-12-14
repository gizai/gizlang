# Contributing to Gizlang

Thank you for contributing to Gizlang. Bug reports, root-cause fixes, tests, benchmarks, and documentation improvements are all welcome.

## Before you start

- **A bug:** open an [issue](https://github.com/gizai/gizlang/issues/new/choose) with the smallest `.giz` program that reproduces it, what you expected vs. what happened, and the output of `giz version`.
- **A focused fix** (a bug fix, a documentation correction, a missing regression test): send a pull request directly.
- **A larger change** (a language feature, a new SDK module, a change to a public API or wire/on-disk format): open a [proposal](https://github.com/gizai/gizlang/issues/new?template=proposal.yml) first so the design and ownership are agreed before implementation ([GOVERNANCE.md](GOVERNANCE.md)).

## First contribution

You can send a small fix directly. Browse [good first issues](https://github.com/gizai/gizlang/issues?q=is%3Aopen+label%3A%22good+first+issue%22)
or try [the Todo lab](docs/labs/todo-app.md) from a clean directory.
If a step fails, include the first failing command, your OS, the output of `giz version` and the corrected step.
For a code fix, add the smallest regression case to the affected suite and include its result.
Use `git commit -s` for the [DCO sign-off](#license-headers-reuse-and-dco-sign-off).

## Repository architecture and package map

Read [docs/internals/platform.md](docs/internals/platform.md) for cross-stack shared concepts and [docs/internals/repository.md](docs/internals/repository.md) for the package dependency graph (`structure/packages`), single-owner concepts (`structure/concepts`), and code ownership (`structure/owners`). Every package directory has its own `README.md`:

- Core toolchain: [compiler](compiler/README.md), [runtime](runtime/README.md), [sdk](sdk/README.md), [tools](tools/README.md)
- Data & hardware: [model](model/README.md), [hw](hw/README.md)
- Web, UI & polyglot VM: [app](app/README.md), [browser](browser/README.md), [vm](vm/README.md)

## Build and test

On Ubuntu 24.04 or Debian 12+, install the host build prerequisites:

```sh
sudo apt install clang lld cmake xz-utils zstd curl libssl-dev libsqlite3-dev
```

For a small checkout use `git clone --depth 1 https://github.com/gizai/gizlang`.
Shallow clones bootstrap from the checked-out SDK. Full clones can reuse the SDK versions in
`compiler/sdk.pin`. See [bootstrap verification](bootstrap/README.md).

```sh
bin/gizlang bootstrap                  # build the compiler to a two-stage fixed point (once, and after editing compiler/)
bin/gizlang check FILE.giz             # type-check FILE.giz and run impacted tests
bin/gizlang test FILE.test.giz         # run a single test file
bin/gizlang test NAME                  # run all cases and scenario suites under tests/NAME
bin/gizlang fmt FILE.giz               # apply canonical formatting and semantics-checked modernizations
bin/gizlang structure                  # verify package imports, concepts, duplicates, and generated docs (0 violations)
bin/gizlang test language              # run the language specification test suite
```

`bin/gizlang` bootstraps `build/gizlang` and `tools/cli` on first run and caches artifacts in `~/.cache/gizlang` by content SHA-256. See [How the toolchain fits together](docs/internals/tools.md#how-the-toolchain-fits-together) for build caching and ThinLTO unit splitting details.

When running GizApp pages that render charts, terminals or remote desktops from a fresh source checkout, build the optional browser UI bundles once:

```sh
npm --prefix app/components install && npm --prefix app/components run build
```

Test corpora outside git (`tests/data.lock`) are fetched by SHA-256 from [gizai/gizlang-testdata](https://github.com/gizai/gizlang-testdata) on first test execution. Every behavioral change must include its regression test under `tests/` ([tests/README](tests/README.md)).

## Documentation and engineering rules

[docs/DOCUMENTATION.md](docs/DOCUMENTATION.md) says which page owns what and how a page is checked. [AGENTS.md](AGENTS.md)
holds the engineering rules for people and coding agents. Read both before a change.

## License headers (REUSE) and DCO sign-off

Every commit must carry a `Signed-off-by` line certifying the [Developer Certificate of Origin](https://developercertificate.org) (`git commit -s`).

- Repository code is licensed under Apache-2.0 ([LICENSE](LICENSE)).
- Every source file (`.giz`, `.ghtml`, `.c`, `.h`), `*.test.giz`, and `run.giz` starts with the SPDX header of its directory; `REUSE.toml` covers documentation, configuration, and golden fixtures.

## Pull request review

A maintainer reviews pull requests and runs the full CI gate ([.github/workflows/ci.yml](.github/workflows/ci.yml)). Keep each pull request focused on a single cohesive change, with a subject line of at most 72 characters. The person who makes a release writes its release notes.
