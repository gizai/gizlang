# runtime

The Gizlang native runtime (`runtime/*.c`, `runtime/*.h`, `runtime/*.giz`) and freestanding static Linux C library (`runtime/libc/`).

## Layout

- `runtime/memory.giz`, `runtime/memory.h`: mimalloc-style sharded page allocator, per-thread free lists, orphan adoption, and reference-counted buffer management (`gizlang_buffer_take`, `gizlang_buffer_grow`).
- `runtime/heap.giz`, `runtime/value.giz`: precise, non-moving, generational garbage collector and native Ref boundary with generation-stamped handles and zero conservative stack scanning. `runtime/census.c` formats its allocation-free fault census.
- `runtime/task.c`, `runtime/parallel.c`, `runtime/atomic.giz`: M:N cooperative task scheduler, bounded channels, cancellation, timers, and work-stealing `Task.parallel` thread pool.
- `runtime/io.c`, `runtime/fs.c`, `runtime/system.c`, `runtime/uring.giz`, `runtime/tls.c`: asynchronous I/O engine over `libuv` and Linux `io_uring`, plus TLS 1.3 client/server session management.
- `runtime/state.giz`, `runtime/live.giz`, `runtime/jit.giz`, `runtime/functions.c`: live code reload state migration (`gizlang_live_bind`), background kernel compilation, and LLVM JIT symbol loading.
- `runtime/isolate.c`, `runtime/process.c`: Linux user/mount/network/PID namespaces (`pivot_root`), Landlock filesystem confinement, seccomp-BPF syscall filtering, and cgroup v2 per-tenant resource limits.
- `runtime/cpython.c`, `runtime/napi.c`, `runtime/coroutine.h`: 8 MiB guarded coroutine bridges for CPython C extensions (`libgizpython`) and Node-API native addons (`libgiznapi`).
- `runtime/libc/`: freestanding C standard library (`core.giz`, `memory.giz`, `stdio.giz`, `pthread`, `loader.giz`, `net.giz`, `regex.giz`) used to link static Linux binaries without host `glibc` runtime dependencies.
- `runtime/bare.c`, `runtime/wasm.c`, `runtime/win32.c`: freestanding bare-metal targets (ARM, RISC-V, AVR), WebAssembly host bindings, and Windows platform layer.

## Documentation

- Internals: [Runtime internals](../docs/internals/runtime.md), [Memory model](../docs/internals/memory.md), [System contracts](../docs/internals/system.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
