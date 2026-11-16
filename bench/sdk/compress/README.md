# gizlang/compress benchmarks

## CRC-32C (crc32c.giz)

`bin/gizlang bench/sdk/compress/crc32c.giz 40` checksums a 64 MiB buffer 40 times per batch, three batches, and
prints the best. Host: AMD Ryzen AI MAX+ 395 (maximum clock 5.19 GHz), this machine, 2026-10-22.

| Path | GB/s |
| --- | --- |
| SSE4.2 CRC32 instruction (the runtime's path, `runtime/format.c`) | 11.9 (`crc32c.giz`) |
| SSE4.2 CRC32 instruction, C probe (best of five) | 13.3 |
| Slice-by-8 table path (the plain path, C probe) | 2.8 |

The plain-path figure is a throwaway C probe that includes `runtime/format.c` and times `crc_slice8` and
`crc32c_sse42` on the same buffer. The probe is not committed, because the plain path cannot be selected from Gizlang.

Reading: the SSE4.2 path chains each `crc32` instruction to the one before. Its rate is set by the instruction's
latency and the clock: at 5.19 GHz, a 3-cycle latency gives 13.8 GB/s. The 3-cycle figure is the Intel one; this
AMD core's latency is not verified here. The measured 11.9 to 13.3 GB/s sits at that bound, so the path runs at
instruction speed for one stream, and 4.3 to 4.8 times the plain path. Three interleaved streams could go higher. No
consumer needs that yet: `db/kafka` checks batches of a few kilobytes.

## CRC32C independent-lane optimization (2026-11-02)

The SSE4.2 path processes large buffers with three independent CRC32 accumulators and combines
the resulting states using the reflected Castagnoli polynomial. Short buffers retain the
serial path; ARM and non-SSE4.2 paths are unchanged. Regression tests cover short, boundary,
unaligned-length and streaming inputs.

Using `bin/gizlang bench/sdk/compress/crc32c.giz 30` on AMD Ryzen AI MAX+ 395, three
interleaved comparisons produced warm-memory GB/s values (each is the best of three batches):

| Version | Run 1 | Run 2 | Run 3 |
| --- | ---: | ---: | ---: |
| Original SSE4.2 single accumulator | 13.42 | 13.51 | 13.60 |
| SSE4.2 three independent accumulators | 36.60 | 36.60 | 35.95 |

This is a workload-specific result, not a guarantee on other CPUs or smaller buffers.
