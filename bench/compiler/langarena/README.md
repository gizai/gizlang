# LangArena

The 50 tests of [kostya/LangArena](https://github.com/kostya/LangArena) in Gizlang, one module for
each group. They are checked against the `run.js` and `test.js` of the suite (the checksum of each entry).

```sh
bin/gizstack build bench/compiler/langarena/package.json -o /tmp/langarena
cd LangArena && /tmp/langarena test.js            # all tests, small inputs
taskset -c 2 /tmp/langarena run.js compress::     # a filter: a lowercase substring of names
```

- The output agrees with the runners of the suite: `Name: OK in 1.234s`, then `Summary`.
- ROADMAP §0, item 11 has the status and the projected Runtime Score.

## Results (moved from ROADMAP on 2026-10-12)

11. **LangArena** ([kostya/LangArena](https://kostya.github.io/LangArena/)):
the top of its Runtime Score as a general-purpose language.
- We chose it over the Benchmarks Game, because its 50 tests are realistic programs, written
  safe and idiomatic in each language. The four core programs of the Game are among them.
- The score uses the formula of `docs/gen.rb` against the runs of the board. Local times are
  scaled for each test by Rust, measured at the same time.
- All 50 tests are ported to `bench/compiler/langarena`, and pass the checksums of both configurations.
- The port added these general mechanisms: `filled(n, x)`, compound assignment to a called
  index, scalar and disjoint-field arguments beside a `mut` one, `result` as an ordinary name,
  push of an empty literal, `Text.fixed`, `parseF64`, `radix`, base64 and `gizlang:regex`.

Results, projected onto the board of 2026-10-05:

| Step (2026-10-09) | Score and rank | Changes |
| --- | --- | --- |
| First full port | 67.3 | — |
| Second | 76.2, 12th language (Rust 90.8, Zig 80.6, Go 76.0) | Shortest f64 digits in Gizlang (`Text.writeF64`, Schubfach; Json::Generate 16x faster), a `sort` that merges in place, inline ownership fast paths and no-fault calls (Calculator 4x), a paged allocator, hashes a word at a time and `Map.merge`, and `Task.parallel` on a thread pool (Matmul T16 7x) |
| Third, measured fairly: each test alternates with Rust on the same machine | 89.3, 4th (Rust 90.7, C 90.1, C++ 89.4) | Overlapping union cases (Calculator 2.7x), records by pointer, borrowed pattern bindings, AVX2 base64 (faster than Rust), a JSON pull reader and `gizlang:csv` with eight-digit SWAR decimals (ParseMapping 1.7x, CSV even), natural merge sort, uniqueness hoisting at field places, page reuse and literal filters in `gizlang:regex` |
| Fourth, measured the same way | 90.7, 1st (Rust 90.6, C 90.2) | Storage widths (item 12) with the i32 types of the Rust versions (Arena 3.1x -> 2.3x, AStar 1.9x -> 1.15x, BFS and DFS faster than Rust), and a merge sort over a run stack with bidirectional branchless merges (Sort::Self 3.4x -> 1.8x) |

- Gaps against Rust after the second step: base64 (13x: SIMD codecs), ParseMapping (7x: typed
  decoding), calls and trees (Calculator::Interpreter, Sort::Self 4x), compact records (Arena 3x:
  the widths of item 12), regex scans (LogParser 3x), BWT, AStar 2x.
- Gaps after the third step: Sort::Self 3.4x, Arena 3.1x and AStar 1.9x (widths), HuffDecode 2.4x.
- Next gaps: Arena 2.3x, HuffDecode 2.0x, Sort::Self 1.8x, Json::Generate 1.75x, ParseMapping 1.6x, BWT 1.6x.

> **Note:** These are our own runs projected onto the board. They are not its ranking. An
> independent number needs a submitted entry.
> The Gizlang source is public, so an entry can be submitted.
