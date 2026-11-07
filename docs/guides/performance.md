---
description: "Measure where a Gizlang program spends its time and memory, and improve it: giz profile, phases, memory owners, A/B builds and the rules that past gains came from."
---
# Measure and improve performance

This guide shows how to find where a program's time and memory go and how to make it faster and smaller. One tool
answers both questions for every Gizlang program, the compiler included: `giz profile`. It needs no perf, no
valgrind and no special build. Published numbers and how to reproduce them are in [Benchmarks](../operations/benchmarks.md).

## The method

1. **State the question.** "Why does a page load take 4 s?" is a question. "Make it faster" is not.
2. **Profile once, small.** Run the smallest input that shows the cost, for a few seconds.
3. **Fix the largest owner.** Change the function or the owner with the largest share. A small share is not worth a
   change, however easy it is.
4. **Compare.** Profile again with `--baseline` and keep the change only when its number moved.
5. **Measure the whole once, at the end.** While changes still improve, measure the rows in question only. Then run the
   full benchmark once and report the best of 3 runs.

When two attempts at the same failure do not find its cause, stop guessing. Get more visibility first: a phase, a
narrower `--focus`, the memory view.

## Profile a run

```sh
giz profile -- giz check main.giz              # run a command, then report its CPU by function
giz profile --memory -- ./server --port 8080   # where its memory went
giz profile --phases -- ./gizbrowser URL       # its time and memory by the phases it marked
giz profile --until listening -- ./server      # a server's start, up to its ready line
giz profile --repeat 8 -- ./gizbrowser URL     # 8 runs: their spread, then the report of the slowest
giz profile --baseline OLD --fail-if 5 NEW     # exit 3 when NEW takes 5% more than OLD, beyond noise
```

`giz profile -- PROGRAM` runs the program with every process it starts recorded (`GIZLANG_PROFILE=DIR/%p`): a test
runner, the compiler, workers. It prints where the files are. Read them again with other views, at no cost:

```sh
giz profile --wall /tmp/gizlang-profile-ab12
giz profile --focus resultUses /tmp/gizlang-profile-ab12
```

What a run records:

- **CPU.** A timer on each thread's own CPU clock samples it about 1000 times a second of its CPU (`--hz`; a kernel
  checks the timers at its tick, so `CONFIG_HZ=250` gives at most 250). A sample stands for the CPU its thread used
  since the previous one, so the tables add up to the CPU time of the run. A parked thread costs nothing. A sample goes
  into its thread's ring in memory, and the sampler thread writes the rings out every 10 ms, so a sample makes no
  system call to the file. The cost is 1 to 3% of the CPU at 997 Hz.
- **Waits.** A thread off the CPU for 10 ms or more is a wait: what it waited for (a child process, a lock, a pipe, the
  disk, a socket, a CPU) and the stack it waited in. A wait is an estimate: the sampler reads where each thread blocks
  (its kernel wchan) every 10 ms. It is not a scheduler event; those need perf or eBPF.
- **Children.** Each process the program started and reaped: its program, arguments and run time. A build's time in
  clang shows here.
- **Page faults.** Each sample carries the pages its thread touched first since its previous sample (minor faults).
  Memory grows by such faults, so they say which code made the memory grow. Major faults, pages the thread waited for
  the disk for, are counted apart. Neither is the change of the resident bytes (Memory, below) nor what malloc holds
  (Heap): a page can be faulted in and given back, and malloc reuses pages it holds.
- **Heap.** A malloc block per 512 KiB given on average, drawn at random, with the stack that asked for it, and its
  free. A block of S bytes counts as S over its chance to be drawn, so the sums are unbiased. The C library calls
  the sampler (`runtime/libc/memory.giz`), so the blocks of the VM and of C code count by the code that made them.
- **Memory.** The process's resident bytes every 10 ms, and its owners (below) when it grew by a quarter, at each phase
  and at exit.
- **Processes.** Each process writes its own file, with a random instance id: two workers of one program, or two
  processes of one pid, never mix. When two processes ran the same program, the views name each `PROGRAM#N`.
- **Phases.** The parts of the run the program names (below).
- **Quality.** At exit, each process records its CPU time, the sampler's, what was lost, and the cores `Task.cores()`
  gave it beside those its CPU affinity and quota allow and the machine has. Each file is private
  (mode 0600): stacks and arguments may hold private names.
