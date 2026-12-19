# Native storage workload

`run.vok` measures three native Vok storage processes.

> **Note:** This workload does not establish global-storage capacity, equivalence to the durability
> contract of a vendor, or comparative superiority. No performance number is certified yet.

## Native three-process workload

This benchmark is Vok only. It starts three actual storage processes in their own temporary directories.

1. It measures 4 KiB overwrites and strict reads. WRITERS clients write at once, each to its own file.
   A 4 KiB write carries its bytes in its command (`Volume.Client.writeOp`): one commit, no upload.
2. It kills all three processes.
3. It restarts them on their durable directories.
4. It verifies the final acknowledged state of the target, of each writer file and of every retained file, before it prints a passing report.

Verification rules:

- Namespace entries, immutable manifests and bytes must agree.
- The recovered open handle of the target must identify its named inode.
- All children get SIGKILL before any is reaped, and each must report termination by signal 9.
- This workload does not keep historical overwritten target values.
- The SHA-256 of the exact server executable is recorded. HEAD alone is not its provenance.

### Run

Build the integrated candidate into your own scratch directory, then run:

```sh
bin/vok build tools/storage/main.vok -o /YOUR/SCRATCH/storage-server
bin/vok bench/fs/run.vok /YOUR/SCRATCH/storage-server 0 1000 1
bin/vok bench/fs/run.vok /YOUR/SCRATCH/storage-server 0 200 16
bin/vok bench/fs/run.vok /YOUR/SCRATCH/storage-server 256 1000 1
bin/vok bench/fs/run.vok /YOUR/SCRATCH/storage-server 2048 1000 1
```

- `RETAINED_FILES` accepts 0–2048, `SAMPLES` 100–1000 and `WRITERS` 1–64, in the default admission of the filesystem operation history.
- Each run makes new isolated data. Compare several alternating repetitions on the same admitted hardware.
- No directory that existed before, and no external cluster, is changed.
- Child handles that the task owns give cleanup on failure. Normal completion explicitly stops only those children.

### Client measurements

- Latencies use nearest-rank p50, p95 and p99 from the numerical kernel of the owning SDK, and a 1 ms monotonic clock. A zero sample means less than the resolution of that clock.
- The latency of each sample excludes payload preparation and the oracle comparisons of byte vectors. The aggregate elapsed interval includes those costs.
- Client user and system CPU and process peak RSS come from `System.usage`. The workload rows describe the client. Its process lifetime peak includes preparation and earlier phases.

### Server measurements

Before and after each timed phase, the authenticated administrator samples every server through the
same native connection protocol. These calls run outside the consensus actor and the timed client loops.

Each `NODE` row reports:

- user and system CPU;
- the deltas of the Linux OS read and write byte counters;
- RSS at the two observation points;
- process lifetime peak RSS;
- the own monotonic observation interval of the process.

Rules:

- The benchmark records the PID of its owned child, and a signed diagnostic boot marker.
- Process replacement, counter reset and clock reversal refuse a comparable delta.
- The diagnostic marker grants no membership, consensus or read authority.
- Samples go across nodes in sequence, and the OS fields are not atomic.
- Server deltas include the sampling, and any maintenance in their observation envelope.
- Individual process peaks are not phase peaks. Their sum is not a concurrent cluster peak.
- RSS excludes the kernel page cache and other processes.
- OS `read_bytes` and `write_bytes` are not File API transfer counts, network bytes or complete raw-device accounting.
- No server metrics or wire and physical I/O totals are inferred from logical payload sizes.
- When process usage cannot be read, the result is an error. Zero values never replace unavailable measurements.

### Service configuration

- Each daemon gets the explicit default maintenance settings: a scrub interval of 30 s, and a repair payload budget of 8 MiB/s.
- Maintenance can overlap preparation or timed phases. The benchmark measures that service
  configuration. It does not silently disable maintenance to improve latency.
- The child configuration explicitly sets three voters and the TCP profile.
- Before it launches a child, the benchmark rejects an inherited restore startup mode. Thus the
  environment of the caller cannot change the recovery workload.

### Contract and limits

