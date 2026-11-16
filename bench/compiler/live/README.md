# Live edit benchmarks

Edit-to-live time of `giz live` (`run.giz`). This README owns these results.

## Generation lifetime and memory

`bin/gizlang run --fast bench/compiler/live/lifetimes.giz native 256 REPORT` publishes 257 generations while a request
checks one table across task yields, joins, an OS thread and a parallel section. A call of generation 1 stays held
until halfway through the edits. The `jit` argument runs the same program on the LLVM engine. Each observed generation
reports process RSS. The optional report preserves the publication and reclamation log. Correct values and safe
retention are assertions. JIT runs of at least 128 edits also require the late RSS mean to exceed the early mean by
at most 8 MiB. At 256 edits, those windows are generations 192–256 and 64–127. This is a repeated-edit regression gate,
not an hours-long test.

The loader releases a generation after its table and escaped values release it. ORC uses SectionMemoryManager:
LLVM 18's default JITLink memory manager leaves mappings with no deallocation actions behind. Resource and borrow
tables grow with their used slots, so each short-lived thread World does not zero its full configured capacity.
`tests/tools/live-jit` also keeps old literals, vectors, closures and Ref layouts across 32 edits, releases them,
and requires at most eight loaded modules while definitions are added and deleted.

Linux x86-64 with LLVM 18.1.3, 2026-11-10, 256 edits per run:

| Run | Elapsed | Final RSS (bytes) | Warm RSS growth (bytes) | Peak loaded modules |
| --- | ---: | ---: | ---: | ---: |
| 1 | 151.528 s | 49,741,824 | 302,886 | 3 |
| 2 | 36.992 s | 42,602,496 | 99,802 | 3 |
| 3 | 38.008 s | 42,921,984 | -6,776 | 3 |

All three passed. The best of three was 36.992 s and 1,246,697 calls. The first run overlapped the test suites on
the shared host; these timings are not an isolated speed comparison. Before the linker and resource-table fixes,
the same 256-edit gate failed with 38,791,821 bytes of warm RSS growth, even with only three loaded modules.

## The real Todo app

`bin/gizlang bench/compiler/live/todo.giz 3` starts `bin/gizlang live examples/apps/todo/app.ts` with an in-memory database and a
free port, edits the real `examples/apps/todo/pages/index.ghtml`, waits for the first HTTP response containing each new
heading, and restores the original bytes. Run it alone: another Todo host would compile these same edits too. The
benchmark refuses a concurrent edit of the page. It waits for background optimization between samples, outside the
timed save-to-response span. The reported startup includes optimization and is not time to the first listening socket.

Record with `bin/gizlang profile run --repeat 3 -- bin/gizlang bench/compiler/live/todo.giz 1`. Use `explain` and `query` with
`--target 'span:live generation'` or `--target 'span:live compiler input'`. The benchmark's `todo save to response`
span measures the observer; its sleep samples are HTTP polling, not a sleep in the compiler. An optional second
argument selects a built CLI for an alternating A/B without changing the checkout. It also selects that CLI's GHTML
cache identity; mixing an old generator with a new cache is not a valid comparison.

On 2026-11-09, Linux x86_64, 16 CPUs, an alternating three-run comparison measured:

| Saved heading to first new HTTP response | Before | After |
| --- | --- | --- |
| Best of 3 | 640 ms | 548 ms |
| Median of 3 | 683 ms | 549 ms |
| All 3 samples | 640, 683, 742 ms | 814, 549, 548 ms |

These are profiled runs on a shared machine, not an idle-host latency guarantee. The session-wide `compare` includes
startup and optimization; its interval includes zero and does not establish a statistically significant total-run
speedup. Record more isolated samples before making a percentile claim. Live hosts and workers stopped by the harness
can lack end records; inspect the profiler's quality warnings rather than treating the whole session as complete.

The changes remove two causes, without bypassing checks:

- The compiler's private input no longer publishes a new durable tree for each edit. Recorded cold input preparation
  reached 420-534 ms, including `syncfs` and directory syncs; the private input took 18-25 ms in the corresponding smoke
  runs, and 23-25 ms in the final warm runs. Ordinary immutable inputs retain durable publication.
- A page revision is a function body instead of a changing module constant. A recorded resident edit changed from
  157 ms with a whole-check fallback to 30 ms with `resident incremental=1`. The content hash is still computed from
  the complete page, so stale forms still fail their revision check.

