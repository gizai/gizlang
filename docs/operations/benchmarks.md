---
description: Measured performance of Gizlang, GizWeb, GizDB and its AI inference against the tools developers use today, with the date, the machine and the method of each result, and how Gizlang is measured and made fast.
---
# Benchmarks

Gizlang code must be faster than Rust where this costs no safety. Overflow, bounds and stack checks stay. Bun is the
minimum, and nginx is the reference for serving.

This page gives the published results, how to measure them again, how to measure a change, and the rules that the
measurements taught. Each result number has one owner: a row of the published file of its suite,
`bench/results/AREA/SUITE.json`. The site, the roadmap, the bench READMEs and other documents read it or link to it,
and do not copy it.

## How to read the results

The `:::bench` block under each heading draws the rows of its suite. `giz bench show SUITE` prints the same rows.

- **Who measured.** We did, on our own hardware. These are not official leaderboard submissions. A result that
  projects onto a public board says so.
- **Which build.** A row that `record` wrote names the gizlang commit of the programs it measured, a commit on the
  main branch built with no change, so anyone can build it again. A `migrated` row names none.
- **Machine.** Each row names its machine. A shared host gives a noisy number: read a difference of less than 15%
  as equal.
- **Where a number comes from.** A `run` row was measured by its suite. A `migrated` row was copied by hand from a
  README or our earlier page before its suite existed, and the suite has not recorded it again yet; the site marks it.
- **What we do not show.** Results on commercial databases whose licenses forbid publication.

## Toolchain

:::bench{suite="tools/firstrun"}
:::

## Web: a whole app against Next.js and Rust + React

Two identical apps, each written on GizWeb and on the comparison stack. The pages, actions,
session token and data are the same.

:::bench{suite="web/app"}
:::

:::bench{suite="web/todos"}
:::

## HTTP server

:::bench{suite="web/httparena"}
:::

:::bench{suite="web/http"}
:::

## GizDB: analytics

GizDB is also a transactional PostgreSQL-protocol server, a Redis server and an embedded engine. Its analytics are
compared with DuckDB 1.5.6 on the same host, the same CPUs and the same rows (`tools/duckdb.giz` pins the release).
The value is GizDB's time over DuckDB's, the geometric mean over the queries DuckDB takes 1 ms or more for, hot,
self-measured:

| Suite | GizDB over DuckDB |
| --- | ---: |
| ClickBench, 10M rows, 43 queries | {{bench.db-clickbench.10m-geomean.gizdb}} |
| SSB SF10, 13 queries | {{bench.db-ssb.sf10-geomean.gizdb}} |
| TPC-H SF10, 22 queries | {{bench.db-tpch.sf10-geomean.gizdb}} |

Each value is the best of 3 rounds. The note of each row gives a second best of 3 rounds on the same host: the
spread. Some single queries are still slower than DuckDB, and each table lists them. The TPC-H SF1 rows also run
PostgreSQL 16. `bench/db/README.md` gives the method and how to run them again.

:::bench{suite="db/clickbench"}
:::

:::bench{suite="db/ssb"}
:::

:::bench{suite="db/tpch"}
:::

:::bench{suite="db/olap"}
:::

## GizDB: transactions and durability

pgbench has no venue that publishes results, so its rows are self-measured.

:::bench{suite="db/pgbench"}
:::

:::bench{suite="db/reliability"}
:::

## GizDB: Redis protocol

:::bench{suite="db/kv"}
:::

## Live updates

:::bench{suite="compiler/live"}
:::

## Language

:::bench{suite="compiler/langarena"}
:::

:::bench{suite="runtime/tasks"}
:::

:::bench{suite="compiler/js"}
:::

## AI inference

:::bench{suite="ai/llm"}
:::

:::bench{suite="ai/serving"}
:::

:::bench{suite="ai/diffusion"}
:::

## Agents

The agent harness of Gizlang (`gizai/agent`) against Codex CLI, on the same model (gpt-6-luna), the same 89 tasks of
Terminal-Bench 2.1 and the same containers and time limits. Each table gives the reasoning effort. The token counts
are the ones the runs counted; the cost prices them at gpt-6-luna's list price. The rows are read from the results of
those runs on a Docker host: `giz bench run agent/terminal` reads them and does not start them.
[Agents](../guides/agent.md) is the guide to the harness.

