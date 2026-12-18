---
description: "How the runtime works: the platform layer that every program links."
---
# Runtime

`runtime/` is the platform layer, written in Gizlang with native C boundaries. Generated programs link against it. A Linux program is static: the CLI compiles
the runtime and libuv on the Gizlang C library (`runtime/libc`, its headers and its `libc.o`, which the compiler builds
for the CPU) and links them into the program, with no system C library and no loader (tools/cli/build.giz
staticRuntime). The CLI is one too: the bootstrap links a first CLI on the system C library, which then links
its own IR so (bin/gizlang `self_link`). A release ships them for its CPU as `lib/gizlang/TARGET/libgizlang_runtime.a`,
`libc.o`, `libc.exports` and `include/`. The C library is exported to the shared objects the program loads
(`libc.so.6` and its kin are the program), and a library a program declares loads at its first call. On macOS a
fast program of an installed toolchain loads the release's `lib/gizlang/TARGET/libgizlang_runtime.dylib` from its
versions folder, and a fast (-O0) source build loads the build folder's; a program to ship (-O2) links the archive.
`bin/gizlang` builds the archive for the bootstrap links of the compiler and the first CLI. Windows: see [Windows](#windows).

The runtime owns no language semantics. The compiler checks types, effects and borrows. The
runtime gives storage, handles and I/O through a narrow `gizlang_*` C ABI.

## Files

| File | Owns |
| --- | --- |
| `resources.giz` | One handle table of files, sockets and processes: handles checked by generation, leases, borrows, deferred disposal, owner thread. |
| `heap.giz` | The precise, non-moving managed heap of each World, for `Ref<T>`: its own handles, typed roots, holds for values owned outside frames (task boxes, channel items, live state), collection, and the generated program's Ref and root boundary. The World binding comes only from `gizlang_services_heap`. [MEMORY](memory.md) owns the model. |
| `value.giz` | Walks the layout descriptors that the compiler emits (scalars, Refs, slices, products, variants): traces Refs, counts buffers as generated dup and drop do, encodes a value independently of its position, for replay, and flattens it into words. |
| `replay.c` | Records the inputs of a run (declared I/O results, `Task.now`, batches of woken tasks) and replays them with no I/O (`giz run --record/--replay LOG`). A different call is a divergence (status 76). |
| `services.c` | Binds one heap, one handle table and one I/O loop to a call context. |
| `census.c` | Allocation-free memory census formatting, including the report after a memory-limit fault. Its fixed arrays and C callback sink work in the native and Wasm runtime. |
| `io.c` | The only event loop, on pinned libuv 1.53.1 (commit `eb497c58`). Timers, files, TCP connect, listen and accept, DNS, cancellation tokens. |
| `fs.c` | Files scoped by capability: attenuating grants, directory-relative opens that do not follow links, file size and time, directory creation, remove and list. |
| `text.c` | Console output (with the console grant of the call) and the shared checked C-string boundary. Native byte and f32 copies use `text.giz`, with one width-aware count check and the existing buffer allocator. |
| `native.c` | Library loading, C calls and callbacks, native releases and platform allocation/free. Byte and f32 copies use `text.giz`; cache-range validation and iteration use `memory.giz` and the target's cache instructions. |
| `base64.c` | Base64. It is freestanding: the native and the Wasm runtime both link it. Refer to [Base64 in C](#base64-in-c). |
| `isolate.c` | A process confines itself at start: `isolated` (namespaces, its folder as root, no capabilities, seccomp, no new machine code) or confined to some files and the network ([SYSTEM](system.md#confinement)). |
| `machine.c` | `gizlang/machine`, the one owner of the host's CPU facts: the instruction-set features, capped at the `cpu.giz` level (no AVX-512 under `GIZLANG_CPU=v3`), integer matrix capabilities, the CPUs of the process's affinity, each cache instance and the CPUs that share it, and the memory nodes. It reads them once a process (sysfs on Linux, sysctl on macOS). |
| `matrix.c` | `gizlang/math` signed-byte matrix panels and products. One panel layout feeds portable, AVX2, AVX-VNNI, AVX-512 VNNI, AMX INT8 and Arm dot-product kernels. The caller partitions rows or columns across workers. AMX checks tile-data permission on each calling thread and releases its tile state before return. |
| `package.json`, `runtime.giz`, `atomic.giz`, `uring.giz`, `cpu.giz`, `os.giz`, `memory.giz`, `text.giz`, `hash.giz`, `fault.giz` | The runtime's Gizlang half: each module exports runtime functions by their C names, in the convention of the C files (the status word and the context first), or as plain C functions (`@Export`). The compiler builds the package as one freestanding object for each target (`--emit-runtime-package CPU-OS`), its machine operations lowered for that CPU and system: `machine_os()` is a constant, so the code of another system folds away. Every native program links it beside the C files, and so does a Wasm program (`wasm64-unknown`, where each system call fails `ENOSYS`). `atomic.giz` is `gizlang/task` `Atomic`: a cell of 8 bytes is its own handle, loads and stores keep the requested memory order, and constant orders fold to one instruction. `uring.giz` holds the io_uring rings: `System.ring` (128-byte entries for `URING_CMD`), the file ring of each event loop, the batch ring of each thread (`readMany`), and `System.mapShared`. Refer to [SYSTEM](system.md#rings). `cpu.giz` reads CPUID once: `gizlang_cpu_has` tells whether the CPU has a `GIZLANG_CPU_*` feature of `runtime.h`, and `gizlang_cpu_level` gives the x86-64 level (baseline, v3 or v4) that the vector functions of a program run at (`tools/cli/levels.giz` gives each one a copy for each level), or the lower one that `GIZLANG_CPU` names. A wrong `GIZLANG_CPU` stops the program at its start. `os.giz` holds what differs between the systems that the other modules call through the C library (the open flags, `openat`, the file size, reserved memory, `errno`, the executable's path, temporary files). `memory.giz` is the allocator of every runtime: pages of size classes for each thread, larger blocks from malloc (powers of two from the host on Wasm), the refill of a budget, budget scopes, the bound on the process and the host's room, the monotonic clocks and the stack floor (refer to [MEMORY](memory.md)). `text.giz` gives the text of an integer or a bool, checks the UTF-8 of the C strings that native calls return, and copies and joins bytes (`bytes.copyFrom`, `joinRanges`). `hash.giz` holds CRC-32, CRC-32C and SHA-256 blocks on the instructions the CPU has (PCLMULQDQ folding, crc32q in three lanes, the SHA extensions; AArch64 CRC32), else slicing-by-8 and portable rounds. `fault.giz` records a faulting frame in the trace of its context, keeps the thrown text that the fault report says, and holds `gizlang/test`'s marks, soft failures and snapshot lines that `run_test` reads: thread-locals that the C files read by their C names (`@ThreadLocal`, `@Export`). `string(bytes)` validation and byte search are Gizlang SIMD in the SDK (`utf8Valid` in `sdk/core/runtime.giz`, `bytes.indexOf` and `indexOfAny` in `sdk/core/text.giz`). |
| `glibc235.c` | Linked into every program, so that it runs on glibc 2.35 and later. It gives the `__isoc23_*` functions that glibc 2.38 headers call under `_GNU_SOURCE`. It is compiled without `_GNU_SOURCE`, so it calls the older functions. `tests/tools/levels` checks that no symbol is newer than 2.35.  On Windows it holds the thread's marked bytes instead (a DLL cannot share a thread-local variable). |
| `win32.c` | Windows only (empty elsewhere): the POSIX file, directory, descriptor and process calls that `win32.h` declares, on Win32 handles, so the other files keep one code path. Refer to [Windows](#windows). |
| `task.c` | Structured tasks: stackful coroutines (x86-64 and AArch64 switch, guarded `MAP_NORESERVE` stacks, ASan fiber hooks), one ready queue, the `io.c` loop when nothing is ready, cancellation and deadlock faults, and bounded channels whose values are checked by layout key. |
| `system.c` | The services behind `gizlang/system`: one handle table of directories, files, TCP and pipe streams, listeners, datagram sockets, `Ready` sets and child processes. The task that opened each one owns it. It operates over `fs.c` and `io.c`. |
| `state.giz` | Named live state (`gizlang/live`): objects held by World and name, migrated by exact schema keys through the heap and value owners. A new binding's admission record holds its Ref until publication or refusal. Process and thread teardown release only the bindings of that World, and the last binding frees the thread's lookup tables. |
| `process.c` | Runs an entry. The process `main`, the test runners and the live host share the World, grants, memory limit and leak check. |
| `live.giz`, `jit.giz` | The `giz live` host, in Gizlang (`livehost.giz` is its program; `jit.giz` compiles missing units with LLVM, caches their objects and loads each generation with ORC for `--engine jit`). A builder builds generations when sources change. A forked host loads a complete immutable function table and publishes it through the execution owner. |
| `profile.giz` | `GIZLANG_PROFILE`: the recorder of every Gizlang executable, programs and the compiler alike. A timer on each thread's own CPU clock samples its stack; the scheduler, the I/O loop, the parallel pool, child processes and `gizlang/profile` record events (task runs and wakes, operations, spans, GPU work). Each thread writes into a ring of its own with no lock or system call, and a sampler thread drains the rings, reads memory and its NUMA nodes, schedstat, `/proc/self/io` and TCP acknowledgements, and writes the file (mode 0600). An end record at exit gives the process's CPU, the recorder's own cost (on each thread's CPU clock) and what was lost. Refer to [Measure and improve performance](../guides/performance.md). |
| `compiler.json`, `compiler.giz`, `transport.giz` | The compiler's runtime package: the runtime package's modules and the main of the compiler executable, which reads the input and the SDK bundle beside the executable, allocates the workspace, runs the compile entry, writes the result and serves the resident compiler (`--serve`, `--serve-socket`). `transport.giz` reads the package files that the compiler asks for. The compiler links no runtime C, and `bootstrap/runtime.ll.xz` holds the seed's copy. `compiler.json` lists every module of `package.json` too: a module added there is added here (tests/tools/runtime-packages checks it). |
| `bare.c`, `bare.h` | The Wasm runtime: malloc over the runtime's blocks, one World, the console and the arguments. The runtime package and `census.c` are built with it, against the headers of `libc/include`. Refer to [Wasm](#wasm). |
| `wasm.c`, `wasm.mjs` | The Wasm host of `bare.c` (wasm64), and its host calls. |
| `libc/` | The C library of static Linux programs, in Gizlang, and its headers. Refer to [Without a system C library](#without-a-system-c-library). |

### Base64 in C

Base64 stays in C: a Gizlang version must come within 1.3 times of the AVX2 C on 30 MB and on 64 KB
(`bench/compiler/perf`). `string()` validates its output, so an encoder that gives ASCII by construction still pays
for that check.

### Without a system C library

`giz build --target CPU-unknown-linux-none FILE` (CPU `x86_64`, `aarch64` or `riscv64`; `--fast` for -O0) links a
static Linux program, kept in the program store as a native one is, keyed by its runtime objects too. It has
no INTERP and no DT_NEEDED entry: the program, the native runtime and libuv, compiled against the headers of
`libc/include`, and the C library `libc/`, a Gizlang package that the compiler builds as a freestanding Linux process
of that CPU (`--emit-freestanding-linux-package`). The C library reaches the kernel by `gizlang/linux` operation, so
the CPU's call numbers, flags and records come from one owner; `<sys/syscall.h>` takes the numbers from it too
(`tools/cli/bare.giz` `callsHeader`). The process entry keeps the kernel's stack and calls `run()`; the link wraps
`main` (`--wrap=main`), so the C library sets up the thread, the environment, the standard files and the constructors
before the program's `main`. Clocks read the vDSO first. Local time follows TZ as glibc's does: a zone file
(`:PATH` or a name under `/usr/share/zoneinfo`, else `/etc/localtime`), whose footer rules hold past its last
transition, or a POSIX TZ string such as `EST5EDT,M3.2.0,M11.1.0` (`libc/time.giz`). `dlopen` maps 64-bit shared objects itself (`libc/loader.giz`):
the link exports the C library in the program's dynamic table, so an object built for the system C library binds
`libc.so.6` and its kin to it. Names resolve through `/etc/ld.so.cache`, and symbol versions and SONAMEs match as
glibc's loader does. A call to a function no object defines binds lazily: the call prints its name and aborts, and
an object that never makes it loads. A missing data symbol refuses the load. As in musl, `dlclose` unloads nothing.
Each thread keeps a 64 KiB surplus beside its TLS block (`core.giz` `surplusBlock`). A loaded object's
thread-local storage gets one block at the same offset in every thread, which its code reaches at initial-exec
offsets or through `__tls_get_addr`; its initial image is copied into each running thread and each later one. The
one locale is C.UTF-8 (`libc/locale.giz`), with glibc's `locale_t` layout that libstdc++ reads. `regexec`
(`libc/regex.giz`) gives the leftmost match that a greedy backtracking search finds first, which is not always POSIX's
longest, and `regcomp` refuses back-references. Rounding stays to nearest, and `fetestexcept` reports no flag.
A program that loads kernel units also exports `gizlang_*` to them. Both live hosts export the kernel toolchain
guard through the same link policy as native programs (`tools/cli/build.giz` `kernelLoading`). A source host uses
its prebuilt compiler's SDK interface key; a release host uses its release key. Without this guard, a compiled unit
fails to load and the database uses its interpreter.
Feature checks read CPUID (`cpu.giz`
`gizlang_cpu_has`), so the link needs no compiler-rt. `gizlang/tls` runs the
Gizlang TLS 1.3 engines of `sdk/net/tls.giz` (X25519 and P-256, with a HelloRetryRequest; AES-128-GCM and
ChaCha20-Poly1305). Both sides also speak TLS 1.2 to a peer without TLS 1.3 (ECDHE, AES-GCM and ChaCha20-Poly1305,
the extended master secret), with the 1.2 state in a record of its own. The 1.3 key schedule (`handshakeTrafficSecrets`,
`applicationTrafficSecrets`, `nextTrafficSecret`, `expandLabel`) holds no record state: `gizlang/quic` derives its packet
keys from it. A client checks the chain with `gizlang/crypto` `verifyChain` against
`/etc/ssl/certs/ca-certificates.crt`; a server signs with a P-256, Ed25519 or RSA key. The engines refuse a message
out of order, twice or across a key change, a duplicate extension, an empty record and a handshake message over 64 KiB;
they wipe the handshake secrets once open and rotate a 1.3 AES-GCM write key before 2^24 records. A handshake ends
within 30 s (`HANDSHAKE_MS`, a deadline on the stream beside its timeout). A peer that closes without close_notify
between records ends a read like a close; one that stops inside a record fails it. `runtime/tls.c` calls the
entries by name: a top-level function named `gizlang_*` keeps that linker name. A server engine with server name
aliases stops after the ClientHello until `runtime/tls.c` gives it the credentials of the name, and it staples the
OCSP answer of `Credentials.staple` to its certificate. `gizlang/quic` runs the same engines in QUIC mode and reads the
credentials of a name through `gizlang_tls_identity`.

The C library's own code reads memory as bits. A word a C program stored is any 64 bits (a pointer, a mark such as
`(void *)-1`, a negative number), so the layer reads one with `machineWord` (`libc/core.giz`), never with a checked
conversion (`i64(load64(...))` ends the process for a word with its top bit set). When a check of the layer's code does
fail, the compiler's fault function calls the layer's `__fault_hook` (`libc/start.giz`), which prints
`gizlang: fault N in the runtime's C library layer at FUNCTION (FILE:LINE)` before the trap. A signal that ends the
process is reported by `signal_report` (`process.c`) on a stack of its own (`gizlang_signal_stack`, set for the main
thread and the pool threads): the signal, the stopped code and its callers by frame pointer, named from the symbol
table of the object's file, and the running task. The signal then acts as the system's default does, so the exit
status and the core are the same. `GIZLANG_REFUSE_CALLS` (`isolate.c`) makes the kernel refuse named system calls, for
a test of a path that a refusal takes.

### Wasm

Besides a process `main`, the Wasm layer runs host calls. Each entry-module function
`export function NAME(input: bytes): bytes`, and each `@Export("NAME")` function of that shape in any module (the
table that `compiler/entry.giz` emits; the entry module's wins a name), runs; before the first, a nameless one
makes the entry module's exported computed constants (`compiler/parser.giz` `hostStart`). Each runs
in one World that is kept between calls. Thus `gizlang/live` state persists. `wasm.mjs` is the
host for Node and browsers. It grants only console output. A call that faults is that call's error, and the World goes
on: the error's message is `runtime RNNN`, what was thrown, then the call path the fault came from, each
`at NAME (FILE:LINE)`, as the native report prints one. A module with host calls exports no `main`, so the link
keeps no native code that only `main` reaches.

## Contracts

### One owner for each concern

There is one handle table, one heap for each World and one event loop. Language adapters
never get their own file, socket or scheduler stack.

### Handles, not pointers

Every resource is a handle that is checked by generation and bound to a World and an owner
thread. A stale or foreign handle fails. Pointers never leave the runtime.

### Owned values

- A string, bytes or Vec value is `{address, length}`. A nonzero address points immediately
  after a 16-byte header `{count, capacity}` (`Gizlang_BufferHeader`).
- Generated code owns the counting. It allocates, shares, appends in place when the count is
  1, and frees.
- A negative count marks an immortal buffer. Literals are immortal, and so is any owned value
  that a host passes in. The compiler driver does this for its input.
- Every allocation is charged to `memory_remaining` of the context. Every free returns it.

### Managed memory

[MEMORY](memory.md) owns the model: the owners, the budget, roots and collection.

- Layouts come from the compiler as LLVM constant expressions. Thus there is no second layout
  calculator in C.
- Collection validates every edge before it sweeps.
- A root slot of an expression temporary ends where the temporary ends (`dropTemporaries` in
  `compiler/emit.giz`). An if, while or for condition drops its temporaries before the body runs.
- A dead or foreign handle in a root, hold or traced edge fails collection with `-40207`
  (`GIZLANG_HEAP_ROOT`). This is a defect of the compiler or runtime, not of the Ref that the caller gave.
- Trace callbacks cannot allocate or run user code.
- A `Ref` load gives the caller one more owner of the value's buffers (copy on write). Later
  stores or collections cannot change it. A stale `Ref` fails with `-40208`.
- `GIZLANG_GC_STRESS=1` collects at every `Ref` allocation and store while 64 objects or fewer
  live, and at one in live/64 past that. A `Ref` that generated code holds without a root then
  fails at once. It is the default of `giz test` for programs and suites
  (`GIZLANG_GC_STRESS=0` turns it off). The compiler itself always runs without it. A test pass
  under stress is stored apart from a normal pass.

### Tasks

- The scheduler is in context word 3. It runs on the owner thread.
- Tasks are cooperative: nothing preempts a task, and the compiler adds no yield points. A task runs until it suspends.
  Between two suspension points it is the only code of its World that runs, so its World state needs no locks, and a
  replay (`replay.c`) delivers wakes at the same points.
- A task suspends at `Task.pause`, `Task.sleep`, `Task.join`, a channel send to a full channel or receive from an empty
  one, `Cell.wait`, a stream read, write, connect or accept, a child process wait, and a file read or write that misses
  the cache.
- A path call (open, info, make, rename, remove, a directory's entries) suspends too in a program that listens, when
  another task of the thread would wait (`gizlang_task_blocking`, below). So every path call is a point where other
  tasks of the World run, as a read is: a `Memory.take` held across one is R-40203 for the next task that takes the
  Ref. A check followed by creation can run twice if a path call separates the two steps.
- A task holds its World's thread through computation, a call of a native function (SQLite, `Native.call`) and a
  cached file read. Work that takes long goes to `Task.thread` (its own thread and World) or `Task.parallel`.
- In a process that listens (its clients wait), when a task held the thread for 100 ms or more while other tasks or
  I/O waited, the scheduler names it on stderr at its next suspension (`task.c` held). A loop that never suspends
  reaches no suspension: once its World has spawned a task, a watchdog thread names a task that still runs after 1 s
  while other tasks of its World wait for it (`task.c` watch). Its World still waits for it. A task that joins another
  task waits for that task, not for the thread: a worker thread that runs each job in a task and joins it gets no line.
  On Linux the time the kernel kept the thread off a CPU (its schedstat) is not counted: a loaded machine delays every
  task, and no task held the thread. Each line first erases a line that `gizlang/progress` redraws in place. A tool that listens to no one
  (the CLI computing beside a child's pipe) delays no client, so it gets no line. Both lines name the task by its id
  and where its code is: the function of its closure with FILE:LINE (`task 3 (serve closure (app.giz:40))`), the
  closure of a thread's root, or `main`.
- A joined task's or thread's fault is not printed: its report (`gizlang_fault_text`) goes to the joiner as
  `Task.Fault.message`. A thread's fault that nothing joined is printed when its spawner ends.
- A consumed task or thread retires at the next task call, after its result has moved to the caller. Its record and
  Live generation pin do not wait for a long-running spawner to end. Unjoined work still ends with its spawner.
- Each task keeps its own root chain. While the task is suspended, the chain is parked in the
  heap, so collection traces every task.
- A task's stack (8 MiB of addresses, `GIZLANG_TASK_STACK`) is cut from a run of neighbours: a stack's top page and
  the next one's guard share one page table, so a task costs one table (4 KiB), not two (`task.c` `stack_cut`).
- Each task keeps its own stack floor: the end of its stack plus the reserve
  (`gizlang_stack_floor` for the own stack of a thread).
- The box of a task holds its closure, then its result. The layout key of the result is
  checked when the result is taken.
- When a task ends, it cancels and waits for its unfinished children. The process root does
  this before the leak check.
- A channel or `Task.cell` is released when the task that made it ends. A `Task.lasting` cell is released when its
  thread's root task ends, or by `Cell.dispose`: a cold segment's cells, made by a statement's own task, outlive it.
- Each send to a channel adds one to its version: a cell's stores (`Cell.version`). `Cell.wait(seen, ms)` parks the task
  on the cell's waiter list with a timer, until the version is not `seen`, the cell closes or the time passes (no limit when negative). A store
  from any thread wakes it, so a loop that waits for another task's progress does not poll.
  Cancellation returns -1 once for cleanup. The task's next cell wait faults with code 12, even if it reads a fresh
  version or waits on another cell; a wrapper cannot turn cancellation into a polling loop.

### Pure parallel frames

A pool worker owns a shared computation budget and no World.

- Before dispatch, the initialized capture is checked one time through the same typed transfer
  owner as threads and crossing channels. This includes erased callable environments.
- Nonzero Refs are refused. The check does not borrow the heap of the caller.
- Frame registration alone cannot certify slots that are filled later.
- Vectors without references, including recursive types, are skipped by their immutable
  element layout. The cost of tracing does not increase with their population.
- Retirement requires the original frame and context. Ordinary unbound calls still refuse registration.
- The worker never borrows a World.

Verification:

- Twelve callable-transfer fixtures pass without cached verdicts, with one core and with two
  cores, in an isolated compiler build at a fixed point. They include owned BLOB rows built in
  pure parallel bodies, and owned BLOB temporaries in scalar fill bodies, also with a short
  final chunk.
- Three repeated parallel and fill failures keep fault 4, and a later dispatch in the same
  process succeeds.
- Ordinary recursive copy-on-write page directories keep captured BLOB versions across a
  parallel transfer. A callable that hides a Ref-bearing page payload still refuses with fault 14.
- The checks include rejection of an erased Ref. Compiler SHA-256:
  `3dee5edae234d94386c2ea5019e214c11bb72ff9a49e37e5500e74bdff5daf73`. Runtime archive:
  `711ddf6d94701e2235e864f7276f1801861bb1aef1d6be54e333317d008559a8`.
- `tests/runtime/tasks/owned-blob-kernels` uses the same fixtures as a scenario that always
  runs, at `-O2`. It passed with two-core admission, independently of the `-O0` checks of the
  normal test-file runner. The two-core admission of the runtime was checked independently.
- These fixtures do not prove multicore SQL throughput.

### I/O lifetime

- A buffer lives longer than its operation.
- Cancellation is a request. Only the completion callback releases the storage of the operation.
- Cancellation from a different thread goes through retained tokens and one wakeup queue on
  the owner loop.

### Live code swap

- One publication shows the complete function table.
- Units register all current definitions, including cached ones. A new table does not inherit deleted definitions.
  An old caller uses its own definition when the pinned table has no matching ABI, while keeping that table's call scope.
- Named dispatch and indirect callable invocation pin one table for their execution boundary. A call by name in a `while`
  loop that can wait (its condition or body does I/O) is such a boundary too: the loop of a background task outlives
  swaps, so each call in it takes the newest definition. Any other call by name stays in its own module, as a direct call.
- The scheduler saves the table across suspension, and gives it to spawned tasks and threads.
- Pure parallel workers inherit it without a World and without a change to their allocation budget.
- Dispatch restores the previous token before a fault propagates.
- `Live.generation()` reads the newest publication. A page stamps it (`data-generation`), and a development page that is older than the one the host announces fetches itself again.
- The live builder compares each source's identity, size and modification and change times, including missing sources and source directories. Deletion, atomic replacement, preserved modification times and new routes therefore invalidate the build. Each host owns its build diagnostics. On Linux the CLI pins its executable before replacing itself with the host, so a tool rebuild can unlink that path during preparation or later edits.
  It checks source identity before waiting for an event, including after watch setup and each build, so an edit in those gaps is observed.
- Dispatch tables are reclaimed when no activation holds them. Each table leases its generation's module.
  The loader closes a module when its lease count is zero. Constants,
  callable boxes, heap descriptors and asynchronous records hold leases through their existing ownership lifetimes.
  The original entry holds its module until its World closes, even when request scopes use newer tables.
- The builder waits in one `poll` with no timeout: inotify on the source folders, and a pidfd each for the host, its parent and the optimizer. Only Windows, and a system without inotify or pidfd, wakes on a timer.
- One `live-worker` CLI builds every generation of a host: it keeps its environment, its found library units and its resident compiler's connection between edits. The host does not watch the toolchain libraries (`app/`, `model/`, ...): an edit of one takes a new host. A request is one line on its standard input, its answer one line on descriptor 3; what it prints goes to the build's log. The builder watches its pidfd too, because a compiler it started holds the socket open. A worker that ends during a build is started again once for the same edit, and the log says how it ended.
- `Live.changed(seen, ms)` parks a task until the host's revision is not `seen`. Each publication and each rejected edit change it. A development page's channel answers its `giz:dev` topic with it (`app/app.giz` `development`), so an edit reaches the page at once, and an open page costs nothing between edits.
- This contract does not include transactional migration of state or schema, or safe early
  reclamation. Libraries that loaded successfully stay loaded, for their data layouts,
  callbacks and literals.

### Explicit durability

- A write is durable only after `Stream.sync` returns. `Stream.sync` runs fdatasync.
- Each event loop sends its reads, writes and fdatasyncs to its own io_uring, made on the first
  call (`runtime/uring.giz`). A program that only reads and writes files starts no pool thread.
- Other blocking calls (truncate, syncfs, DNS names, work) and every file call on a kernel
  without io_uring share the process's own pool (`runtime/io.c`). It starts a thread only when a
  call finds none idle, up to 64 (4 where the cgroup allows fewer than 1024 tasks), and a thread
  ends after 10 s without work. libuv's pool started all of its threads at the first call, so a
  server held 64 threads after one name lookup or truncate.
- A path call (open, info, make, rename, remove, a read of a directory's entries) blocks in the kernel. In a program
  that listens, a thread with another task that would wait gives the call to the pool and parks its task
  (`task.c` `gizlang_task_blocking`); elsewhere it runs on the thread, with no hop (0.6 µs a call there, 4.7 µs
  through the pool). On NFS such a call took 50 to 350 ms, and every task of the thread waited for it.
- A created, renamed or removed entry is durable only after `Dir.sync` of its directory.
- `Dir.syncFilesystem` makes all data written to the file system of a directory durable, with
  the entries of its directories, in one syncfs on the thread pool (sync where there is no
  syncfs). It needs write authority. Use it for many files: 950 kept blobs took 3 s of fsyncs
  4 at a time on a 24-core host.
- `readAt`, `writeAt` and `truncate` address a file by offset. `readMany` reads many offsets in one io_uring batch (runtime/uring.giz).

### Teardown never guesses

- A World with active calls, pending operations, roots or borrows refuses release, and
  reports the reason.
- It never drains, cancels or rolls back implicitly.
- Nothing undoes completed external effects (files written, bytes sent).

## Hot paths

What the runtime and the SDK do on paths that move data:

- **One copy.** Data goes from the kernel into the program's bytes once. Parsers work in place and keep positions;
  they cut a string only for a value the caller receives. HTTP header names are lowered in the read buffer.
- **Writes.** A write goes to the socket at once (`uv_try_write`); only a remainder is queued. A response is built in
  one buffer. A connection reuses its read buffer.
- **Event loop.** A socket stays registered between reads, `TCP_NODELAY` is set, workers share a port with
  `SO_REUSEPORT` (`GIZLANG_WORKERS`), and the backlog is `SOMAXCONN`.
- **Allocation.** Buffers come from per-thread size classes ([MEMORY](memory.md)), and a buffer's capacity is its
  whole class. Blocks of up to 1 KiB come from 64 KiB pages of one class, each with its own free list. A page whose
  blocks are all free starts again at its beginning. A thread returns its memory before it waits
  (`gizlang_memory_idle`).
- **Scans.** A set of bytes is found in one scan (`bytes.indexOfAny`); byte scans compare 16 bytes at a time and never
  read past the end. Decimal digits convert 8 at a time, and the end of a JSON string is found 8 bytes at a time.
- **Hashing.** Strings and bytes hash 8 bytes per multiplication (wyhash's folded product). `Map.merge` updates or
  inserts in one probe; growth rebuilds only the slot array.
- **Serialization.** JSON writers append each field of a typed record (`writeString`, `writeNumber`); no generic tree
  is built per request.
- **Sizing.** A table made for one call is as large as its input needs, not the format's maximum (DEFLATE's hash
  tables).
- **Sorting.** Sorts keep existing runs (natural merge sort) and merge without branches.
- **Threads.** `Task.parallel` runs on one pool thread per CPU ([Pure parallel frames](#pure-parallel-frames)).

## Limits

| Limit | Value | Fault |
| --- | --- | --- |
| Owned values and heap objects of a World, and the resident memory of the process | `GIZLANG_MEMORY_LIMIT` bytes each ([MEMORY](memory.md)). The default is 80% of the machine's memory, or of its cgroup's `memory.max` when that is lower (4 GiB where neither is known). Tests run with 256 MiB. | `R011` |
| Call depth | 10,000 | `R009` |
| Wall-clock time | No limit. | |

When `main` returns, every buffer must be free. If bytes are still taken, the process entry
reports them on stderr and exits with status 70. Thus each test run is also a leak check.

> **Warning:** Isolation is per process (`SpawnOptions.isolated`, [SYSTEM](system.md)), not
> in the process. Do not run code that you do not trust in the process and call it isolated.
> The compiler, LLVM and the C runtime are trusted. None of them has had an independent
> security review.

## Windows

`x86_64-pc-windows-gnu` (Windows 10 1709+ x64, UCRT) builds with llvm-mingw:
`bin/gizlang tools/native/payload.giz build x86_64-pc-windows-gnu WORK` makes `libgizlang_runtime.a`, `target.o`
and the libraries from pinned archives, and the payload of a Windows toolchain release (the Linux one comes from the
same tool). The compiler's IR has no target triple and passes only scalars to the runtime, so the same IR is compiled
for Windows. A program that `giz build --target x86_64-pc-windows-gnu` makes is static. An installed Windows toolchain
runs as on Linux and macOS: `bin/gizlang.exe` holds only its entry, and `bin/gizlang.dll` holds the runtime, the SDK,
libuv, OpenSSL and SQLite. Tool plugins, domain libraries and the generations that `giz run` and `giz test` make are
DLLs that import from `gizlang.dll` and from each other by name. A copy of the host in another folder finds
`gizlang.dll` on `PATH`, where each process of the host puts its folder first, and `giz build` copies it beside the
program.

- One code path: `win32.h` gives the other files the POSIX names with their POSIX meaning (`openat` under a
  directory handle, `unlinkat` and `renameat` with POSIX semantics, `flock`, `posix_spawnp` handing the child only its
  three standard handles); `win32.c` implements them. Paths the runtime returns separate with `/`, and a capability
  path with `\` or `:` is refused (`fs.c valid_path`). TLS trusts the certificates of the system ROOT store.
- The task switch also saves `rdi`, `rsi`, `xmm6`–`xmm15` and the thread block's stack bounds (`task.c`).
- Not on Windows (`UV_ENOSYS`, or exit 2 for `GIZLANG_WORKERS`): `exec`, stream pairs, descriptor handoff over Unix
  sockets, the parent lifeline and worker processes. Tests run one after another in the process. Signals are `INT`
  and `TERM` only.
- Error codes: the SDK names Linux numbers (`sdk/core/system.giz`). An error from the runtime goes through
  `portable` (`runtime/system.c gizlang_error_portable`) once, where a native returns it, which maps libuv's codes (`UV_E*`, such as -4058) and the C
  runtime's `-errno` (`ENOTEMPTY` is 41, not 39) to those numbers, so `NOT_FOUND` and the other names match on every OS.
  `osError` and `failed` take a portable code and map nothing: a portable code mapped again changes on macOS.
- Host and process facts (memory, CPUs, caches, NUMA nodes, environment, usage), terminals, users, priorities and network
  interfaces come from each OS's interface in the runtime (`memory.giz`, `machine.c`, `system.c`), so the SDK reads no `/proc` or
  Linux record layouts. User and group ids are -1, and setting them is `UV_ENOSYS`, on Windows.
- Open: before a Windows release ships the DLL, `third-party` needs its rows: libuv, winpthreads and the
  mingw-w64 runtime.
- Checked on a Windows 11 guest: hello, files,
  directories, rename, removal, refused escapes, temporary folders, sleep, tasks, child processes and TLS to a public host.

## Status

- Source programs reach `heap.giz` and `value.giz` through `gizlang/memory`
  (`tests/language/programs/program-memory*.giz`).
- They reach `io.c` and `fs.c` through `gizlang/system`: files, directories, TCP, UDP,
  `Ready`, timers, standard streams and child processes (`tests/runtime/system/`).