Remaining warm costs in the final runs were about 90-102 ms preparation, 149-150 ms compiler input/edit/emit combined,
and 255-273 ms object compilation and linking. Publication took 1 ms. Thus removing watcher delay alone cannot reach
50 ms. The next measured questions are library-tree validation on each edit, the approximately 100 ms resident IR
emit, and why an edit still compiles base/data code and links a complete shared object. A replacement must preserve
generation pinning, state migration, stale-form admission and old-code service after a failed edit. No sub-50-ms result
is established here.

A separate browser check kept the Todo tab open and observed its heading with `MutationObserver`. One unprofiled
save reached HTTP in 828 ms and the browser in 834 ms; restoring the source restored the open page too. Its preparation
phase was 399 ms on the shared host, so this is evidence of automatic browser propagation, not an idle-host median.

Separately, `bin/gizlang profile run --repeat 3 --until listening -- env DATABASE_URL=:memory: PORT=0 bin/gizlang live
examples/apps/todo/app.ts` measured time to the first listening socket: 2920, 1328 and 1320 ms. These are `readyNs`, not the
session's wall time, which includes the recorder's shutdown. Warm startup was about 1.32 s; a missing toolchain or
library cache is a separate build cost.

## Builds of one edit

- The unoptimized build is compiled in units, keyed by their sources and the interface of the
  program. The compiler emits only the units whose keys are not compiled yet (`compiler/units.giz`,
  `tests/tools/units/run.giz`).

| Program size | Edit to one function body |
| --- | --- |
| 40,000 lines, generated | 0.3-0.45 s (was 4.4 s) |
| 100,000 lines (the limit is 16 MB of source) | 0.8-1.0 s: the compiler 0.46 s (check 0.21 s, then the entries and helpers of the base unit and the one changed unit), the compile of that unit 0.11 s, and the link 0.12 s |

- An edit to a type or constant still builds every unit again.
- A signature edit builds again the units of the function and its callers. In that program this is
  2 of 64 units, but the one caller is a `main` of 12,500 lines, so it is still 4.9 s.
- Named state (`gizlang/live`) survives generations, and migrates field by field when its type
  changes. Cell keys include type and field names, so code in flight never receives a value of a changed type.
- Publication under load is measured. `tests/tools/live/run.giz` publishes generations while `main`
  makes calls continuously. Every call runs in one generation, with no failures. Before, a call
  mixed generations: its callees changed during the call.


## Measurements of the path to 50 ms

Measurements:

