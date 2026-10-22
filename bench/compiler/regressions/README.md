# Regression benchmark

This benchmark finds where each language catches a mistaken agent edit.

## Method

- `invoice.giz` and `invoice.ts` are the same small invoice library, written idiomatically in each language.
- `mutations.json` holds thirteen edits of the kinds that agents make. Each edit is written as it
  occurs naturally in each language:
  - an alias that mutates the data of a caller;
  - a debug print that stayed;
  - a shadowed accumulator;
  - a new case that is not handled;
  - a partial rename;
  - unchecked errors;
  - off-by-one;
  - swapped arguments;
  - early rounding;
  - a dropped guard;
  - a missing return;
  - a stop instead of an error result;
  - the order of integer arithmetic.
- `run.giz` applies every edit, and records the first stage that catches it:

| Stage | Meaning |
| --- | --- |
| **static** | `gizstack check` or `tsc --strict --noImplicitReturns` rejects the program. |
| **tests** | The hidden tests (`tests.giz`, `tests.ts`, the same facts) fail, or the library prints. |
| **missed** | The regression passes both. |
| **correct** | The edit is not a regression in that language. |

```sh
npm ci --include=dev --prefix bench
bin/gizstack bench/compiler/regressions/run.giz # prints the table and writes results.expected
```

## Result

| Edit | Class | Gizlang | TypeScript |
| --- | --- | --- | --- |
| alias-mutation | memory | static | tests |
| debug-print | effects | static | tests |
| shadowed-accumulator | scope | static | tests |
| unhandled-variant | types | static | static |
| partial-rename | types | static | static |
| unchecked-result | types | static | static |
| off-by-one | logic | tests | tests |
| swapped-arguments | logic | missed | missed |
| early-rounding | numbers | tests | tests |
| missing-guard | logic | tests | tests |
| missing-return | control | static | static |
| throw-on-error | errors | tests | tests |
| fraction-order | numbers | tests | correct |

- Gizlang rejects 7 of 13 edits before anything runs. TypeScript rejects 4.
- The three differences are the checks that TypeScript does not have:
  - memory: parameters cannot be mutated through an alias;
  - effects: a declared effect row forbids prints;
  - scope: shadowing is an error.
- Logic errors reach the tests in both languages. The swapped arguments pass both, because the tests do not pin quantities.
- `fraction-order` is a cost of Gizlang: `rate / 100` is integer division, while the floating point
  of TypeScript gives the correct answer by chance.

## What this shows, and what it does not show

It shows which checks stop which classes of edit, on equal programs, reproducibly. CI runs it again,
and requires `results.expected` unchanged.

It is not the claim of the roadmap:

- We chose the edits.
- The program is small.
- The Gizlang library declares effect rows, which a TypeScript author cannot do.

To find whether agents actually make fewer regressions in Gizlang, agents must make real change
requests, with these programs as the first fixture.