- **Programs.** Each file a process runs code from is kept in `DIR/files` (a hard link, or a copy on another file
  system), so a program that is deleted or rebuilt after the run (a test runner's) is still named.

## Read a report

Every view starts with two lines and the warnings that apply:

```text
62 samples, 75.6 CPU ms over 70.8 ms of wall time; 2 waits, 101.5 ms off the CPU
quality: 2 processes; samples cover 69.3 of 70.8 CPU ms (97%); 8.8 ms ran before it started (a shell launcher before its exec); the sampler took 4.1 ms (4% of the CPU)
```

A warning names each loss the reader can see: a process killed before its end record, a file cut short, samples that
cover under 90% of the CPU (threads that lived under 1 ms), stacks deeper than 128 frames or cut where a function
keeps no frame pointer, a full heap table, a late sampler, and programs that are gone with no copy in `DIR/files`. A
number from a profile with a warning is a lower bound.

The default view then lists the largest bottlenecks. Each has what removing it saves at most, its kind (CPU, wait,
child, serial, cores: a serial run whose processes could use fewer cores than the machine has, and why
(`GIZLANG_THREADS`, or the CPU affinity or quota), or unseen: wall outside the recorded processes, such as a shell
launcher's), its evidence and the command that looks closer:

```text
   up to ms  kind    evidence
       66.1  child   compiler: 1 runs, 66.1 ms of wall with one running, at most 1 at once; the longest 66.1 ms (...)
                     next: giz profile --timeline 20 /tmp/gizlang-profile-ab12
        9.0  CPU     11% of the CPU is in gizlang_syntax__newNode itself
                     next: giz profile --focus gizlang_syntax__newNode /tmp/gizlang-profile-ab12
     memory  40.9 MB resident at most in compiler, 31.8 MB of it malloc
                     next: giz profile --heap /tmp/gizlang-profile-ab12
```

## Views

| Option | Shows |
| --- | --- |
| (none) | The largest bottlenecks, then the functions by CPU: inclusive and self share, then the waits by what they waited for. |
| `--wall` | The functions by wall time: each wait is a sample of its wall time ("wait: lock" on its stack). |
| `--timeline MS` | Busy threads by MS of wall time, where most samples stopped, and who waited. Under 1.5 busy threads is a serial stretch. |
| `--phases` | The quality lines, then each phase: its start, wall ms, CPU ms, wait ms, the MB its threads faulted in, and its resident MB from start to most. |
| `--memory` | Resident MB over time with the phases, the owners at the most, then the functions that faulted the memory in. |
| `--faults` | The functions by the MB they faulted in, as the CPU tables are by ms. |
| `--heap` | The functions by the malloc MB they held when the process held the most (the sampled blocks). |
| `--focus NAME` | Only the stacks that hold a function whose name contains NAME, with its callers and callees. |
| `--phase NAME` | Only the phases named NAME. It combines with every view. |
| `--baseline DIR` | Each function before (DIR) and now, largest change first. It uses the same measure and phase. "~" marks a change within the noise of sampling: twice the standard deviation of the two sums, from the squares of their samples' weights. |
| `--fail-if PCT` | With `--baseline`: exit 3 when the measure grew by more than PCT percent, beyond noise. A check in a script or CI. |
| `--folded FILE` | Also writes folded stacks for [speedscope](https://www.speedscope.app) or inferno. |

`--top N` sets the rows of each table (40). `--jit-trace FILE` names the code of the VM's JIT from the VM's
`--jit-trace` output.

A run that is slow only now and then, such as a request that stalls, is caught with `--repeat N`: the program runs N
times, each into `DIR/runK`, and the report is of the slowest. The first line gives the least, median and most wall
time, and says when the first run took more than one and a half times the others: a cold start (caches filled, files
read) is not the steady cost, so compare like with like. `giz profile DIR` reads all the runs again. Every report also lists each wait of a second or more by
itself, with its start, its thread and the functions that waited: one long stall does not hide in a total of short ones.

## Phases

A program names the parts of its run with `gizlang/profile`. A phase lasts until the next one or the end. When the
program is not profiled, `phase` costs one test.

```gizlang
import {System} from "gizlang/system";
import {phase} from "gizlang/profile";

export function main(sys: System): i64 {
    phase("parse");
    let total = 0;
    for (let i = 0; i < 1000; i += 1) { total += i; }
    phase("report");
    console.log(`${total}`);
    return 0;
}
```

`giz profile --phases` then gives each phase its time and memory, and `--phase report` restricts any view to it. A
wait or a child that crosses a phase's start or end counts in it by the part inside it. A phase name that no process
marked is an error, with the names that were marked. The GizBrowser command line marks `load`, `fonts`, `render` and
`draw`.

## Memory

Three questions, three answers:

- **How much, and when?** `--memory` shows the resident MB over time and the most. Outside a profile, `sys.usage()`
  gives a process's resident and peak bytes.
- **Who holds it?** `--memory` lists the owners when the process was most resident, by proportional resident bytes:

  | Owner | What it is |
  | --- | --- |
  | `gizlang pages` | The runtime's pages of small blocks: values, buffers and heap objects ([Memory](../internals/memory.md)). |
  | `gizlang large blocks` | Blocks past 64 KiB: large buffers, and freed ones kept for reuse. |
  | `task stacks` | The stacks of tasks. |
  | `vm heap`, `vm large range`, `vm code`, ... | The JavaScript and Python VM's heap, its large objects and its compiled code. |
  | `malloc` | Memory that no one named: the C library's blocks, the VM's compiled functions and other C code. |
  | `file NAME` | The pages of a file it maps, such as the program itself. |

  `Memory.census(top)` (`gizlang/memory`) splits the runtime's part further: its heap objects by type and its blocks by
  size class. A fault at the memory limit prints it.
- **Who made it grow?** `--faults`, and the end of `--memory`, rank the functions by the memory they touched first.
- **Who holds the `malloc` part?** `--heap` ranks the code that asked for the blocks held at the most.

To find a program's real working set, lower its limit until it fails: `GIZLANG_MEMORY_LIMIT=150000000 PROGRAM`. Under a
limit, the allocator gives back what it keeps before it refuses. A run that passes at a limit far below its usual peak
held memory that it did not need.

## Measure a change

Pick the cheapest measure that answers the question. Make one change at a time, and revert a change that does not move
the measure.

- **Instructions** (`valgrind --tool=callgrind`) are stable on a shared machine. Measure the margin: run two lengths and
  subtract, so that start-up is not spread over the work. For HTTP: `bin/giz bench/web/http/run.giz instructions PORT
  COMMAND...`.
- **CPU time** per unit of work comes from `/proc/PID/stat` of one pinned worker, or from a profile.
- **Wall-clock rates** confirm the other two. Alternate both sides in the same period on pinned, separate CPUs, take the
  best of several runs, and make sure that the load generator is not the bottleneck.
- **System calls**: `strace -c`.

### A release build for an A/B

Compare release builds, not debug builds. `giz build --release` builds one program at -O2 in minutes and reuses the
cached units. Build the base and the change in the same checkout, each with its own `-o`.

A database also needs its kernels. Without them every query runs on the interpreter. `--warmup` runs a warm-up against
the server and links the kernels it uses:

```sh
bin/giz build --release --warmup "bin/giz bench/db/engine/warm.giz 47610" db/pg/main.giz -o build/gizdb-ab \
    -- serve --port 47610 --bind 127.0.0.1 --dir build/warm-db
```

Before comparing, check that `pg_stat_gizdb` reports `kernel_units_linked` above 0 and no `kernel_misses` during the
measured queries. Set `GIZLANG_CLI` to `bin/giz` while the server runs, so that a query shape the warm-up missed is
compiled instead of interpreted.

## Principles

Most past gains came from a few habits. The mechanisms are documented in
[Generated code](../internals/compiler.md#generated-code) and [Hot paths](../internals/runtime.md#hot-paths).

- **Measure the owner.** Fix the function with the largest cost first, and keep a change only when the number moves.
  An `nsw` hint that LLVM had already inferred changed nothing, and it was reverted.
- **Copy once.** Parse in place, keep positions, and make an owned value only for what the caller receives.
- **Pay for the common case only.** A fast path stays when its hit rate is measured and a test asserts the hit.
- **Size work to the input.** A per-call table as large as the format's maximum made DEFLATE ten times slower on a
  2 KB response.
- **Stay typed on hot paths.** Writing a typed record field by field was 6.4 times faster than building and walking a
  generic JSON tree.
- **Share what threads compute.** When `--timeline` shows the same function on many threads at once, compute it once.
- **Overlap waits with work.** When `--wall` shows a thread waiting on the network while work that does not need the
  answer is ready, start the work first. GizBrowser loads a page's pictures while its scripts' timers run.
- **Keep memory in proportion to use.** A cache of freed memory is bounded by what is in use now, not by the machine:
  malloc kept 64 MiB a size class on a 62 GB host, 100 MB of a page load's peak.
- **State the cost.** A library function on a hot path documents what it allocates and copies, and the commit of an
  optimization includes its measurement.

## Limits

- The profile shows no kernel stacks and cannot attach to a running process. Start the program with `giz profile`, or
  set `GIZLANG_PROFILE` ([Settings](../reference/settings.md)).
- Programs that are not Gizlang write no profile: their time is the `child process` wait of their caller.
- A wait shorter than 10 ms counts as neither CPU nor wait.
- A process that is killed (SIGKILL, or a signal it does not handle) writes no end record, and the samples of its last
  10 ms are lost with its rings. The quality line names such processes.
- A thread is sampled from the first 1 ms of its life, and a process from the start of its runtime. A thread's CPU
  clock runs on through an exec, so the quality line gives the CPU before the recorder started apart: the program the
  process was before (a shell launcher that ends by exec) and its start. A thread that lives less than 1 ms is CPU the
  samples do not cover.
- Owners need Linux 5.17 or later (named anonymous memory). On an older kernel, all anonymous memory is `malloc`.
- For a GizOS guest, `bin/giz tools/perf/names.giz --addresses gizos.elf` names the addresses of a `perf report`.

The recorder is `runtime/profile.c`. The format and its reader are `tools/perf/format.giz`: a tool of your own can
import it to read a profile.