| Date and condition | Result | Finding |
| --- | --- | --- |
| After the token-compare speedup, 100k lines | The compiler 0.36 s for a one-body edit (a check 0.18 s). The link of the 66 unit objects of the generation 0.17 s, the same in process (an ORC JITLink prototype) as with `clang -shared`. `bin/gizlang` now links with lld when it is installed: 0.075 s. | In-process O2 code generation is slower than `clang -O0`. 50 ms needs an incremental front end, and generations that link only their changed units into the running process. That needs cross-unit calls through a table for each generation, not direct calls. Today, direct calls keep a call in one generation. |
| 2026-10-09, 100k lines | 0.41-0.44 s for each generation (was 0.52 s): the compiler 0.22 s, link 0.07 s, split 0.04 s | ThinLTO restored the inlining that the parallel build in parts had lost (-33% instructions), with ASCII paths in the lexer. Parse, check and emit are each approximately one third of the compiler, all over the whole program. The step that stays is the incremental front end. |
| 2026-10-11, end to end (`bench/compiler/live/run.giz`: from the write of the file to the publication of the generation by the running host, 100k lines, one body edited, its caller a function of 12,500 lines) | p50 6.6 s, of which emit was 5.7 s | A live generation found the `@was` names of each function by a scan of every declaration, three times for each function. Found one time for each generation, the p50 is 1.23 s: emit 0.35 s, tests 0.02 s, link 0.5 s, and approximately 0.35 s of snapshot, change detection and publication. The host now logs the emit, test and link times of each generation. |
| Same | p50 0.95 s | The host found the cell of each function by a walk of a list of all of them (0.3 s for each generation). A hash table replaced it. |
| Same, under load | 0.79-0.86 s: emit 0.21 s of CPU, link 0.2-0.3 s, and approximately 0.2 s of change detection, build start and snapshot copy | The unit store is pruned daily, not at each link. Two more quadratic costs in the compiler are removed (scratch of meaning hashes, hash of the name index). The host loads and links a generation in 3 ms. A body edit does not change the base and data units, so they are cached. The link time is the write, split and hash of their 10 MB again, and the compile of the edited unit. |
| Same, load 10 | p50 0.58 s (emit 0.28 s, link 0.19 s, prepare and tests 0.05 s) | The builder now wakes on a change event (inotify on the folders of the sources that it built), not on a 100 ms poll. |
| 2026-10-11, callgrind, the hinted emit | Front end 62% of the emit (lex 12%, parse 24%, check 26%), emit 29% with the bodies of cached units already skipped. Link: split 0.07 s, lld 0.07 s for all 66 objects, shell 0.05 s. | A link of only the changed unit saves little. The next step is the resident front end: the builder keeps the checked arena. A body-only edit (same declarations, signatures and effects, which the keys of units.giz already tell) appends the tokens and nodes of the new body, and checks that function alone again. All other edits, or a changed effect row, fall back to the full compile. It waits until `compiler/checker.giz` is quiet (Task.fill landed 2026-10-11). |
| 2026-10-11, 12,500 lines (a large app), load 10 | p50 203 ms to 108 ms (prepare 5 ms, emit 28 ms, tests 5 ms, link 46 ms) | At this size the link was the larger part, and its fixed costs went first: one touch for the cached units, the compiler and runtime ids used again under GIZLANG_CHECKED, and the host lists only the units that it linked. The rest is the start of the CLI and the change event of the host. |
| 2026-10-11, 100k lines, load 9-10 | IR 10 MB to 2.9 MB, split 70 to 13 ms, p50 605 to 436 ms (emit 210-240 ms, link 170-240 ms) | A body edit still emitted, split and hashed 10 MB: the live link registered every function (6.3 MB), and the cell, key and frame names of every function (4.9 MB). A body edit changes none of them. Now each unit holds the names and cells of its functions and links them itself (`gizlang_live_link_N`, which base calls). Thus a compiled unit emits none of it. Up to 256 units (was 64) make the one compiled unit approximately 50 functions. What stays of the link is lld, which writes all 28 MB of the generation (approximately 110 ms), and the compile of the changed unit. To load only the changed unit into the running host is the step after the resident front end. |
| Profiled again (callgrind, the body edit) | Front end 79% of the compile (parse 26%, check 27%, lex 15%), `prepareUnits` 8%, emit the rest | The resident front end cannot append a new body to the kept arena. Unit keys, meaning hashes, `@was` lookups and diagnostics read a declaration as one contiguous token range of one source buffer. First it needs declarations addressed by their own token ranges. That is the larger change. |
| 2026-10-11, the size of an app (`bench/compiler/live/run.giz 100`, 800 lines, load 3.8) | Emit 6 ms of a 69-74 ms edit, link 34-40 ms, of which the driver of clang alone is 15 ms | At this size the front end is not the cost. A link with the command that the driver runs (`clang -###`, cached) made the p50 57-67 ms. What stays is lld (10-13 ms), the compile of the unit, the 15 ms quiet wait that keeps one deploy as one generation, and the start of the CLI. |
| Same, load 12-23, 30 edits each, alternated with the shell | Link p50 39 to 20 ms, edit p50 68 to 53 ms (p25 59 to 50) | The `bin/gizlang _shared` of one generation ran approximately 63 programs (sha256sum, cut, cat, grep, stat for keys and the cached clang answers), 1-2 ms each and more under load. That step now belongs to the CLI (`tools/cli/units.giz`: split, keys and hashes in process, the link command read one time by `live-build`). |
| 2026-10-22, 100k lines, a build host at load 5-7, 5 edits each | Edit p50: body 1024 to 716 ms, signature 1090 to 902 ms, new function 1100 to 727 ms. Link 464 to 95-108 ms. | A live link fetched each edited unit from the build store (ssh) and sent it back (a cp, because the hard link crossed file systems): 400 ms for units that no other host has. A live build now uses the store only for more than four rounds of the cores (a first generation). In the compiler, three passes were quadratic in the size of the program: one insertion per root in the unit spans, the meaning of each name use resolved again over the 250 modules that declare it, and a scan to the end of the block for each `const x = f()` that compared three spellings per token. What stays is the front end over the whole program (about 0.4 s); the resident front end is the next step. |
