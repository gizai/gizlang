# Agent study

The [claim](../../../README.md#the-claim) is that agents that change existing code break less in
Gizlang than in TypeScript. This harness tests it.
[RESEARCH.md](RESEARCH.md) holds the cost model and the hypotheses. This file holds the studies and their results.

## Contents

- [Summary](#summary)
- [Suites](#suites)
- [Run](#run)
- [What a run records](#what-a-run-records)
- [Results](#results)
- [Studies](#depot-study-fixed-before-any-run-2026-10-09), in the order that they ran

## Summary

| Study | Question | Result |
| --- | --- | --- |
| [Shop, harder settings](#results) | Does either language regress? | No regression in either language. The suite is too easy. |
| [Depot](#depot-study-fixed-before-any-run-2026-10-09) | Fewer runs with a regression in Gizlang? | Not supported. The request wording caused most regressions. |
| [Depot, second setting](#depot-study-second-setting-fixed-before-any-run-2026-10-09) | The same, with clear wording | Not supported (5 against 2 of 20). |
| [Toolchain changes](#depot-study-gizlang-toolchain-changes-fixed-before-any-run-2026-10-09) | Cheaper Gizlang edits? | Not shown (+1.8% tokens). |
| [Spread and for-of](#depot-study-the-program-written-with-spread-and-for-of-fixed-before-any-run-2026-10-09) | Does a shorter program cost less? | Shown: -15.5% tokens. |
| [gizlang:collections](#depot-study-the-program-written-with-gizlangcollections-fixed-before-any-run-2026-10-09) | The same, shorter again | Not shown (-1.4%, in the noise). |
| [Confirmation](#depot-confirmation-study-fixed-before-any-run-2026-10-09) | The claim, at 40 runs for each language | Not shown (3 against 2 of 40). |
| [One-shot (H1)](#one-shot-protocol-researchmd-h1-fixed-before-any-run-2026-10-09) | Fewer tokens with whole-declaration edits? | Not shown by its own bar (-28%). Adopted by the judging rule. |
| [Reference size (H3)](#reference-size-researchmd-h3-fixed-before-any-run-2026-10-10) | Does a short digest cost less? | Shown: -23%. The digest is now `docs/reference/typescript.md`. |
| [Rerun (H2)](#depot-rerun-the-current-toolchain-roadmap-aim-2-h2-fixed-before-any-run-2026-10-10) | Both primaries on the current toolchain | Neither holds. |
| [Tests in their own file](#depot-rerun-with-tests-in-their-own-file-fixed-before-any-run-2026-10-10) | The same, without the tests confound | Neither holds. |
| [One context read (H6)](#one-context-read-researchmd-h6-fixed-before-any-run-2026-10-10) | Fewer tokens with `./context`? | Not supported (+3%). |
| [Facts beside the code (H5)](#facts-beside-the-code-researchmd-h5-fixed-before-any-run-2026-10-11) | Fewer regressions when facts are tests? | Fixed. No result yet. |

> **Note:** Each study section below was fixed before its run. Its text stays as written, so that
> the record shows what was decided before the result.

## Suites

Each suite is a directory with the same program in both languages, written idiomatically, and its
change requests, made in order.

| Path | Holds |
| --- | --- |
| `giz/`, `ts/` | The program |
| `changes.json` | The requests |
| `hidden/` | The regression suite: facts that no request asks to change, the same in both languages. The agent never sees it. |
| `accept/` | One acceptance test for each change, kept for every later change |
| `agent/` | The `AGENT.md` of the agent |
| `reference/` | Program snapshots. Other reference solutions are replacements in `changes.json`. |

| Suite | Program | Requests | Hidden facts |
| --- | --- | --- | --- |
| `shop/` | The stock, orders and automations of a shop: 271 lines of Gizlang, 235 of TypeScript | 10 | 11 |
| `depot/` | A wholesale depot: stock for each location, customers on credit, orders held and released by credit, invoices, promotions and automations. 517 lines of Gizlang, 394 of TypeScript. Built because no agent broke `shop`. | 8, cross-cutting | 22 |

The depot requests are: gold promotions, a third customer tier, a hold of large orders for review,
partial payments, returns with credits, reorder levels for each location, edits of open orders, and a field rename.

## Run

```sh
npm ci --include=dev --prefix bench
bin/giz bench/compiler/agents/run.giz --suite depot --self-test   # reference solutions pass every stage
bin/giz bench/compiler/agents/run.giz --suite depot --agent 'COMMAND' --runs 10 --jobs 8   # in parallel
```

- `--agent` copies the program into a new directory for each run and language. For each change, it
  writes `REQUEST.md`, and runs `COMMAND` there.
- `AGENT.md` explains the task, and the `./check` and `./test` tools, which count their calls. Gizlang runs also get `LANGUAGE.md`.
- A run uses the same model, prompt and budget for both languages.
- The self-test also requires each acceptance test to fail before its change. Thus a request that the agent ignores always shows. CI runs the self-test.

| Flag | Harder setting |
| --- | --- |
| `--batch` | All requests in one session, judged one time at the end |
| `--no-tests` | The agent has only `./check`. Thus only the checker is between an edit and the hidden suite. |

Fixed before either language ran (2026-10-09): both flags together, ten runs for each language,
one time with GPT-5.6-Luna at low effort, and one time with GPT-6.1-Sol at medium effort.

## What a run records

After each change, the harness records:

- whether the program checks (`giz check`, `tsc --strict`);
- the hidden tests that fail: regressions;
- the acceptance tests that fail, for this change and every earlier one;
- wall time, the checks and tests that ran, and the report of the agent: the last JSON object line
  of its output, for example the usage and cost of `claude -p --output-format json`;
- each failed `./check` or `./test` call with the start of its output (`tool_failures`, logged
  outside the directory of the agent);
- the shell commands that the agent ran (`commands`, from `codex --json` events). Thus a study shows
  what the agent was told and what it read.

Results go to `results/`, which is not committed (raw output, AGENTS.md). The numbers of each run are
recorded below. The files named here are in the git history (`git show cb0d7d2:bench/compiler/agents/results/NAME`).

`bin/giz bench/compiler/agents/summary.giz results/FILE...` gives, for each file and language, the median
input, uncached and output tokens, commands and tool calls for each change, regressions and acceptance failures.

## Results

`results/20261009-045320.json`: GPT-6.1-Sol (Codex CLI, medium effort, sandboxed), ten runs per
language, the same prompt. Neither language left a regression, a failing check or a failing
acceptance test in any of its 100 changes. A Gizlang change took longer (median 40 s against
30 s) with more tool calls (1.22 checks and 1.07 test runs per change against 1.03 and 0.52).
`results/20261009-051537.json`: the weakest model available, GPT-5.6-Luna at low effort, two runs
per language: again no regression, failing check or acceptance failure in 20 changes each.
Agent strength is not what holds the study at zero: these ten requests on a 271-line program
are too easy to break. Separating the languages needs requests on a larger program where
agents do break things, chosen before seeing either language's result.

The harder settings fixed above, all ten requests in one session and no `./test`:

| Agent | Language | Sessions with a regression | Requests not done | Median time | Median input tokens |
| --- | --- | --- | --- | --- | --- |
| GPT-5.6-Luna, low (`20261009-053451`) | Gizlang | 0 of 10 | 2 (two runs, one each) | 39 s | 328k |
| | TypeScript | 0 of 10 | 0 | 26 s | 134k |
| GPT-6.1-Sol, medium (`20261009-053454`) | Gizlang | 0 of 10 | 0 | 138 s | 301k |
| | TypeScript | 0 of 10 | 10 (one run made no change) | 80 s | 161k |

No session broke a hidden test in either language, so this benchmark shows no regressions for
Gizlang to reduce, while a Gizlang session costs about twice the input tokens (it reads
`LANGUAGE.md` and checks more often) and 1.5-1.7 times the time.

## Depot study, fixed before any run (2026-10-09)

Setting: `--suite depot --no-tests`, one request per session in order, ten runs per language,
once with GPT-6.1-Sol at medium effort and once with GPT-5.6-Luna at low effort, the same
prompt and Codex CLI command as above.

Primary outcome: the runs, of the 20 per language, in which any stage left a failing hidden
test or a failing check. The claim is supported if Gizlang has fewer such runs with a one-sided
Fisher exact p below 0.05; contradicted if TypeScript has fewer by the same test; and the
benchmark is again too easy if the two languages have fewer than five such runs together.
Acceptance failures, time and tokens are reported beside it.

Result (`results/20261009-060526.json` Sol, `results/20261009-060529.json` Luna; Luna's Gizlang
run 7 was redone after the agent deleted the harness's call log and crashed the harness, which
now tolerates that):

| Runs with a regression (of 20) | Gizlang | TypeScript | One-sided Fisher p |
| --- | --- | --- | --- |
| Fixed in advance: any hidden test | 20 (Sol 10, Luna 10) | 16 (Sol 7, Luna 9) | 0.053 for TypeScript fewer |
| Post hoc: without the two tests below | 1 | 1 | 0.76 |

Neither threshold is met: the claim is not supported, and TypeScript's lead falls just short of
contradicting it. Almost every regression is one mistake on the third request (hold orders of
500000 cents or more for review): the agent changes `REVIEW_CENTS` from 200000 to 500000 instead
of adding a second threshold, so orders of 200000-499999 stop opening a review, breaking the
two hidden tests on review work. It is a changed constant, which no checker sees; Gizlang
agents made it in all 20 runs, TypeScript agents in 16. The request's wording invites it, so
the setting measures how a request is read more than what the checker catches. Outside it each
language had one regression (Gizlang: promotions changed with per-location reorder levels;
TypeScript: the statement format changed with partial payments), in 160 changes each; no run
ended with a failing check. Gizlang sessions again cost more: median 210k input tokens against
167k, 33 s against 30 s per change.

## Depot study, second setting, fixed before any run (2026-10-09)

The third request now says it adds a second threshold and that placed orders from
`REVIEW_CENTS` up to 500000 keep opening review work; nothing else changes. Same setting,
models, runs, primary outcome and thresholds as the first depot study. It asks whether, once
the request no longer invites changing a constant, the checker separates the languages.

Result (`results/20261009-065013.json` Sol, `results/20261009-065016.json` Luna):

| Runs with a regression (of 20) | Gizlang | TypeScript | One-sided Fisher p |
| --- | --- | --- | --- |
| Any hidden test | 5 (Sol 0, Luna 5) | 2 (Sol 0, Luna 2) | 0.20 for TypeScript fewer |

Neither threshold is met. With the misleading wording gone, the strong model broke nothing in
either language, and the weak model broke more in Gizlang, across five different requests,
and missed more requests (35 own-stage acceptance failures in 160 changes against 22). One
Gizlang run ended with a program that did not check. Gizlang changes again took more input
tokens (median 228k against 162k). Agents know TypeScript and not Gizlang: a weak agent pays
for that in mistakes and every agent in tokens, which is what the language has to reduce
before its checks can show (ROADMAP §1).

## Depot study, Gizlang toolchain changes, fixed before any run (2026-10-09)

Commit 4d068c3 changes only what a Gizlang agent gets: text diagnostics with lines, causes and
hints, a reference cut from 4630 to about 3400 tokens with a table of TypeScript forms, record
spread and `for (const x of v)`. The depot program and requests are those of the second depot
study. Setting as there, Gizlang only: ten runs with GPT-6.1-Sol (medium) and ten with
GPT-5.6-Luna (low). Compared with that study's Gizlang arm: the toolchain counts as cheaper if
the median input tokens per change fall by 15% or more (from 228k); as safer if runs with a
regression fall from 5 of 20 with a one-sided Fisher p below 0.05. Acceptance failures, checks
and time are reported beside them.

Result (`20261009-073925` Sol, `20261009-073928` Luna; baseline `065013`, `065016`): neither
claim holds. Median input tokens per change rose 1.8% (227.6k to 231.7k; Sol 276k to 302k,
Luna 219k to 211k), against the 15% fall required. Runs with a regression fell from 5 of 20
to 2 of 20 (all Luna), one-sided Fisher p = 0.20. Changes failing their own acceptance tests
at their stage fell from 3 to 0 of 80 (Sol) and from 32 to 26 of 80 (Luna); median time and
output tokens did not change. Input tokens are turns times context: a session rereads the
program and the reference on every turn, so a reference 1,200 tokens shorter cannot move them,
and Sol's extra turns (it now ran checks until its acceptance tests passed) outweighed it. The
cost lever is the size of what is reread per turn and the number of turns, not the reference
alone.

## Depot study, the program written with spread and for-of, fixed before any run (2026-10-09)

The recorded sessions put the cost in what is reread every turn: a Gizlang session's first
command reads the reference and the whole program (45-53 KB) and it then rereads parts of the
program. `depot.giz` and its reference solutions are rewritten with the forms Gizlang now has:
record spread instead of the ten `withX` copy helpers, `for (const x of v)` where the index
had no other use, and no `effects {fail}` annotations (inferred). The program goes from 516 to
482 lines and 6,626 to 5,920 tokens; requests, hidden and acceptance tests are unchanged, and
every reference solution passes them. Setting as the toolchain study, Gizlang only, ten runs
each with Sol and Luna, compared with `073925` and `073928`: the shorter program counts as
cheaper if the median input tokens per change fall by 5% or more (from 231.7k). Runs with a
regression (2 of 20 there) and acceptance failures are reported beside it.

Result (`20261009-081718` Sol, `20261009-081721` Luna): cheaper, as claimed. Median input
tokens per change fell 15.5% (231.7k to 195.8k; Sol 302k to 226k, Luna 211k to 195k), output
tokens 19% (2,553 to 2,059) and median time 15% (37.1 s to 31.6 s). Runs with a regression stayed
2 of 20 (both Luna), and changes with a failing acceptance test 0 of 80 (Sol) and 58 against 54
of 80 (Luna). A program 11% shorter costs 15% fewer tokens because the agent rereads it on every
turn and needs fewer turns. Against TypeScript in the second depot study (171k Sol, 156k Luna)
Gizlang's extra input per change falls from 77% to 32% (Sol) and from 35% to 25% (Luna).

## Depot study, the program written with gizlang:collections, fixed before any run (2026-10-09)

The rest of the Gizlang program's extra length was mostly loops TypeScript writes with
`findIndex`, `filter` and `sort`. With `gizlang:collections` usable (13b4b79) and for-of over
any expression (f290e65), the six `find*` loops become `findIndex` and `stockReport` uses
`sorted` and `filter`: 482 to 439 lines, 5,920 to 5,607 tokens (TypeScript: 394 lines, 5,260
tokens). Reference solutions get the same rewrite and pass the unchanged tests. Setting as the
previous study, compared with `081718` and `081721`: cheaper if the median input tokens per
change fall by 5% or more (from 195.8k); regressions and acceptance failures beside it.

Result (`20261009-090255` Sol, `20261009-090258` Luna): not shown. Median input tokens per
change fell 1.4% (195.8k to 193.1k: Sol rose 18%, 226k to 266k; Luna fell 3%, 195k to 190k),
against the 5% required. Runs with a regression went from 2 to 4 of 20, all Luna, in the stages
that regressed before (partial-pay, hold-review). Per-change medians of one model under the same
conditions move by 10-30% between studies (Sol: hold-review 365k and 333k, return-goods 306k and
393k), so ten runs cannot resolve a 5% effect, and the earlier 15.5% fall is itself only about
twice that noise. A smaller effect needs more runs or repeated baselines, not another single
comparison.

## Depot confirmation study, fixed before any run (2026-10-09)

The claim itself, at a size the noise above allows: both languages, the current toolchain and
programs (commit 109fd91), GPT-6.1-Sol (medium) and GPT-5.6-Luna (low), twenty runs per model
and language (80 sessions, 640 changes). Primary: Gizlang has fewer runs with a regression than
TypeScript, one-sided Fisher p below 0.05 over both models (40 runs per language). Secondary:
Gizlang's median input tokens per change relative to TypeScript's, per model. If the primary
fails, the claim is not shown by ROADMAP §1's rule.

Result (`20261009-093339` Sol, `20261009-093342` Luna): the claim is not shown. Runs with a
regression: Gizlang 3 of 40, TypeScript 2 of 40 (one-sided Fisher p = 0.82 for Gizlang fewer,
0.50 for TypeScript fewer); none with Sol, all in Luna's partial-pay and hold-review stages
(Gizlang 2 and 1, TypeScript 1 and 1). Median input tokens per change: Sol 257k against 171k
(+50%), Luna 196k against 155k (+26%). Changes failing their own acceptance tests: Sol 0 and
0 of 160, Luna 118 against 113 of 160. Agents on this benchmark regress about equally in both
languages; what Gizlang's checks catch is not what they break.


## One-shot protocol (RESEARCH.md H1), fixed before any run (2026-10-09)

Depot, GPT-6.1-Sol at medium effort, ten runs per language in each arm, both arms at the same
time. The one-shot arm (`--oneshot`) gives the program in `AGENT.md` and an `./apply` that
replaces whole declarations by name, then checks and tests in one call. Primary: in each
language, the one-shot arm's median input tokens per change at least 30% below the control's.

Result (`20261009-230514` control, `20261009-230516` one-shot): not shown. Median input tokens
per change: Gizlang 257k to 186k (-28%), TypeScript 179k to 148k (-18%). Uncached input did
not move (Gizlang 34k and 34k, TypeScript 25k and 25k): the saving is all re-read context,
which is cached and cheaper. Commands per change 7 to 5, tool calls 3 to 1 (Gizlang) and 2 to
1 (TypeScript), no regression and no acceptance failure in either arm. Gizlang over
TypeScript: 1.43 in the control, 1.25 one-shot. Reading less per turn helps, Gizlang more,
but the turns that remain carry the cost; the next lever is what each turn rereads (H2: the
guide and the program's size), not the number of tool calls.

## Reference size (RESEARCH.md H3), fixed before any run (2026-10-10)

Depot, Gizlang only, GPT-6.1-Sol at medium effort, ten runs in each arm, both arms at the
same time with the standard protocol. The control's `LANGUAGE.md` is docs/reference/language.md (8.0k
tokens); the treatment's (`--reference bench/compiler/agents/reference-compact.md`, since moved to `docs/reference/typescript.md`) is a 0.8k-token
digest of what a TypeScript programmer must do differently, every example in it compiled and
run. Primary: the treatment's median input tokens per change at least 15% below the
control's. Guard: no more changes with a regression or acceptance failure than the control
(the digest leaves things out; a saving that costs correctness is not one). Secondary:
commands and failed checks per change.

## Judging rule, added after H1's result

A study fixed in advance is judged twice. The hypothesis by its own criterion, as fixed. The
adoption by one rule for every study: Gizlang's median input tokens per change at least 15%
below the control's, measured in the same run (both arms at once, since identical studies
move 10-30% apart), with no more changes regressing or failing acceptance; a result within a
few points of the bar is rerun with twenty runs per arm. Cost is also reported as uncached
input plus a tenth of cached input, about what a cached token is billed. By this rule H1's
one-shot protocol (-28% tokens, about -13% cost, no regression) is adopted for agents that can
use it; its cost saving alone falls short of the bar.

Result of the reference-size study (`20261009-150756` control, `20261009-150758` digest): shown.
Median input tokens per change 257k to 198k (-23%, bar -15%), uncached input 33.1k to 28.3k
(-15%), cost as billed about 55k to 45k (-18%); no change regressed or failed acceptance in
either arm (0 of 80 each); checks run 144 against 130. Adopted: the digest is
`docs/reference/typescript.md`, the first thing an agent writing Gizlang reads, and LANGUAGE.md the
reference it looks things up in. For scale, TypeScript's control in the H1 study (another day)
took 179k: the gap that was 1.43x is about 1.1x with the digest.

## Depot rerun, the current toolchain (ROADMAP aim 2, H2), fixed before any run (2026-10-10)

Since the confirmation study the toolchain removed every failure class its failed checks
showed: spreading an element (`{ ...d.orders[i], ... }`, 17 failed checks) parses, code after
`assert(false)` is a warning, and importing a method (`import {Result, unwrap}`, 9) names the
line and says it is a method. Function and interface values exist, and agents read the digest
(`docs/reference/typescript.md`) first, now the harness's default. Setting as the confirmation study:
depot, both languages at once, GPT-6.1-Sol (medium) and GPT-5.6-Luna (low), twenty runs per
model and language (80 sessions, 640 changes), standard protocol.

- Primary 1 (ROADMAP §1's claim): Gizlang has fewer runs with a regression than TypeScript,
  one-sided Fisher p below 0.05 over both models (40 runs per language).
- Primary 2 (aim 2, cheaper edits): for each model, Gizlang's median input tokens per change at
  most 0.85 of TypeScript's in this run, with no more changes regressing or failing acceptance.
- Secondary: cost as billed (uncached input plus a tenth of cached), failed checks per change
  and their codes (what item 13's TypeScript forms address next), commands per change.

Result (`results/20261010-002517.json` Sol, `results/20261010-002520.json` Luna): **neither
primary holds.**

| | Gizlang | TypeScript | |
|---|---|---|---|
| Runs with a regression (both models, 40 each) | 5 (Sol 0, Luna 5) | 4 (Sol 0, Luna 4) | Primary 1: Gizlang not fewer |
| Median input tokens per change, Sol | 211,575 | 180,176 | Primary 2: 1.17×, over 0.85 |
| Median input tokens per change, Luna | 198,413 | 168,802 | Primary 2: 1.18×, over 0.85 |
| Changes regressing (Sol, Luna) | 0, 28 | 0, 21 | |
| Acceptance failures (Sol, Luna) | 0, 218 | 0, 219 | |
| Failed tool calls (Sol, Luna) | 18, 50 | 35, 53 | |

Gizlang's agents hit fewer failed checks and tests than TypeScript's yet read about 17% more.
What they read differs by the program (`depot.giz` 21.4 KB, `depot.ts` 20.0 KB) and the
digest (3.6 KB), both re-read every turn. That this explains the gap is a hypothesis: input
per turn has not been split by source. Luna's failed checks are mostly E_TYPE (26), then
E_MATCH (6), E_UNBOUND (4) and E_FIELD (3). The claim that Gizlang makes an agent's edits
cheaper is not shown on this suite. The next test must measure where the input goes before
any language change is made for it.

### Where the extra input came from (2026-10-10)

The harness now records each command's output size (`output_bytes`), each change's program
size (`program_bytes`) and, with `--keep DIR`, each run's final program. A Sol sample (5 runs
per language, `results/20261010-012221.json`) split the input carried per change. Reads of the
program carried 57.6k tokens per change in Gizlang and 39.3k in TypeScript; the digest carried
4.4k. Within a run the Gizlang program grew from 24 KB to 59 KB, while the reference solutions
grow from 22 KB to 36 KB. The TypeScript program grew from 20 KB to 28 KB, matching its
references (21 KB to 30 KB).
Three kept Gizlang programs held 23-27 added test functions; the TypeScript ones held none.

The cause was the setup, not the language. Gizlang's AGENT.md told agents to add tests to
`depot.giz`, which every later turn and change reads again. TypeScript's told them to write a
separate `tests.ts`. Both now keep tests in their own file (`tests.giz` importing
`./depot.giz`), and the two instructions differ only in names. The study above stands as run,
with this confound.

### Depot rerun with tests in their own file, fixed before any run (2026-10-10)

Same setting and judging rule as the rerun above (both languages at once, GPT-6.1-Sol medium
and GPT-5.6-Luna low, twenty runs per model and language). Primary 1: fewer runs with a
regression, one-sided Fisher p below 0.05 over both models. Primary 2: per model, Gizlang's
median input tokens per change at most 0.85 of TypeScript's, with no more changes regressing
or failing acceptance. Secondary: program growth per change against the references, and the
input carried by the digest.

Result (`results/20261010-015748.json` Sol, `results/20261010-015751.json` Luna): **neither
primary holds.** The tests confound is gone, and the gap remains.

| | Gizlang | TypeScript | |
|---|---|---|---|
| Runs with a regression (both models, 40 each) | 6 (Sol 0, Luna 6) | 5 (Sol 0, Luna 5) | Primary 1: Gizlang not fewer |
| Median input tokens per change, Sol | 221,916 | 181,400 | Primary 2: 1.22×, over 0.85 |
| Median input tokens per change, Luna | 195,240 | 170,692 | Primary 2: 1.14×, over 0.85 |
| Changes regressing (Sol, Luna) | 0, 31 | 0, 28 | |
| Acceptance failures (Sol, Luna) | 6 (one run), 212 | 0, 207 | |
| Program over a run (Sol, Luna, KB) | 22.5→33.5, 22.3→34.1 | 20.7→30.3, 20.6→30.4 | both as their references |
| Failed tool calls (Sol, Luna) | 20, 75 | 29, 66 | |

Programs now grow as their references do, so the earlier explanation is ruled out. What
remains is what each change reads. Sol's Gizlang agents read about 33 KB of program and digest
per change: the program and the 3.6 KB digest in one `cat`, plus 8.3 KB of partial re-reads.
TypeScript's read 25 KB. The starting program is 8% larger in Gizlang (22.3 KB against 20.6 KB).

Luna's 44 failed Gizlang checks are mostly TypeScript forms that Gizlang lacks:
- `x.kind === "case"` on a union, about 12, despite the hint to use `match` (admitted
  2026-10-10 as a checked case test; the depot program uses it where a match had one arm);
- `lines.splice(i, 1)` or `.remove(i)`, 8, since a Vec has no element removal and the error
  says only "type mismatch";
- `c ? a : b`, 2, an E_LEX;
- missing `match` arms for a new union case (E_MATCH, 6), which is the check doing its job.

Two conclusions follow. Neither the claim of fewer regressions nor that of cheaper edits is
shown on this suite. The next lever is reading volume: the same program in fewer bytes (ROADMAP
item 13's forms, admitted by this measurement), and an error that names the missing form
instead of "type mismatch".

## One context read (RESEARCH.md H6), fixed before any run (2026-10-10)

Sol's Gizlang agents read 33 KB per change in the rerun above, 8.3 KB of it re-reading parts of
the program found by `rg` and `sed -n`. `giz context FILE WORD...` prints, in one call, the
declarations whose name or code mentions the words, in full, and the first line of each
declaration they use or are used by (6 KB of depot's 21 KB for a request about holds).

The study uses depot and GPT-6.1-Sol at medium effort, with ten runs in each of three arms run
at the same time:
- Gizlang with the standard protocol;
- Gizlang with `./context` (`--context`, one line in AGENT.md);
- TypeScript with the standard protocol.

Tests are in their own file, written in the void form.

- **Primary:** the context arm's median input tokens per change are at least 15% below the
  Gizlang standard arm's.
- **Guard:** no more changes regress or fail acceptance.
- **Secondary:** the context arm against TypeScript, the program bytes read per change, and
  `./context` calls per change.

The tool is built from the compiler's declaration outline. TypeScript's tooling could build
the same thing, so a result shows a toolchain lever, not a language one.

Result (`results/20261010-032659-depot-giz.json`, `-depot-giz-context.json`, `-depot-ts.json`;
the three arms began in the same second and shared one file name, so each arm's last write
was kept by a watcher, and `run.giz` now puts the arm in the name). H6 is not supported:

| Median per change | Gizlang | Gizlang with `./context` | TypeScript |
|---|---|---|---|
| Input tokens | 224,135 | 231,150 (+3%) | 180,749 |
| Commands | 7 | 9 | 7 |
| Regressions, acceptance failures | 0, 0 | 0, 0 | 0, 0 |

The agents used the tool (159 calls, two per change) and no change read the whole program
with `cat`, against 35 of 80 in the standard arm. But they still searched with `rg` and read
the reference, so each change took two more commands, and every command re-sends the
conversation so far. Narrower reads did not pay for the extra turns. Gizlang stays at 1.24×
TypeScript's input tokens. For the first time in this suite no arm regressed or failed
acceptance (6 against 5 regressing runs before).

## Facts beside the code (RESEARCH.md H5), fixed before any run (2026-10-11)

In the tests-in-their-own-file rerun, 5 of Gizlang's 6 regressing Luna runs were one misread:
`partial-pay` ("other lines do not change") appended the amount due to every unpaid
statement line, breaking `testHiddenShipInvoices` from stage 4 on. The behaviour it broke was
stated only in a comment, which no check sees. `giz check` now also runs the program's test
file (`depot.test.giz`) for every test whose meaning changed (1afdb06), so a fact written as a
test fails the same call that checks types; TypeScript's `tsc` runs no tests.

- Arms: control (the standard protocol) and `--facts`, which gives both languages the same six
  facts (`depot/facts/`: the statement format, shipping a gold order, a credit hold and its
  release, reorder work, promotion cents, import errors and the stock report), taken from the
  program's comments with values unlike the hidden suite's. Gizlang's are `depot.test.giz`,
  run by `./check`; TypeScript's are `tests.ts`, run by `./test`. The guides differ only in
  which command runs them. Every fact holds through all eight reference changes in both
  languages, and the observed misread fails `testFactStatement` in both.
- Setting: depot, GPT-5.6-Luna at low effort (the model that regressed), twenty runs per
  language in each arm, all four started together.
- Primary: in the facts arm, fewer Gizlang runs with a regression than TypeScript runs (one-
  sided Fisher, p below 0.05), with Gizlang's median input tokens per change no more than
  1.1 times its control's.
- Secondary: regressing runs against each language's control; checks, tests and failed checks
  per change; acceptance failures.
