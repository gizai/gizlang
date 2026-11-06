# Tasks at scale

This benchmark measures the memory for each task and the switch time at many tasks, against the
goroutines of Go. Do this before anyone uses a task for each connection or each row.

- `main.giz` spawns N tasks. Each task pauses 10 times. Then it joins them.
- `main.go` does the same with goroutines on one OS thread (`GOMAXPROCS(1)`), as a Gizlang World runs its tasks.

```sh
giz build bench/runtime/tasks/main.giz -o /tmp/tasks && N=100000 /usr/bin/time -f "%M KB" /tmp/tasks
(cd bench/runtime/tasks && go build -o /tmp/tasks-go main.go) && N=100000 /usr/bin/time -f "%M KB" /tmp/tasks-go
```

## Results

Measured 2026-10-10 (16 cores, Linux 6.17, Go 1.22, peak RSS):

| N | Gizlang | Go |
|---|---|---|
| 10,000 | 46 MB; spawn 34 ms, run 72 ms | 27 MB; spawn 9 ms, run 19 ms |
| 100,000 | 440 MB (4.4 KB for each task); spawn 193 ms (2 µs), run 557 ms | 254 MB (2.5 KB); spawn 197 ms, run 257 ms (0.26 µs) |
| 1,000,000 | 4.4 GB; spawn 1.9 s, run 5.2 s (8.5 s in total) | 1.1 GB; spawn 3.9 s, run 1.0 s (4.9 s in total) |

## Stack guards

Each task stack has a guard page below it.

- With `mprotect` (the first measurement), the guard split each stack into two kernel mappings.
  Thus a process held only `vm.max_map_count / 2` tasks. It failed at approximately 524,000 here,
  and at 32,765 on the usual kernel default of 65,530.
- The guard regions of Linux 6.13 (`madvise(MADV_GUARD_INSTALL)`) mark the page in the page tables
  instead. A thousand guarded stacks add one mapping, so a million tasks run.
- `runtime/task.c` uses guard regions, and falls back to `mprotect` on older kernels, where the limit stays.
- A spawn that cannot make its guard fails with R011. It does not run without a guard.

## Page tables

Peak RSS leaves out the page tables (`VmPTE` in `/proc/PID/status`). The kernel holds one 4 KiB table for each 2 MiB
of addresses in use, and a task uses two pages: the top of its stack and its guard.

- Separate 8 MiB mappings lay apart, so each task took two tables: 8 KiB, more than its 4.6 KiB of pages.
- `runtime/task.c` `stack_cut` cuts stacks from runs of neighbours that start 1 MiB into a 2 MiB window. A stack's top
  page and the next stack's guard then share one table.

Measured 2026-11-07 on backup (Linux 7.0, peak values):

| N | Before: RSS, page tables, spawn | Runs of neighbours |
|---|---|---|
| 100,000 | 459 MB, 803 MB, 521 ms | 459 MB, 409 MB, 362 ms |
| 1,000,000 | 4.56 GB, 8.03 GB, 5.05 s | 4.56 GB, 4.09 GB, 3.10 s |

## Where the time goes

At 100,000 tasks, with different round counts:

| Operation | Gizlang | Go |
| --- | --- | --- |
| Switch between hot tasks (100 tasks that pause 10,000 times) | 18 ns (18 ms) | 73 ms |
| Switch when the stack of every task is cold (rounds 10 to 40) | 0.33 µs | 0.2 µs |

- The rest of the time was the end of each task: its stack was unmapped (4.4 µs for each task).
- Now finished stacks are kept for later spawns. Past 16, `MADV_DONTNEED` gives their pages back. `MADV_FREE` (1.6 µs)
  left them in the RSS until the host ran short: an HTTP server held 120 MB after 10,000 connections closed at once,
  51 MB with `MADV_DONTNEED`.
  When the World ends, they are unmapped as runs of neighbors. One by one, a million of them took 2.3 s.
- The gap that stays: a task costs at least one touched stack page (4 KB), more than the growable
  stacks of 2-2.5 KB of Go, and the cold switch.