- The contract is three metadata voters and two qualified byte copies, in two explicitly labelled logical domains.
- All processes share one local host. Labels do not prove physical providers or zones that fail independently, or durable power loss.
- Native authenticated TCP is a profile for a controlled network.
- This workload does not certify FUSE, S3, global latency, catalogs larger than RAM, superiority over EMC at equal cost, or the complete architecture acceptance program.

### Sessions

- The client uses one privately owned issued GFSS4 SessionClient, numeric request sequences and receipt outcomes.
- Timed writes include private sequence reservation, a status observation of the current epoch, upload, metadata commit and receipt acceptance.
- Every server process explicitly admits the same `storage-benchmark-history-1`. The restart of all nodes uses that history and the existing live token again.
- Session setup and bounded retirement occur outside the timed measurements.
- Every issued workload result is explicitly accepted. Complete retirement must succeed before a passing report.
- The finite test lease is one day. Thus normal short benchmark runs keep their recovery receipts without a concurrent change of the acknowledgement floor.

### Status

The source is written. Runtime measurements wait for the coordinated freeze of the integrated
compiler, SDK and source. Raw measurements belong in session scratch, not in source control. No
performance number is certified for this new benchmark candidate. Runtime acceptance has not run.

## Page cache misses in flight

`cache.vok` reads PAGES pages of 4 KiB into a new `PageCache`, from 256-page files in a temporary
directory. Each of ROUNDS rounds runs the three modes in turn and prints the median:

- One read at a time: `pinContext`, so the owner waits on each read.
- 32 reads in flight: `admitContext`, `CacheRead.read` in a task each, then `completeContext`.
- Every page again in the same cache, whose budget is 2 times the page bytes: it prints the hits.

```sh
bin/vok bench/fs/cache.vok 4096 5
```

The files are new, so the OS page cache usually holds them. The numbers then show the overlap of
the read path, not of the device.

## Native capture of more than MAX_ROOTS roots

The scenario of `tests/fs/capture`, run as a script with `Lifecycle.MAX_ROOTS + 64` (65,600)
roots: a GC capture and a backup capture in pages, then an encode and decode. It prints the time of
each phase. The suite proves the same contract on 200 roots in under 1 s. On a build host (2026-10-28) the run takes 15.6 s idle
and 27.9 s beside a test suite: indexing 6.0 s, the GC capture 4.4 s (2,050 pages of 32 roots, 2.1 ms a page, as at
1,600 roots), then the backup capture and the decode; on 2026-10-14 it took 1,589 s. Each page examines at most MAX_CAPTURE_PAGE roots, and the run
checks the mark of every root (STORAGE-F06-01). Run it on demand, on the benchmark CPUs:

```sh
bin/vok tests/fs/capture/run.vok 65600
```

## File systems side by side (`fs.vok`)

`fs.vok` runs the same workloads on each target in one run (STORAGE-BASELINE): create, stat and unlink of 10,000 empty
files; 2,000 files of 4 KiB and an fsync of each; a 256 MiB sequential write with one fsync, then its read; 4 KiB random
writes on a 64 MiB file, with an fsync after each and buffered with one fsync at the end; 16 jobs at once with an fsync
after each 4 KiB write.

After the workloads it runs the target's REMOUNT command and reads every file back. A target that lost or changed a
byte shows INVALID in place of its numbers, and the run exits 1.

```sh
bin/vok bench/fs/fs.vok ext4=/mnt/ext4/t='umount /mnt/ext4 && mount /dev/X /mnt/ext4' \
    xfs=/mnt/xfs/t='...' vok=/mnt/vok/t='...' ceph=/mnt/ceph/t='...'
```

Each DIRECTORY must be empty and on the target. The REMOUNT command runs in `/bin/sh`.

## File system state alone

`meta.vok COUNT [PAGED]` times `FS.apply` for COUNT creates and COUNT unlinks in one directory, with no volume, Raft
or FUSE, in memory (PAGED 0) or in native pages as a node keeps it (PAGED 1). It prints the microseconds of each
operation and the collections. 

## One volume call

`rpc.vok DIR [COUNT [READS [LISTS]]]` times the volume calls of a local mount against an embedded store in DIR
(`Node.embedded`): COUNT stats, lookups of a missing name, creates and unlinks, and LISTS (20) listings of the COUNT
files. READS 1 stops after the lookups. A build host, 2026-10-27, COUNT 2000: stat 42 us, lookup 37 us, create 589 us,
unlink 681 us, a listing of 2000 files 8.1 ms (15.6 ms before the catalog cursor read its index in runs).

