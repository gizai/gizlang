# Contributing benchmarks

See [Benchmarks](../docs/operations/benchmarks.md) for results and reproduction steps.

## Recording a result

`giz bench record SUITE` updates the published file. It accepts a run whose commit anyone can build:

- A run writes a lines file: a head (the commit that the measured programs were built from, whether the tree was
  clean, the machine, the day), then one line per value.
- `record` merges a lines file and nothing else. It refuses a file whose commit is not on `origin/main`.
- A run on a tree with uncommitted changes records too, and says so: the tree is `changed-HASH`, HASH the first 12
  hex digits of the SHA-256 of `git diff --binary HEAD` (tracked files outside `bench/results`), and each row names
  the build `COMMIT+changed-HASH`. Only the commit is public; commit and record again for a row anyone can repeat.
- A run on another machine (a benchmark host) writes the file there. The checkout then records it:
  `GIZLANG_BENCH_REPORTED=FILE bin/gizlang bench record SUITE`.

## Maintaining a suite

A suite is `bench/AREA/NAME/suite.giz`. It calls `Bench.main` from `gizlang/bench`.
Use the recorded results for tables in the documentation.

- A benchmark stays while a published result or a document cites it, together with its comparison programs and the
  command that reproduces it. Delete the rest, after its results file or README keeps what it measured.
- Tests and benchmarks share one harness (`tools/harness.giz`) for processes, ports, scratch folders and resource
  readings. Neither `tests/` nor `bench/` imports the other.
- `tests/bench/run.giz` builds every benchmark program, so a benchmark that no longer builds fails a test.
- Answers are compared in Gizlang. A client for another system speaks its protocol (for example
  PostgreSQL's wire protocol), not a program in another language.
