# Contributing to Gizlang

Thank you for helping. Bug reports, fixes, tests and documentation are all welcome.

## Before you start

- **A bug:** open an [issue](https://github.com/gizai/gizlang/issues/new/choose) with the smallest program that shows it,
  what you expected and what happened, and the output of `giz version`.
- **A small fix** (a bug, a wrong document, a missing test): send a pull request directly.
- **A larger change** (a language feature, a new SDK module, a change of a public API): open a
  [proposal](https://github.com/gizai/gizlang/issues/new?template=proposal.yml) first, so that we agree on the design
  before you write it ([GOVERNANCE.md](GOVERNANCE.md)).

## Build and test

On Ubuntu or Debian, install the build tools first:
`sudo apt install clang cmake xz-utils curl libssl-dev libsqlite3-dev`.
Clone the whole history (`git clone https://github.com/gizai/gizlang`, not `--depth 1`): the compiler is built from
the SDK of the commit that `compiler/sdk.pin` names. On a clean Ubuntu 24.04 the bootstrap takes about 70 s.

```sh
bin/giz bootstrap                  # once, and after each change of compiler/
bin/giz check FILE.giz             # errors with source lines, then the tests the edit affects
bin/giz test FILE.test.giz         # one test file
bin/giz test NAME                  # the cases and suites under tests/NAME
```

`bin/giz` is a shell script. Its first run builds the compiler into `build/gizlang` and the command line
(`tools/cli`). Every command then runs that command line. The shared cache `~/.cache/gizlang` keeps compilers and
tools for each source key, so another checkout on the same machine does not build them again.
[How the toolchain fits together](docs/internals/tools.md#how-the-toolchain-fits-together) maps a checkout to an
installed release. You do not build a release: the maintainers make each release from `main`.

Run the tests of what you changed before you push. Test data that is not in git (`tests/data.lock`) comes by hash
from [gizai/gizlang-testdata](https://github.com/gizai/gizlang-testdata) on the first test run. A behavior change
comes with its test in `tests/` ([tests/README](tests/README.md)). Describe current behavior and distinguish
type-checking, executed examples, hardware checks and deployment evidence.

## Documentation

- `docs/quickstart.md` owns installation; `docs/learning.md` gives short examples of the stack.
- A guide under `docs/guides/` owns a user task. Add its direct link to `README.md`, `docs/README.md` and the
  GizStack documentation menu when that site publishes the guide. Existing checks enforce guide discovery.
- Generated reference pages own API declarations and command options. `docs/internals/` owns implementation
  details. A library README explains its source layout and links to user guides.
- Extend the existing guide before creating another one. Compute, training and generative model usage belong to
  `docs/guides/compute.md`, language models to `docs/guides/llm.md`; agent control belongs to `docs/guides/agent.md`.
- Use a `gizlang` fence for a complete checked program, `file="PATH"` for an exact source example, and a
  `text output` fence for checked output. Label partial integration fragments. Shell, SQL, model and device
  workflows require their owning scenario tests; formatting a code block does not execute it.

Run `bin/giz test docs` for code-host links, guide discovery, source examples and documentation checks. Site
changes also run the GizStack `tests/stack/site` suite, which checks routes, aliases, menu discovery and rendering.

## The rules of the code

[AGENTS.md](AGENTS.md) has them, for people and coding agents alike. In short:

- Extend the module that owns a subject; do not add a second way to do the same thing.
- Remove before you add. The same value with less code is better.
- Tools, tests and scripts are Gizlang.
- Code, comments and documents are in short, plain English.

## Sign your commits (DCO)

Every commit carries a `Signed-off-by` line, which certifies the
[Developer Certificate of Origin](https://developercertificate.org): that you wrote the change or have the right to
submit it under the license of the files it touches. `git commit -s` adds it. Contributions are under the Apache License 2.0
of this repository ([LICENSE](LICENSE)), and contributions to `desk/` are under the GNU AGPL v3 ([desk/LICENSE](desk/LICENSE)).
Each source file names its license in an SPDX header and `REUSE.toml` covers the rest ([REUSE](https://reuse.software)).

## Review

A maintainer answers a pull request within a few days, and runs the full suite before the merge. We may ask for
changes, or make small ones
ourselves before we merge. A pull request that waits for its author for 30 days is closed; reopen it any time.
