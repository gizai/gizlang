---
title: Why Gizlang
description: "Why Gizlang rebuilds the stack in one native language for human and AI-agent engineering, the eight design decisions behind it, the measurements that test them, and how it compares with Mojo, Rust, C++, TypeScript, Python, Julia, Go, Zig, Swift and Java."
---
# Why Gizlang

For thirty years, software stacks grew by sedimentation. Low-level code was expensive to write and verify, so each
generation froze the layers below it and added compatibility layers on top: `glibc` wrappers, vendor C++ and CUDA
libraries, managed runtimes (CPython, V8, the JVM), ORMs, JSON bridges and client hydration frameworks. Each layer made
sense when human coding time was the scarcest resource. Together they cost runtime, memory and the ability to see and
change the whole system at once.

Coding agents have made writing and refactoring systems code cheap. That makes it practical to rebuild the stack in one
statically checked native language, and to win back what the layer boundaries cost. Gizlang is that rebuild. This page
explains why, what it decided, and how the decisions are measured. Exact rules are in the
[Language reference](reference/language.md); what runs on it today is in [Gizlang in Production](production.md).

## Origin

Gizlang did not start as a research language. Kyungtae Kim, the founder of Giz Inc. ([giz.ai](https://giz.ai)), has
built production software since 2000: enterprise monitoring systems, web and ERP frameworks, and 16 years at the head
of an enterprise software company. Running giz.ai, a self-funded AI service with 850,000+ accounts, made GPU and
inference cost the limit on what the service could offer, and maintaining a separate C++/CUDA fork for every new model
did not scale for one person.

So Kyungtae Kim directs a fleet of coding agents that build and refactor one shared language and toolchain instead.
Every change passes ownership and effect checks, test suites, reproducible benchmarks, and then giz.ai's live traffic.
If you find a soundness hole, a miscompile or a flawed benchmark, open an issue with a minimal reproduction.

## The problem it removes

- **Five runtimes per request.** One request in a typical AI product crosses TypeScript/React, Python, C++/CUDA, a Go
  or Rust service and SQL through an ORM. Each boundary duplicates schemas, copies or boxes memory, adds a build system
  (`npm`, `uv`/`conda`, `CMake`, `nvcc`, `Cargo`) and forces a cold restart to see a change.
- **Walls that stop optimization.** Profiles split across browser tools, Python profilers, `perf`, `nsys` and
  `EXPLAIN ANALYZE`, and no engineer or agent can refactor across Python, C++, closed CUDA libraries and a SQL planner
  in one pass. In Gizlang, pages, HTTP/3, SQL, GPU kernels, allocators and `libc` are one language, checked by one
  resident compiler (`giz check`, `giz live`) and traced by one CPU+GPU profiler (`giz profile`).
- **Code agents cannot keep.** New syntaxes have little LLM training data, and unchecked agent output becomes
  unmaintainable. Gizlang uses TypeScript's syntax, which models already write well, and adds checks that run without
  a human: `E_BORROW` aliasing rejection, `E_EFFECT` inferred effects, `giz structure` package ownership, hard memory
  budgets and sub-second `giz live` reload.

Gizlang grows together with four demanding systems whose bottlenecks shape the compiler, the memory model and the
kernel IR: `GizInfer` (giz.ai's inference fleet), `GizDB` (its analytics warehouse), `GizApp` and `GizGame` (the
web and game stacks behind gizstack.com and giz.ai/ai-game), and the experimental `GizOS`, an x86-64 kernel testbed
that is not open source yet ([Freestanding CPUs and GizOS](guides/hardware.md#freestanding-cpus-and-gizos)).

## Eight design decisions

### 1. TypeScript syntax, compiled natively

Gizlang uses TypeScript's notation (records, discriminated unions, control-flow narrowing, generics, `using` blocks,
TSX-like markup) instead of a new syntax or a Python superset. TypeScript's static subset maps cleanly onto
fixed-width machine values (`i64`, `f64`, `u8`, `bool`), unboxed aggregates and static dispatch; Python's core
semantics (unbounded integers, mutable class dictionaries, import-time code) do not.

`.giz` files add native extensions (`mut` parameters, `T throws E`, `.ghtml` templates, inline GPU kernels). `.ts`
modules written to the shared subset compile through LLVM and also run unchanged on Node.js, Bun and Deno
([TypeScript compatibility](reference/typescript.md)).

### 2. Values without garbage collection or lifetime annotations

- **Values.** Records, unions, tuples, strings, `bytes` and `Vec<T>` are values with a non-atomic reference count
  inside one single-threaded `World`. A value is changed in place when nothing else holds it and copied only when
  shared.
- **`mut` and `E_BORROW`.** A function that changes its caller's value declares a `mut` parameter, which becomes a
  `noalias` pointer in LLVM. Passing the same place as `mut` and as another argument is a compile error.
- **`Ref<T>` for shared identity.** Graphs and stateful services use `class` (`Ref<T>`), kept in a per-World
  mark-sweep heap with generation-checked handles. `Ref<T>` cannot cross threads, so there are no data races and no
  atomic reference counting.
- **Deterministic cleanup and memory limits.** `using` releases files, sockets and GPU memory in order. Process and
  cgroup memory budgets (`GIZLANG_MEMORY_LIMIT`, `Memory.budgeted`) fail with fault `R011` before the OS kills the
  process ([Memory architecture](internals/memory.md)).

```typescript gizlang
type Batch = { id: string; scores: Vec<f64>; };

function normalize(batch: mut Batch, scale: f64): f64 throws string {
    if (scale <= 0.0) { throw "scale must be positive"; }
    let sum = 0.0;
    for (const i of range(0, batch.scores.length)) {
        batch.scores[i] = batch.scores[i] / scale;
        sum += batch.scores[i];
    }
    return sum;
}

function main(): void {
    let current = Batch("step-1", [10.0, 20.0, 30.0]);
    const snapshot = { ...current };
    try {
        const total = normalize(current, 10.0);
        console.log(`${string(total)}:${string(snapshot.scores[0])}`);
    } catch (err) {
        console.log(err);
    }
}
```

The compiler rejects an alias of a `mut` argument with no lifetime syntax:

```typescript gizlang error=E_BORROW
function appendFrom(dst: mut Vec<i64>, src: Vec<i64>): i64 {
    dst.push(src.length);
    return dst.length;
}

function main(): void {
    let items: Vec<i64> = [1, 2, 3];
    console.log(string(appendFrom(items, items)));
}
```

### 3. Typed errors without unwinding, inferred effects, uncatchable faults

- **`T throws E`.** A throwing function writes its error to a status word its caller provides and returns normally;
  there is no unwind table, so error paths cost the same as any return.
- **Inferred effects.** The compiler infers I/O, failure, console, state and suspension effects across the call graph
  and enforces rules such as no I/O inside `Task.parallel` workers (`E_EFFECT`).
- **Faults.** Out-of-bounds indexing, integer overflow, exhausted memory budgets and failed assertions stop the
  program; they neither corrupt memory nor turn into catchable exceptions ([Language reference](reference/language.md)).

### 4. A self-hosted compiler and stateful live reload

The compiler ([`compiler/`](https://github.com/gizai/gizlang/blob/main/compiler/README.md)) is written in Gizlang with no external package dependencies and
proves itself with a two-stage LLVM bootstrap (`bin/gizlang bootstrap`). Its front end is small and stays resident, so
`giz live` recompiles an edited module in tens to hundreds of milliseconds and swaps the new machine code into the
running process. Module state survives the swap, and an invalid edit is rejected without dropping open HTTP or
WebSocket sessions ([Compiler internals](internals/compiler.md)).

### 5. Its own C library, World tasks and capabilities

Gizlang ships a freestanding C library written in Gizlang (`runtime/libc/`), so Linux binaries are static with no
`glibc`, and include their own ELF loader, TLS 1.3, QUIC and `io_uring` batching ([Runtime internals](internals/runtime.md)).

- **Concurrency.** Each `World` runs cooperative stackful tasks over single-threaded data with no locks between
  suspension points, can record and replay a run (`--record`, `--replay`), and uses `Task.parallel` for data
  parallelism across cores.
- **Capabilities.** OS authority comes from `System` and `Dir` handles and per-package `native` and `imports`
  declarations; `SpawnOptions.isolated` sandboxes a child with Linux namespaces, Landlock and seccomp, the macOS
  sandbox, or Windows job objects.
- **Bare metal.** The same compiler builds firmware for ARMv6/v7/AArch64, RV32/RV64, Xtensa LX7 and AVR, and x86-64
  kernels (`--emit-kernel`) ([Freestanding CPUs and GizOS](guides/hardware.md#freestanding-cpus-and-gizos)).

### 6. An open GPU compiler for NVIDIA, AMD and Apple

GPU compute is not handed to closed C++ libraries or a Python JIT. [`hw/kernel.giz`](https://github.com/gizai/gizlang/blob/main/hw/kernel.giz) and
[`hw/gpu.giz`](https://github.com/gizai/gizlang/blob/main/hw/gpu.giz) are an Apache-2.0 kernel compiler and driver loader written in Gizlang:

- **One kernel IR** (`hw/kernel/ir.giz`) for vector math, warp collectives, shared memory, matrix tiles, low-bit
  formats (E4M3, NVFP4/MXFP4, I8, I4), tensor-memory loads and system-scope atomics.
- **Three back ends from one source:** NVIDIA PTX for `sm_80` to `sm_120a` (Ampere `mma.sync`, Hopper `wgmma` and TMA,
  Blackwell `tcgen05` and FP4 MMA), AMD GPU LLVM IR for RDNA 3/4 and CDNA 2/3/4, and Apple Metal.
- **Multi-GPU without NCCL.** [`hw/gpu/mesh.giz`](https://github.com/gizai/gizlang/blob/main/hw/gpu/mesh.giz) implements peer-to-peer AllReduce and All-to-All
  kernels that run inside CUDA and HIP graphs, plus moving idle models out of GPU memory and back.

### 7. Use existing C, C++, JavaScript and Python in process

- **C and C++.** `import { fn } from "./lib.c"` (or `.cpp`) reads the source through Clang and maps structs, classes,
  `std::string` and exceptions with no hand-written wrappers ([C and C++](guides/c-cpp.md)).
- **`gizvm`.** `.js`, `.ts`, `.py`, `.wasm` and `.lua` imports run in process on Gizlang's own VM, with Node standard
  library compatibility, WebAssembly SIMD, native `.node` addons (`libgiznapi`) and CPython 3.15 extension wheels
  (`libgizpython`), and no separate Node.js or Python install ([Polyglot VM](internals/vm.md)).

### 8. One typed declaration for storage, UI and agents

One `Shape`, `Policy` or `Operation` is the contract for persistence, transport, screens and AI agents
([Models and policies](guides/model.md), [GizApp](guides/app.md)):

- **Storage and policy.** Parameterized SQL for several dialects, binary wire codecs, and row and field
  authorization checked before data leaves the store.
- **Live views.** `.ghtml` markup compiles to native functions and sends small DOM patches over one WebSocket (`/_s`)
  when the data changes, with no client framework to hydrate.
- **Surfaces and tools.** The same binary drives WebGPU desktop and browser builds (`Surface`), terminal UIs, an
  embeddable HTML5/CSS engine (`@giz/browser`) and JSON-Schema-checked agent tool contracts (`/_contract`).

## Measurements

Each row below is a recorded result in [`bench/results`](https://github.com/gizai/gizlang/tree/main/bench/results) with its date, machine and method, and
[Benchmarks](operations/benchmarks.md) explains how to reproduce a run. Rows where another tool is faster stay in the
table.

| Claim | Measured (both sides on the same machine) | Result |
| --- | --- | --- |
| C and Rust speed without lifetimes | LangArena runtime score, 50 programs (higher is better): **Gizlang 90.7**, Rust 90.6, C 90.2 | [`compiler/langarena`](https://github.com/gizai/gizlang/blob/main/bench/results/compiler/langarena.json) |
| Live native reload | Edit to response, p50: **53 ms** at 800 lines, 436 ms at 100,000 lines; a production deploy reaches an open page in **1.86 s** | [`compiler/live`](https://github.com/gizai/gizlang/blob/main/bench/results/compiler/live.json) |
| Cheap task switches | 1M switches among 100 hot tasks: **18 ms** vs Go 1.22's 73 ms. Memory per task at 100K tasks: 4.4 KB vs Go's **2.5 KB** | [`runtime/tasks`](https://github.com/gizai/gizlang/blob/main/bench/results/runtime/tasks.json) |
| Web without a JavaScript runtime | TechEmpower's Express, Fastify and Nest tests on Node, Bun and Deno against Gizlang's native server: **2.0–5.6×** JSON, **3.4–24.6×** one-row DB, **3.8–19.2×** 12-row HTML | [`app/frameworks`](https://github.com/gizai/gizlang/blob/main/bench/results/app/frameworks.json) |
| Server-rendered pages | A thread page on one CPU: **25×** Next.js 16 (5,501 vs 217 req/s) | [`app/app`](https://github.com/gizai/gizlang/blob/main/bench/results/app/app.json) |
| An HTTP server near nginx | **94–99%** of nginx on plaintext, `304` and reverse proxy, ahead on TLS 1.3; behind on static files (45–81%) and gzip (31%) | [`app/http`](https://github.com/gizai/gizlang/blob/main/bench/results/app/http.json) |
| One analytical and transactional DB | Against DuckDB: **1.95×** faster on ClickBench 10M, 1.37× SSB SF10, 1.15× TPC-H SF10 (geometric means). Against PostgreSQL 16 on `pgbench` TPC-B: **1.98×** at 16 clients, 0.89× at 1 client. **28,178** acknowledged commits intact after `kill -9` | [`db/clickbench`](https://github.com/gizai/gizlang/blob/main/bench/results/db/clickbench.json) · [`db/ssb`](https://github.com/gizai/gizlang/blob/main/bench/results/db/ssb.json) · [`db/tpch`](https://github.com/gizai/gizlang/blob/main/bench/results/db/tpch.json) · [`db/pgbench`](https://github.com/gizai/gizlang/blob/main/bench/results/db/pgbench.json) · [`db/reliability`](https://github.com/gizai/gizlang/blob/main/bench/results/db/reliability.json) |
| A key-value store | 16-pipelined synced `SET`: **1.30×** Redis 7.4 and Valkey 8.1; restart with 100K keys 82 ms vs Redis 59 ms | [`db/kv`](https://github.com/gizai/gizlang/blob/main/bench/results/db/kv.json) |
| LLM serving without Python | One RTX 5090, Qwen3.8-27B NVFP4: **142 tok/s** for one chat, **1,024 tok/s** for eight, a fact found in a 500K-token prompt. One 4070 Ti SUPER, Qwen3-4B: 75 tok/s a chat vs vLLM 72 and MAX 70; at 16 chats vLLM leads (832 vs 732 tok/s in total) | [`ai/llm`](https://github.com/gizai/gizlang/blob/main/bench/results/ai/llm.json) · [`ai/serving`](https://github.com/gizai/gizlang/blob/main/bench/results/ai/serving.json) · newer runs on [GizBench](https://bench.gizstack.com) |
| An agent harness | Terminal-Bench 2.1, 89 tasks, same model and containers: **68.5%** (medium) and **77.5%** (xhigh) vs Codex CLI's 57.3% and 59.6%, with 44% fewer input tokens and 19% less time (medium) | [`agent/terminal`](https://github.com/gizai/gizlang/blob/main/bench/results/agent/terminal.json) |

## How it compares

| Language | Build and live reload | Memory and safety | Concurrency | GPU and bare metal | Scope |
| --- | --- | --- | --- | --- | --- |
| **Gizlang** | Self-hosted LLVM AOT; stateful native `giz live` | Value CoW, `E_BORROW`, thread-isolated `Ref<T>`, `using`, memory budgets | Cooperative World tasks (`io_uring`), replay, `Task.parallel`, OS sandbox | Own kernel IR to PTX, AMD GPU and Metal; multi-GPU collectives; firmware and kernels | HTTP/3, typed SQL, `.ghtml` live UI, WebGPU, Clang C/C++ import, embedded JS/TS/Python/Wasm/Lua VM |
| **Mojo** | MLIR AOT and JIT; no stateful hot swap | Value ownership with origins (lifetimes) | Async tasks and SIMD/GPU parallelism; Python orchestrates | MLIR GPU kernels (NVIDIA, AMD, Apple); MAX adds other accelerators | Numerics and AI kernels; Python for the rest |
| **Rust** | LLVM AOT; multi-second rebuilds | Ownership with lifetimes, `Send`/`Sync` | `async` state machines (Tokio) and shared OS threads | Strong bare metal; GPU through separate crates | Large crate ecosystem; web UI and SQL are separate tools |
| **C++ 20/23** | Clang/GCC/MSVC/NVCC AOT; header rebuilds | Manual, RAII, smart pointers; undefined behavior on misuse | OS threads, atomics, coroutines | CUDA and HIP, one toolchain per vendor; full bare metal | Universal native ABI; no shared schema or web layer |
| **TypeScript** | V8/JSC JIT; reload drops state or uses HMR | Boxed objects, tracing GC | Event loop, `Worker` message copies | WebGPU bindings or C++ addons | npm ecosystem; needs an ORM, bundler and a separate AI backend |
| **Python** | Interpreter plus C/CUDA extensions | Boxed objects, refcounting and cycle GC | `asyncio`, GIL or free-threaded builds, processes | Through PyTorch, Triton or JAX | The AI research ecosystem; packaging and latency cost in production |
| **Julia** | Multiple-dispatch LLVM JIT, optional sysimages | Tracing GC | Green tasks and threads over a shared heap | `CUDA.jl`, `AMDGPU.jl`, `Metal.jl`; no bare metal | Scientific computing; large footprint for services |
| **Go** | Fast AOT compiler; no hot swap | Concurrent tracing GC, nil pointers | Preemptive goroutines and channels | TinyGo subset; GPU only through `cgo` | Cloud and network services |
| **Zig** | Self-hosted and LLVM AOT, fast incremental builds | Explicit allocators; no static temporal safety | Explicit threads | Excellent cross-compilation and C import; little GPU | A C replacement and cross-compiler |
| **Swift** | SIL and LLVM AOT | Value CoW with atomic ARC | `async`/`await` and actors | Metal; little Linux GPU or bare metal | Apple platforms first |
| **Java / GraalVM** | HotSpot/Graal JIT or Native Image AOT | Generational tracing GC | Virtual threads over a shared heap | JNI/Panama or TornadoVM; no bare metal | Enterprise middleware, Truffle languages |

## When to choose something else

Gizlang is young, and other tools are the better choice in many places.

- **Mojo and MAX** if your team works inside a Python AI serving pipeline, relies on compile-time autotuning over MLIR,
  wants MAX's packaged model architectures, or targets accelerators that `@giz/hw/kernel` does not emit (TPUs,
  Trainium, NPUs). Mojo's standard library centers on numerics, memory and Python interop; Gizlang instead covers the
  whole product, from ring-0 kernels and HTTP/3 to SQL, live web pages and GPU kernels, with no host language above it.
- **Rust** if you need hard real-time latency with no reference counting at all, zero-copy borrows shared across OS
  threads (`rayon`), or mature specialized crates (embedded HALs, cryptography, Linux kernel modules). Gizlang trades
  cross-thread borrows for no lifetime annotations, sub-second live reload and one stack from page to GPU.
- **C++ and CUDA/HIP** for multi-million-line template codebases, closed vendor libraries (CUTLASS, cuDNN, TensorRT,
  rocBLAS), PTX instructions `@giz/hw/kernel` does not expose yet, or engines such as Unreal. Gizlang can import your
  C++ directly, so the two can share a codebase.
- **TypeScript on Node, Bun or Deno** for client-heavy React/Next.js apps, dynamic metaprogramming (`eval`, runtime
  prototype changes, proxies), or V8-isolate edge platforms such as Cloudflare Workers. Static `.ts` modules can run on
  both.
- **Python** for notebook research, the PyPI scientific catalog (`scipy`, `scikit-learn`, `jax`, `transformers`), and
  large distributed pre-training on PyTorch. Gizlang can still import `.py` files and CPython wheels in process.
- **Julia** for interactive numerics, differential equations (SciML) and symbolic-numeric work, where open multiple
  dispatch matters more than binary size and tail latency.
- **Go** if your team lives in the Kubernetes and cloud-native Go ecosystem or needs preemptive scheduling of
  uncooperative CPU loops over a shared heap.
- **Zig** for manual, allocator-threaded C-replacement code with no reference counting and `zig cc` as a build tool.
- **Swift** for iOS, macOS, watchOS and visionOS apps on Apple's frameworks.
- **Java and the JVM** for large Spring and Kafka systems and multi-gigabyte shared-heap services tuned around ZGC.