## Page-cache residency of a sequential read (RWF_DONTCACHE, 2026-10-22)

A 1 GiB file was read in 1 MiB `preadv2` calls, with the page cache of the file dropped first (`posix_fadvise`).
Residency is the share of the file's pages in the page cache after the read (`mincore`). Host: the bench host
(ext4 root), one job on its bench CPUs. The host was busy (load 10), so the
rates are noisy; the residency is not.

| Read | Rate | Resident after the read |
| --- | --- | --- |
| plain, run 1 | 1,381 MB/s | 100.0% |
| `RWF_DONTCACHE`, run 1 | 2,238 MB/s | 0.0% |
| plain, run 2 | 2,239 MB/s | 100.0% |
| `RWF_DONTCACHE`, run 2 | 2,183 MB/s | 0.0% |

The flag is accepted on ext4 and refused on ZFS: this machine's root is ZFS, where `preadv2` with `RWF_DONTCACHE`
returns EOPNOTSUPP. A reader must probe the filesystem first, and a configured use on a filesystem without support
must fail at start (the capability registry, item 3).

The probe is a throwaway C program, not committed. Its eviction effect on other data needs memory pressure, which
this run does not create. No code uses the flag yet: the first consumer is a DB scan path, and it gets a bench of its
own under pressure before it becomes the default.

## Cache eviction under memory pressure: plain and RWF_DONTCACHE (2026-10-22)

`uncached.vok` reads a 1 GiB hot file twice, then a 16 GiB cold file once, plain or with `RWF_DONTCACHE`. Each round
runs both modes in turn, and the cold file's cache is dropped before each cold read (`posix_fadvise`). The cold file
is larger than the memory available (11 GiB), so the page cache is under pressure. The hot file's cached share is
read with `mincore` after the cold read. Host: the bench host (ext4 root), 1 GiB of memory reserved, one
job on the host. The host's load was 9 at the start and 20 at the end, so the rates are noisy.

| Round | Mode | Cold read | Hot file cached after it | Hot read |
| --- | --- | --- | --- | --- |
| 0 | plain | 1,230 MB/s | 0% | 1,638 MB/s |
| 0 | uncached | 1,706 MB/s | 100% | 11,906 MB/s |
| 1 | plain | 1,630 MB/s | 100% | 11,377 MB/s |
| 1 | uncached | 1,310 MB/s | 100% | 13,473 MB/s |
| 2 | plain | 1,176 MB/s | 100% | 12,800 MB/s |
| 2 | uncached | 1,236 MB/s | 100% | 11,770 MB/s |

Result: no reproducible gain. The plain cold read evicted the hot file in round 0 only. In rounds 1 and 2 it did not.
Round 0 came right after the run wrote the 16 GiB cold file, so the cache was still settling, which is a likely cause.
The cold read rates do not differ beyond the noise. Nothing becomes the default: no code uses the flag. A repeat
needs a quiet host and a fresh cold file for each round, which this run did not have.

On ZFS (this machine's root), the uncached mode fails at its first read with "preadv2 failed ... the filesystem may
refuse them". That is the loud failure the design requires; the plain mode runs there too.

Run: `bin/vok bench/fs/uncached.vok DIR HOT_MIB COLD_MIB ROUNDS`.

**Status: closed as "no gain shown" (2026-10-22).** The default stays off, and the flag is unused. The
confounds are stated above: round 0 followed the 16 GiB write, and ZFS refuses the flag. Reopen only when a DB scan
consumer shows a gain under memory pressure on a quiet host.

## Lease cost

`claims.vok` times 100k reserve, resize and release on one shared ledger (`ResourceContext.reserve`) of 128 and of 65,536
claims, with 64 and with 60,000 claims held, and 1k `releaseSince` of one claim each:

```sh
bin/vok bench/fs/claims.vok
```

On a build host (10/28, best of 3 while a storage test suite ran there): 14, 16 and 16 ms for the three ledgers, so a lease
costs the same at any ledger size (STORAGE-A12). `releaseSince` reads the whole directory (0, 54 and 56 ms per 1k);
only a statement that ended in a runtime fault calls it (`abandonStored`).
