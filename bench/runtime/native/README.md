# Native memory copies

Build `main.giz` as a release binary before and after a change. Its argument is the bytes copied per case (default
64 MiB). It measures byte and f32 writes, allocated reads and overlapping-safe native copies, and checks the contents.
Sizes cover small buffers and memory throughput. This does not measure device transfers or allocation failures.

Run `../compare.giz BEFORE AFTER BYTES` on the benchmark CPUs. The shared comparator warms both binaries, alternates
three trials, checks row and metric identities, and reports all trials and each case's best time.

`flush.giz` measures cache maintenance of empty, small and large spans at three alignments. Its argument is the byte
budget, with at least one operation per case. It checks the memory after each case. Compare its release binaries with
the same comparator. Cache writeback completion on a real device needs that device's own acceptance test.