:::bench{suite="agent/terminal"}
:::

## Open gaps

We list what is slower, too: a row where another subject has the better value stays in its table.
In the [Redis protocol](#gizdb-redis-protocol) table, GizDB is behind Redis on SET with no persistence and with a
sync every second, on pipelined SET and on GET with a sync every second, on the server CPU for each SET, and on
memory. It is ahead on a SET synced before each answer, and on restart. In the [analytics](#gizdb-analytics) tables,
some queries are slower than DuckDB.
The [roadmap](https://gizstack.com/roadmap) has the work on each one.

## Published results

A benchmark suite is `bench/AREA/NAME/suite.giz`, a program that ends in `Bench.main` (`gizlang/bench`). It names its
items, subjects (Gizlang and what it is compared with), groups (one table each, with its method) and goals.

```sh
giz bench list                          # the suites and their published files
giz bench run SUITE [--size quick]      # measure; print beside the published values (SUITE/ITEM: one row)
giz bench compare SUITE/ITEM            # one row beside its published value
giz bench record SUITE [ITEM...]        # a full run, merged into the published file (a checkout only)
```

- **Measure it yourself.** [Install the toolchain](../quickstart.md) to run the suites that come with it. `--size
  quick` gives a small input and `--size full` the largest; the default is `std`. A suite that is not in your install
  runs from a checkout of gizlang: `bin/giz bench run SUITE`. A row that a run cannot measure says why.
- **What a suite needs.** Most suites need only the toolchain. The others name the tools, data or hardware they
  need: the GizDB suites the data and server that `bin/giz bench/db/data.giz all` makes (`bench/db/README.md`), the
  agent rows the results of Terminal-Bench 2.1 runs on a Docker host (`bench/agent/terminal/README.md`).
- **Record.** `record` merges a lines file only: a head (the commit the measured programs were built from, whether
  its tree was clean, the machine, the day), then the suite's `bench` lines. A suite run in a checkout writes the file
  under `build/bench`; a benchmark host writes it and the checkout records it with `GIZLANG_BENCH_REPORTED=FILE`.
  `record` refuses a file whose commit is not on origin/main or whose tree had changes. It writes
  `bench/results/AREA/SUITE.json`, with the date, machine, build and size of each row.
- **Showing a number.** gizstack.com shows the files only through `:::bench{suite=...}`, `:::stats{items="SUITE/ITEM
  ..."}`, `:::goals{suites=...}` and the value `bench.SUITE.ITEM.SUBJECT` in double braces in prose
  (`stack/site/bench.giz`; `/` in a suite id becomes `-`). `tests/stack/site/bench.test.giz` fails when a page or doc
  writes a published value of three or more digits by hand.
- **Releases.** A release ships each suite that imports only `gizlang/` modules and its own folder, with the
  published files, under `share/gizlang/bench` and `share/gizlang/results` (`tools/cli/bench.giz` pack), so a user
  measures again with no product source. A suite that imports a product source stays in the checkout, and its tables
  say so.
- **READMEs.** A bench README holds the method and dated analyses. It does not repeat a published number.

## Measurement

### Instructions for each unit of work

Instructions under callgrind are the stable measure on a shared machine. For a request, use:

```sh
bin/giz bench/web/http/run.giz instructions PORT COMMAND...
```

Measure the margin, never a total over a short run. Make two runs of different lengths and
subtract them, so that the startup cost is not divided among the requests. A total once gave
nginx 6,974 instructions for each request. The real cost is 596.

### CPU time for each unit

Read user and system time from `/proc/PID/stat` on one pinned worker. This shows where time
goes when the instruction counts agree. For example, nginx uses approximately 330 ns of user
time for each request, and Gizlang uses 650 ns. Both use 1 to 3 µs in the kernel.

Wall-clock rates only confirm this measure. Take the best of several runs, alternated with
the rival at the same time, on pinned and separate CPUs. The load generator must not be the
bottleneck (`bench/web/lib/load.c`, epoll).

### System calls for each unit

Use `strace -c`. A keep-alive request costs one read and one write, as in nginx. Kernel time
is noise for the language. Extra calls are not noise.

### Profile by owner

`tools/perf/profile.giz` is the profiler. Every Gizlang executable, programs and the compiler alike, samples itself
when `GIZLANG_PROFILE` names a file (`runtime/profile.c`); no perf, no special build. One command is many processes
(the CLI, the compiler, the tests it starts), so the tool runs the command with `GIZLANG_PROFILE=DIR/%p` and reads all
the files of DIR as one profile. A child forked without exec writes its own file too.

It is a wall-clock profile. A sampler thread looks at every thread about 1000 times a second:

- A running thread is sampled with its stack, and each sample is the CPU that thread spent since its previous sample.
  The tables are in CPU ms and sum to the process's CPU time however many threads run: 12 busy threads measured
  3.74 s against the kernel's 3.78 s, at about 5% overhead.
- A blocked thread is a wait. The sampler records what the thread waits for (a child process, a pipe, a lock, the event
  loop, the disk, a socket, or a CPU when it is runnable) and the stack it waits in. A wait shorter than 10 ms is not
  counted. When the wall time is far above the CPU time, the waits show why. For example, a build that waits on
  clang shows as `child process` in the function that started clang.

```sh
bin/giz tools/perf/profile.giz -- bin/giz check --json desk/data.giz     # run, then report every process
bin/giz tools/perf/profile.giz --focus resultUses /tmp/gizlang-profile-X  # one function: its callers and callees
bin/giz tools/perf/profile.giz --baseline BEFORE AFTER                    # CPU ms of each function, largest change first
bin/giz tools/perf/profile.giz --wall AFTER                               # every table in wall ms, waits included
bin/giz tools/perf/profile.giz --folded /tmp/stacks AFTER                 # folded stacks for speedscope or flamegraph.pl
bin/giz tools/perf/profile.giz --timeline 20 AFTER                        # busy and waiting threads by 20 ms of wall time
bin/giz tools/perf/profile.giz --until listening -- bin/giz desk/main.giz  # a server's start: stops it at its ready line
```

The report's first line gives the CPU ms, the wall time and the time spent off the CPU. Then it lists:

- the CPU of each program;
- each function by inclusive and self share;
- the waits, by what was waited for and the function that waited.

Threads that never ran, such as parked pool workers, are collapsed into one line.

`--wall` puts each wait on top of its stack as `wait: WHAT`. Then `--focus`, `--folded` and `--baseline` measure wall
time instead of CPU time.

A sample's stack is the frame-pointer chain from the interrupted pc, read with `process_vm_readv` so that a broken
chain ends the walk instead of the process. Gizlang code keeps frame pointers, so this needs no unwinder and works in
a static program on the Gizlang C library. A C function built without frame pointers is missing from its stacks, and
its caller shows in its place.

`--until TEXT` profiles a program that does not exit, such as a server. It runs the command, stops it and every
process that it started at the first output line that holds TEXT, and prints the time to that line.

Generated symbols are named from the binary's own `gizlang_framex<H>` strings (`tools/perf/names.giz`), which also
names `perf report` text on a host where perf is allowed.
For a freestanding guest whose perf report contains hexadecimal PCs, pipe it through
`bin/giz tools/perf/names.giz --addresses PATH/TO/gizos.elf`. The same symbol index serves native profiles and these
reports. Only PCs in the ELF's executable load segments are named; guest user addresses are never charged to the
kernel's nearest lower symbol. This names collected samples; it does not add kernel stacks to the runtime sampler.

Limits:

- It does not see the CPU inside programs that are not Gizlang, such as clang or the linker. Their time shows as the
  `child process` wait of the Gizlang thread that runs them.
- It cannot attach to a process that is already running. Start the process with `GIZLANG_PROFILE` set.
- It does not show kernel stacks.
- Malformed files and profiles with no samples or waits fail the report. An empty capture is not evidence of zero CPU.
  On a guest, check its `/proc/self/task` support before interpreting a runtime profile.

1. Find the self cost of each function.
2. Find the callers of the top entries (`--focus`).
3. Fix the largest owner first, then compare with `--baseline`.
4. If a change does not decrease the count, revert it, however probable it seems. Examples:
   an `nsw` hint that LLVM had already inferred, and a direct read whose data was present for
   0.1% of the time.
5. When `--timeline` shows the same function on many threads at once, each thread makes its own copy of one result.
   Make it once and share it. For example, each of 16 serving threads made the same GizWeb page shell (web/app.giz
   listenWith).

For VM samples, capture its JIT addresses with the samples from the same process:

```sh
GIZLANG_PROFILE=/tmp/vm.samples /path/to/vm --jit-trace program.py 2>/tmp/vm.trace
bin/giz tools/perf/profile.giz --jit-trace /tmp/vm.trace /tmp/vm.samples
```

`bench/vm/run.giz` compares the programs of `bench/vm` against Node, Bun, Python and PyPy.
`BASELINE=/path/to/before VM=/path/to/after` adds the old VM to each interleaved round.
Its time is shown as `baseline`; the reference ratio still uses only the reference engines.
`BUN` and `PYPY` name their executable paths. Every timed run must match the expected output.

### A release build for an A/B

An A/B of one change needs the release program, not a whole release. `bin/giz build --release` gives it in minutes:
-O2, the static runtime on `runtime/libc` (every Linux build links it), and the units in `$GIZLANG_CACHE` reused, so only
the changed parts compile. A database also needs its kernels. Without them every query runs on the interpreter, so
the build measures the wrong thing. `--warmup` runs the warm-up against the server and links the kernel units it meets,
as the release does (`tools/distribution/builder.giz` warmedUnits):

```sh
bin/giz build --release --warmup "bin/giz bench/db/engine/warm.giz 47610" db/pg/main.giz -o build/gizdb-ab \
    -- serve --port 47610 --bind 127.0.0.1 --dir build/warm-db
```

- Build the base and the change in the one checkout, each with its own `-o`. For the base, write the old file back
  (`git show REV^:PATH > PATH`) and restore it after.
- Check that the kernels run before you compare: `pg_stat_gizdb.kernel_units_linked` is above 0 and `kernel_misses`
  stays 0 over the measured queries ([DATABASE](../internals/database.md)).
- Set `GIZLANG_CLI` to the checkout's `bin/giz` while it serves, so that a shape the warm-up did not meet compiles
  rather than runs on the interpreter.
- Build the whole release only for the final number.

## Rules

Each rule removed measured work from the HTTP path: from 23,200 instructions for each request to
8,776 (2026-10-22, `bench/web/http/run.giz instructions`, one worker). On one core, nginx uses
6,709 user instructions and the kernel 30,253; Gizlang serves 2.5 to 4% more requests (bench/web/http
README). Each rule applies to all code that moves data.

1. **Copy one time.** Data goes from the kernel into the bytes of the program in one copy.
   Parse in place and keep positions. Cut a string only for a value that the caller receives
   (a method, a target, a header name and value). Transform in place when the source is yours
   (header names are changed to lower case in the read buffer). Compare in place (the HTTP
   version is checked in the buffer, never cut).
2. **No work for the absent case.** Use one scan for a set of bytes (`bytes.indexOfAny`), not
   one scan for each byte. Equality compares the length before it reads bytes. Trimming is a
   walk of an index, not a new string.
3. **Try the common case first, and measure it.** A write goes directly to the socket
   (`uv_try_write`). Only a remainder goes into the queue. Thus nearly every response needs no
   copy, operation or task switch. Keep a fast path only when its measured hit rate is high.
4. **Do not wrap hot results.** `Result<Option<T>>` makes and drops two layers for each call.
   When a type has a value that cannot occur (an empty start line, an empty method), use that
   value as the "nothing here" answer.
5. **Allocate rarely, and from size classes.** Runtime and program buffers come from size
   classes with free lists for each thread (`runtime/memory.c`). The capacity of a buffer is
   its whole class, so appends fill it in place before it grows. A connection uses its read
   buffer again. A response is built in one buffer and written one time. A thread gives back its
   memory before it waits (`gizlang_memory_idle`): the blocks other threads freed for it, its
   empty pages, and glibc's freed large blocks. Before, a KV server held 212 MB of pages for 19 MB
   of blocks.
6. **Borrow by default.** A read of a value takes no reference. A binding of a place borrows
   when nothing writes the place while the binding lives. Only consumers (a stored field, an
   element, a returned value) take a reference.
7. **Tell the optimizer what the language guarantees,** and do not check it again.
   - The status is clear on entry, and no other pointer reaches it (`llvm.assume`, `noalias`).
     Thus status checks on paths without calls fold away.
   - A function outside every call cycle does not check the stack, because recursion always
     goes through a function that does (7% of a request). A function on a cycle compares the
     address of its frame with the floor of the stack. It does not store a counter on entry
     and restore it on each exit (fib is 22% faster).
   - Failure branches are marked unlikely (`llvm.expect`). Without the mark, each check halved
     the estimated frequency of the code after it. After a few checks, small calls looked cold
     and were not inlined. With the mark, gzip used 17% fewer instructions.
   - After its overflow check, the result of an operation is `add nsw` (`nuw` for unsigned),
     not the field of the intrinsic. Thus ranges flow through it, and the bound of a contract
     removes the index checks that it implies.
8. **Build constants one time.** A Vec literal of constants is an immortal global, as a
   string literal is. Common methods and header names are interned. Thus tables and defaults
   cost nothing for each call, and they compare by address.
9. **Let the optimizer see everything.** A process is one module whose functions are
   internal. Thus small functions and functions with one call are inlined. A runtime operation
   is divided into a small inline common case and an out-of-line remainder (`concat`: owned,
   with space, not an alias; `push`: owned, with space. This decreased the fill of a table
   from 28 instructions for each element).
10. **Use the width of the hardware.** Byte scans compare 16 bytes at a time (SSE2). They never
    read past the end: the last bytes go through a block of zeros. A check that runs on every
    call (thread ownership) is a comparison of an address, not a library call.
11. **Keep the event loop quiet.** A socket stays registered between reads. `TCP_NODELAY` is
    set. Workers share a port with `SO_REUSEPORT` (`GIZLANG_WORKERS`). The backlog is `SOMAXCONN`.
12. **Make the work as large as the input.** A table for each call is as large as the input
    needs, not the maximum of the format. Deflate cleared 512 KB of hash tables for a 2 KB
    response and was ten times slower. Append in order what is indexed by position. Do not
    fill it first.
13. **Serialize typed values field by field.** Data read at startup becomes records. A
    response appends the bytes of each field (`writeString`, `writeNumber`, integers as digits).
    It does not build and walk a generic tree for each request (HttpArena JSON: 6.4 times
    faster). Integers are written with division by the constant 10 (a multiplication), lowest
    digit first. A byte loop checks a short string for escapes: a C set scan built its table
    for each call.
14. **Pay for ownership only when it is shared** (LangArena). The release on each drop and the
    uniqueness check before each element write are inlined (count 1: nothing to do). Free of a
    last reference and copy of a shared buffer are out-of-line calls (`Calculator` 4 times
    faster, NeuralNet 22% fewer instructions). A call to a function that cannot fail (no
    `fail`, `io` or `console` effect, outside every call cycle) has no status check after it.
    A `mut` parameter is `noalias`, so its fields stay in registers across stores.
15. **Keep small blocks together.** Blocks of a maximum of 1 KiB come from 64 KiB pages of one
    size class, each with its own free list (the sharding of mimalloc). When blocks came from
    one list in free order, a tree built after many unrelated frees was 2 to 4 times slower.
16. **Hash one word at a time, and look up one time.** Strings and bytes hash eight bytes for
    each multiplication (the folded 128-bit product of wyhash, `mulHigh`). A hash of one byte
    at a time waits on its multiplication. `Map.merge` updates or inserts in one probe (the
    `entry` of Rust). When the table grows, only the slot array is built again (word counts
    23%, n-grams 55% fewer instructions).
17. **Use threads for independent work.** `Task.parallel(n, body)` runs on a pool of process
    threads, one for each CPU. The body can only compute and fail. What it captures is marked
    shared (the multi-threaded marking of Lean 4: counts become atomic one time, and the walk
    visits only what is not shared yet).
    - 200 parallel queries over a captured Vec of one million rows take 3 ms, not 542 ms for
      a freeze and thaw on each call.
    - Matmul at n=600 takes approximately the same time on 1 thread, and less on 4 and 16
      threads (80-103 ms and 63-77 ms, before 149-184 ms and 79-86 ms).
    - Matmul on 1, 4, 8 and 16 threads: 3.1, 1.0, 0.53 and 0.43 s.
    - The cost is contention on buffers that every thread copies. 64 bodies that each push
      500,000 references to the same 64 strings take 1.1 s. With frozen counts, LLVM removes
      the counting (19 ms).
18. **Lay out values as tightly as Rust.** The cases of a union share storage. An AST node of
    four cases went from 88 to 40 bytes. Before, a tree walk missed the last-level cache 300
    times as often as Rust (Calculator 2.0 s to 0.7 s). Dup and drop examine only the active
    case. A record of more than six words passes by pointer, as `&T`. A local or element passes
    where it is. A pattern binding of a place that is not written borrows its field.
19. **Copy shared buffers one time, outside the loop.** A `p.f[i] = x` in a loop checks the
    uniqueness of `p.f` before the loop, when nothing in the loop can share `p.f`. An
    out-of-line call copies a shared buffer and returns the new one. A page whose blocks are
    all free starts again at its beginning. Thus a phase that frees everything uses memory
    again in address order (Calculator after a graph phase: 1.77 s to 0.67 s).
20. **Use eight bytes for each step where the format allows it.** Decimal digits convert
    eight at a time (SWAR, as in fast_float). The end of a JSON string is found eight bytes at
    a time. `readU64LE` is one check and one load. A length is known to be non-negative, so
    contracts on it fold index checks. Sorting keeps existing runs (natural merge sort) and
    merges without branches. Base64 uses AVX2 when it is available (Muła-Lemire), and is faster
    than the Rust crate. A Gizlang version took 33/38 ms for 30 MB against 9/7 ms, so base64
    went back to C (the rule: within 1.3 times). The base64 entry of `bench/compiler/perf` tracks the
    scalar gap (2.2 times C). Refer to [RUNTIME](../internals/runtime.md#base64-in-c).

### Rules for new code

- A library function on a hot path states its cost: what it allocates and what it copies.
- Inside a function, prefer positions and borrowed views. Make owned values at its edge.
- Before you add a cache, a fast path or a special case, measure what it saves on the
  benchmark that owns it. Put the measurement in the commit message.

## Benchmark rules

These rules apply to every folder in `bench/`. The owner team of a folder applies them to its
folder.

| Folder | Owner |
| --- | --- |
| `bench/db`, `bench/db/kv` | database |
| `bench/fs` | fs |
| `bench/web`, `bench/web/http`, `bench/web/httparena` | web |
| `bench/stack/builder` | GizStack |
| `bench/compiler/agents`, `bench/compiler/regressions`, `bench/compiler/langarena`, `bench/sdk/hot`, `bench/compiler/perf`, `bench/runtime/tasks`, `bench/compiler/live` | language |

1. **Keep what a result cites.** Keep a benchmark when `bench/AREA/README.md` or a document
   cites its result. Also keep its comparison sources in other languages (C, Rust, TypeScript,
   Go, Java, Next.js, Svelte, Solid) and the command that reproduces the result.
2. **Remove the rest.** Remove a benchmark that no result cites, a benchmark that does the same
   work as another, a copy of library code, a description of a file that does not exist (for
   example `run.py`), and an old result. Before you remove a benchmark, make sure that the
   results file or the README keeps the results that it gave.
3. **One harness.** Tests and benchmarks use one harness module for processes, ports, scratch
   folders and resource readings. Find descendant processes in one way (through `/proc`), not
   with `ps` or `pgrep`.
4. **No imports between `tests/` and `bench/`.** Neither imports the other. A fixture that both
   use belongs to one owner module: the package under test, or a fixture module that both
   import.
5. **Every benchmark builds in the tests.** `tests/bench/run.giz` checks that each benchmark
   program builds, so that a benchmark cannot go stale without a failed test.
6. **One comparison per answer format.** Gizlang code compares answers. A program in another
   language is not kept: a Gizlang client speaks the other system's protocol (for example
   `tests/db/oracle/golden.giz`, which collects answers from Oracle over TNS).
