# Language performance against Rust and Bun

Small programs in Gizlang, C, Rust and TypeScript (`*.giz`, `*.c`, `*.rs`, `*.ts`). This README owns
these results; [PERFORMANCE](../../../docs/internals/performance.md) owns the method and rules.

8. **Performance.** Faster than Rust wherever it costs no safety: overflow, bounds and stack checks
stay. Bun is the floor (`bench/compiler/perf/run.giz`).
- Startup is fixed: 1.4 ms to 0.4 ms (Rust 0.35 ms).
- Best of 5 against Rust, 2026-10-09:

  | Work | Gizlang against Rust |
  | --- | --- |
  | records | 2.2x faster |
  | maps | 1.3x faster |
  | strings | 1.1x faster |
  | integer work | 1.1x faster |
  | Vec writes | 1.0x |
  | calls (fib) | 1.8x slower (from 2.5x) |

- For calls, the stack check is now a compare of the frame address, with no counter. What stays is
  the status check after each call, and the saved registers.
- Done since then:
  - Functions outside every call cycle do not check the stack.
  - Constant Vec literals are immortal globals.
  - Borrowed const bindings.
  - String equality that compares the length first.
  - Push and concat inline their common case.
  - Failure branches are unlikely.
  - Checked arithmetic gives nsw and nuw results, so ranges reach index checks. A reader guarded
    by `requires offset <= len - 8` lost its checks: 20% fewer instructions.
- Next: calls, then bounds checks that need loop ranges (the match loop of deflate).
- Found 2026-10-09: the `v[i]` of a range loop keeps its check, because the unsigned test
  `i < len` gets no `i >= 0` from the ConstraintElimination of LLVM (assumes are dropped as redundant).
  - The same test written signed, for an index known to be nonnegative, folds (`i < stop <= len`).
    But it measured Sort::Self -3.3% against BWTEncode +2.5% (register allocation in the merge
    of the sort).
  - A `nsw` step measured Sieve +9%.
  - Neither shipped. [Performance](../../../docs/internals/performance.md) contains the rules that we learned.
