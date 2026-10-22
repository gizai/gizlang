# What makes an agent spend tokens and make mistakes

This is a research program from first principles, for a language in which agents change programs
with fewer tokens and without regressions.

| File | Holds |
| --- | --- |
| This file | The cost model, the hypotheses, and the experiments that test them. Each experiment is fixed before it runs. |
| [README.md](README.md) | The study results |

## Contents

- [The cost model](#the-cost-model)
- [Hypotheses and interventions](#hypotheses-and-interventions)
- [Experiments, in order](#experiments-in-order)

## The cost model

An agent is a loop:

1. Read the context.
2. Emit one action: a command, an edit or a final answer.
3. Get its result.
4. Do the loop again.

Every turn reads the whole context again. For a change that takes `T` turns, with a fixed part `S`
(the system prompt, the instructions, the request) and `r_t` tokens added by turn `t` (files read,
tool output, the output of the agent):

    input(T) = Σ_{t=1..T} (S + Σ_{u<t} r_u)  ≈  T·S + (T²/2)·r̄

Turns occur two times in the formula, and the second time squared. Three levers follow, the largest first:

1. **Fewer turns** (the hypothesis: understand once, write once). A change needs at
   least one turn to write it. All other turns read, check and repair.
2. **Less read in each turn.** A smaller program, reference or tool output, or one that is read one
   time and not again, makes both terms smaller.
3. **No repair cycles.** Every failed check or test costs at least two turns (read the error, write
   the fix). Thus errors cost turns, not only tokens.

Mistakes have the same shape. A regression is a wrong write that no check in the loop caught. An
agent catches what its loop shows it, in the turn that shows it.

### Measured so far

The confirmation study (`20261009-093339`/`093342`):

| Item | TypeScript | Gizlang |
| --- | --- | --- |
| Input tokens for a depot change, Sol | approximately 171k | 257k |
| Program size | 5.3k tokens | 5.6k tokens (+7%) |
| Language reference | — | 8.0k tokens |
| `./check` runs in the four harder requests | 1.1-1.4 | 1.6-2.7 |

At approximately 20k tokens for each turn, that is approximately three more turns for each Gizlang
change, mostly in the four harder requests. The cost of Gizlang is turns.

## Hypotheses and interventions

Each hypothesis names the lever, a change that moves it, and the measurement. Language features are
the goal. Tools and protocols are tested too, because they separate what the language must do from
what any language gets from better tools.

| ID | Hypothesis | Lever | Intervention and prediction | Status |
| --- | --- | --- | --- | --- |
| H1 | Round trips are the largest cost. | 1 | A protocol of one read and one write. The request comes with all that it needs (the program, or its relevant part). One tool call applies a set of declaration edits, checks them, runs the tests, and returns a compact result. Prediction: turns fall toward 2-3, and input tokens by 40% or more, in both languages. What stays after it is the cost of the language itself. | Not shown by its bar (-28%). Adopted by the judging rule. |
| H2 | Distance from the prior of the model costs repairs. | 3 | Each rule that a model does not know already (from TypeScript) is read in the reference, or learned from a failed check. Classify every failed `./check` by the rule that it hit (`tool_failures`). Then remove the top causes: accept the TypeScript form when its meaning is the same, or fix it in the same call when the fix is unique. Prediction: failed checks for each change fall to the level of TypeScript, and so do turns. | Top causes removed. The rerun did not show the primaries. |
| H3 | Token density | 2 | A shorter program costs less on every turn (measured: 11% fewer tokens, 15% fewer input tokens). Each verbose form (`match` over `Option` where TypeScript writes `??`) is paid on every turn of every change. | Shown for the reference digest (-23%). |
| H4 | Writes addressed by name | 3 | Edits addressed by declaration name (the graph transactions of Gizlang) cannot miss their target as text patches can. They fail whole, not half applied. | Not tested yet. |
| H5 | Behavior in the check | Mistakes | The regressions so far were requests misread into a change of a fact that no checker sees. Facts written as examples beside the code, and run by the checker, put behavior in the same call that checks types, with no extra turn. Examples are cheaper to read than prose. | Fixed 2026-10-11 (`--facts`). |
| H6 | One context read | 1, 2 | A tool that, from the words of the request, returns the declarations that mention them, with their callers and callees, replaces several search-and-read turns with one. | Not supported (2026-10-10): agents called it two times for each change and still searched. Input rose 3%. |
| H7 | Diagnostics that are fixes | 3 | An error that shows the corrected line takes one write, instead of a read of the reference and a write. | Not tested yet. |

## Experiments, in order

1. **Decomposition** (running). Sol, Gizlang, depot, five runs with `tool_failures` and `commands`
   recorded. It finds where the turns go: reads of files, reads of the reference, failed checks (and
   which rules), tests.
2. **H1, the one-shot protocol.** Fixed before the run (2026-10-09).
   - Depot, GPT-6.1-Sol at medium effort, ten runs for each language in each arm.
   - The two arms run at the same time. The control is the standard protocol, so drift between days cannot look like an effect.
   - The one-shot arm (`--oneshot`) puts the program in `AGENT.md`, and adds `./apply`: it replaces
     whole declarations by name, then checks and tests, in one call.
   - Primary: in each language, the median input tokens for each change of the one-shot arm are at least 30% less than those of the control.
   - Secondary: commands for each change, regressions, acceptance failures, and the ratio Gizlang/TypeScript in each arm.
3. **H2**, from the failure classes of experiment 1. Remove the top causes in the compiler. Then do
   the depot study again against the confirmation baseline.
4. **H3, reference size** (2026-10-10). The full reference against a digest of 0.8k tokens, Gizlang
   only, both arms at the same time (`--reference`, fixed in [README.md](README.md)). Shown (2026-10-10):
   -23% input tokens, no regressions. The digest is now `docs/reference/typescript.md`.
5. **H5 and H6**, if experiment 1 shows reads or misreads as a large share.
   - H6 is not supported (2026-10-10).
   - H5 was fixed on 2026-10-11 ([README.md](README.md), `--facts`). The regressions of the depot
     rerun were misreads of facts that only comments stated. `giz check` now runs the tests of the program.

### Sizes

The noise found before decides the sizes. The medians for each change of one model move 10-30%
between identical studies. Thus:

- judge effects on paired stages;
- report turns (a count, with less noise than tokens) beside tokens;
- use twenty runs when the expected effect is less than 30%.
