# Contributing to Gizlang

Thank you for helping. Bug reports, fixes, tests and documentation are all welcome.

## Before you start

- **A bug:** open an [issue](https://github.com/gizai/gizlang/issues/new/choose) with the smallest program that shows it,
  what you expected and what happened, and the output of `giz version`.
- **A small fix** (a bug, a wrong document, a missing test): send a pull request directly.
- **A larger change** (a language feature, a new SDK module, a change of a public API): open an issue or a
  [discussion](https://github.com/gizai/gizlang/discussions) first, so that we agree on the design before you write it.

## Build and test

On Ubuntu or Debian, install the build tools first:
`sudo apt install clang cmake xz-utils curl libssl-dev libbrotli-dev libsqlite3-dev`.

```sh
bin/giz bootstrap                  # once, and after each change of compiler/
bin/giz check FILE.giz             # errors with source lines, then the tests the edit affects
bin/giz test FILE.test.giz         # one test file
bin/giz test NAME                  # the cases and suites under tests/NAME
```

Run the tests of what you changed before you push. Test data that is not in git (`tests/data.lock`) comes by hash
from [gizai/gizlang-testdata](https://github.com/gizai/gizlang-testdata) on the first test run. A behavior change
comes with its test in `tests/` ([tests/README](tests/README.md)), and a document under `docs/` states only what a
test checks today.

## The rules of the code

[AGENTS.md](AGENTS.md) has them, for people and coding agents alike. In short:

- Extend the module that owns a subject; do not add a second way to do the same thing.
- Remove before you add. The same value with less code is better.
- Tools, tests and scripts are Gizlang.
- Code, comments and documents are in short, plain English.

## Sign your commits (DCO)

Every commit carries a `Signed-off-by` line, which certifies the
[Developer Certificate of Origin](https://developercertificate.org): that you wrote the change or have the right to
submit it under the MIT license. `git commit -s` adds it. Contributions are under the MIT license of this repository.

## Review

A maintainer answers a pull request within a few days, and runs the full suite before the merge. We may ask for
changes, or make small ones
ourselves before we merge. A pull request that waits for its author for 30 days is closed; reopen it any time.
