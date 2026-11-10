# Atomic operations

Build `main.giz` as a release binary before and after a change. Its argument is the number of operations per case
(default two million). It checks each result and measures fetch-add, successful CAS and failed CAS for every order.

Run `../compare.giz BEFORE AFTER [COUNT]` on the benchmark CPUs. It warms both binaries, alternates three trials and
prints every trial and the best time of each case. Build the comparator before reserving those CPUs. These are
uncontended atomic costs, not throughput under contention; `tests/sdk/atomic` checks concurrent results.
