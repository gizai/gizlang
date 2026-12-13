---
description: "How the compiler works: its modules, the bootstrap from the seed, golden cases and the build cache."
---
# Compiler

The compiler is the Gizlang package `compiler/`. Its `package.json` names each module (no sha256:
git owns the bytes). The compiler has one entry, `compile(input: bytes, w: MutableView<i64>, out: MutableView<u64>): i64`.
It changes source, a canonical graph or a package into LLVM IR or a diagnostic. The compiler's main
(`runtime/compiler.giz`, Gizlang in the runtime package) only reads files, allocates the workspace and writes the result.

`--emit-target CPU-OS INPUT -o OUTPUT` (or `--emit-target-package`) emits a normal process with an explicit machine
target, using the same `CPU-OS` names as `--emit-runtime-package`. The CLI passes a static Linux build's CPU here
before linking. An `@Asm` operation selects that CPU's annotation; a missing variant or an untargeted hosted call
executes a trap. Unsupported instructions never become undefined behavior that can erase the caller's effects.

## Contents

1. [Pipeline](#pipeline)
2. [Generated code](#generated-code)
3. [Workspace and limits](#workspace-and-limits)
4. [Driver](#driver)
5. [Stable names](#stable-names)
6. [Native and live units](#native-and-live-units)
7. [Edits](#edits)
8. [Bootstrap](#bootstrap)
9. [Tests](#tests)
10. [Canonical graph](#canonical-graph)

## Pipeline

| Stage | Modules |
| --- | --- |
| Scan bytes into tokens. | `lexer` |
| Parse source into nodes. | `parser`, `syntax` (node arena) |
| Or import a `.gizgraph`. | `graph`, `json`, `index` |
| Or load a package (two passes, refer to [Packages](#packages)). | `package`, `integrity` (sha256) |
| Add the SDK modules that a program imports. | `sdk/package.json` only: `sdk_sources` reads the names from the bundle |
| Resolve modules, imports and exports. | `modules` |
| Specialize generics. Then check types, effects, borrows, contracts and constants. | `specialization`, `checker`, `queries`, `types` (questions about a checked type or place, which the back end and the tools ask too), `narrow` (what a test proves about a local: a held Option, a union case), `effects` (the fixed point of effect masks, the rows that bound them, and the checks after the bodies), `derive` (the functions the compiler writes for a type: JSON, shown, `_kind_name`, enum names), `native_module` (the native boundary: C and runtime declarations, their grants, native modules) |
| Lower markup (TSX) to `gizlang/html` calls on a hidden buffer, when the checker gets to it. | `markup` |
| Emit LLVM IR. | `llvm` (programs, functions, statements and the recursive expression emitter), `emit` (shared emit pieces), `managed` (rooting), `heaptype` (heap types, layouts, trace), `places` (in-place analysis), `runtimecall` (runtime and C calls), `ownership` (buffers and frames), `entry` (process main, test runner, live link, host exports), `ir`, `text` |
| Generate only the internal functions that the module's text names (`llvm` `emitReached`, after the entries: what each one names follows it), then remove the globals that nothing reaches. A process and a test program are closed: every function but their entries is internal. A live generation's units call one another, so its functions stay global and all are generated. | `llvm`, `prune` |
| Or print source, or plan. | `projection`, `facts` (what the check recorded) and `factreply` (its reply) |
| Answer a request: entry, tool protocol, edits, the resident check, error names and text, inspection. | `driver/`: `main`, `transaction`, `resident`, `explain`, `inspection` |

The modules import one way: none imports a module that imports it (`bin/gizlang structure`). The core (`compiler/`) holds
the stages. The driver (`compiler/driver/`, package `compiler-driver`) answers requests on the core, and no core module
imports it. The back end imports in this order: `ir`, `ownership`, `managed`, `emit`, then `heaptype` and `places`,
then `runtimecall`, `entry` and `llvm`. None of them imports the `checker`. A question that a lower
module asks about checked code (a type, a field, a place) lives in `types`, not in the `checker` that answers it.

A builtin is one row in `builtins` (`builtinRow`): its family, shape, lanes, effect, lowering and the operation
name that the back end spells (an LLVM intrinsic, a target instruction or a runtime function). The checker, `llvm`,
`runtimecall`, `managed` and `projection` read the row; none of them keeps its own list of builtin names or ranges of
ids. Byte scans (a listed word, `sameBytes`, eight bytes a step) belong to `lexer`, the module without imports.

### Markup lowering

1. The lexer scans markup with its tag and children states. A `<` opens a tag only where an
   expression can start.
2. The parser makes a `NODE_ELEMENT`. A component tag is already a call. The parser declares a
   hidden `let` buffer before the statement that holds the element.
3. The checker changes each element in place into `markupOpen`, `markupText`, `markupChild`,
   `markupAttribute` and `markupClose` calls on that buffer. It joins the fixed parts into
   `FLAG_MARKUP` literals in scratch nodes. It keeps the element as written in word 13, for
   projection.
4. After this step, only ordinary calls and string literals remain.

### JavaScript entry

A JavaScript program, and a TypeScript program outside a Gizlang project, is not compiled: it runs on the VM
([VM](vm.md), `vm/`), as a Python program does. A `.ts` file of a Gizlang project is Gizlang source and compiles
statically ([TYPESCRIPT: TypeScript files](../reference/typescript.md#typescript-files)).
`giz FILE.js` (`.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`, an npm bin, or a folder with a package `main`) builds the
VM and runs the script; `giz build FILE.js -o app` writes the VM with the files of the script's project. Node's
own `lib/` runs on the VM over the bindings in `vm/node/`. The speed plan is in JS server ecosystem and
[the final design note](vm.md).

**Checks.**

- test262, by section.
- The top 1,000 npm packages, each with its own test suite, published per package. The target is a pass rate of about
  100%.
- For each package: the speed against Node and Bun.

### Python entry

A Python program is not compiled: it runs on the VM ([PYTHON](../guides/javascript-python.md), [VM](vm.md)). `build FILE.py` is refused.

### JVM entry

Status: design. Nothing is built yet. Java and every JVM language (Kotlin, Scala, Clojure)
enter as **bytecode**: class files and JARs from Maven Central, Gradle or Maven builds. The ecosystem ships bytecode,
not source, so one front end covers all of them. It uses the same pipeline as the
[JavaScript entry](#javascript-entry): one front end, profiles, guards, generic bodies and live tier-up.

**Requirements.**
1. **Run unchanged.** `giz run app.jar`, or a Maven or Gradle project, runs as HotSpot runs it (Java 21 and 25
   LTS), with Spring Boot, Quarkus and Micronaut apps unmodified.
2. **Import from Gizlang.** `import {Lists} from "maven:com.google.guava:guava"` gives typed, direct calls, with the
   types taken from the class files.
3. **Speed and footprint.** HotSpot's peak throughput, with native-image's start time (milliseconds) and memory,
   and no warm-up.
4. **No configuration.** Reflection, resources, proxies and serialization work without hand-written configuration
   files.

**What we take and what we overcome.**

| System | Take | Overcome |
| --- | --- | --- |
| GraalVM Native Image | Closed-world AOT; heap snapshot at build time; instant start and a small footprint | Reflection, JNI, proxy and resource configuration by hand or by a tracing agent; long builds; lower peak than HotSpot without PGO; dynamic class loading refused. We take the profile from the project's own tests automatically, keep generic bodies for what the profile missed, and load new classes as live units. |
| HotSpot C2 | Speculative specialization (class hierarchy analysis, inline caches, escape analysis) gives top peak | Warm-up, JIT memory, deoptimization machinery. We specialize ahead of time under guards and tier up by live swap. |
| Project Leyden, CRaC, OpenJ9 AOT cache | Shift work to build time; keep the trained state | They stay on the JVM, and CRaC needs checkpoint discipline. We compile to native once and keep the state through `gizlang/live`. |
| TeaVM, J2ObjC, Kotlin/Native | Bytecode or source to another target works | Partial class libraries and different semantics. We compile OpenJDK's own class library from bytecode, so the semantics are the JDK's. |

**Design.**
- **Class library.** `java.base` and the rest of OpenJDK's library compile from OpenJDK's own class files (GPLv2 with
  the Classpath Exception, which allows linking with our runtime). A small native layer replaces HotSpot intrinsics
  and JNI calls with Gizlang SDK calls (files, sockets, threads, time).
- **Objects and dispatch.** Classes have fixed layouts, so fields are direct offsets. Virtual and interface calls are
  devirtualized by class hierarchy analysis over the closed world, under a guard that a newly loaded class
  invalidates (an epoch, as for JavaScript prototypes).
- **Dynamic features.**
  - **Reflection and `MethodHandle`:** metadata is kept for the classes that the profile or any string-constant
    analysis reaches; for all others it is generated lazily.
  - **`invokedynamic`:** lambdas and string concatenation are resolved at build time; the other bootstrap methods run
    once and are cached.
  - **Dynamic proxies:** generated as live units.
  - **Class loading:** `Class.forName` and custom class loaders load bytecode at run time as live units through the
    same compiler.
- **Memory and threads.**
  - The Java Memory Model (volatile, final fields, happens-before) maps to atomics.
  - `synchronized` uses thin locks that inflate under contention.
  - Virtual threads lower onto Gizlang tasks; platform threads onto system threads.
  - The collector keeps weak, soft and phantom references and `Cleaner` with Java semantics; `finalize` is
    supported where code uses it.
- **Native code.** JNI and the FFM API (`java.lang.foreign`) call through `gizlang/native`.
- **Cache and prebuilt.** Keyed by artifact hash, the dependency lock (Gradle or Maven), compiler, target and profile.
  gizstack.com serves prebuilt units for Maven Central artifacts that are licensed for it, as for npm.

**Checks.**
- OpenJDK's jtreg tests, by area. The JCK is licensed separately: we do not claim "Java SE compatible" without it.
- The top 1,000 Maven Central artifacts' own tests.
- Spring PetClinic and Quarkus quickstarts run unmodified.
- DaCapo and Renaissance against HotSpot and GraalVM Native Image, for start time, memory and throughput,
  measured alternately on one machine.

### Host libraries

Status: design (Biseo for the language maintainers). It holds for JavaScript, Python and the JVM alike. Each ecosystem's
standard library has the same three parts: code in the language itself, a native boundary, and C or C++ below that
boundary. Each part gets one answer, the same for the three languages.

| Part | Node | CPython | OpenJDK | Answer |
| --- | --- | --- | --- | --- |
| Library code in the language | `lib/*.js` (MIT) | `Lib/*.py` (PSF) | class files (GPLv2 + CE) | Compiled unchanged. Fetched by version and hash, never copied into the repository or edited. Its own tests are the measure. |
| Native boundary | `internalBinding(name)` | C modules (`_io`, `posix`, `_hashlib`, `zlib`, `_socket`, …) | JNI natives, HotSpot intrinsics | One thin adapter per binding, onto the Gizlang SDK. The only native code written for a language. |
| C/C++ below the boundary | V8 bindings, libuv, OpenSSL, zlib, llhttp, ada, simdutf, c-ares, nghttp2, brotli | libc wrappers, OpenSSL, zlib, expat | HotSpot, libjava | Not compiled. Each one duplicates an SDK capability. |

Node's JavaScript dependencies that its lib requires as `internal/deps/...` (undici for fetch, Request, Response, Headers,
WebSocket and EventSource; acorn; minimatch) are library code too: fetched with lib/ at the same commit and placed where
js2c places them (tools/cli/bundle.giz `nodeLibrary`).

**Why.**
- *One implementation per capability.* Files, processes, sockets, TLS, HTTP, time, randomness, hashes, ciphers,
  compression, text codecs (UTF-8/16, base64, hex) and the WHATWG URL parser live once in the SDK, in Gizlang.
  Three languages share them, and the SDK's own programs use them too. A capability the SDK lacks (RSA and
  ECDSA, HTTP/2) is added to the SDK once. It is never added to one language's layer.
- *The library's semantics come from the library.* The APIs, argument validation, error codes and messages, and event
  order come from Node's or CPython's or OpenJDK's own code, by construction. A rewrite chases them one bug at a time.
  Node's error codes and messages are what npm packages test against.
- *The C below the boundary is not reused.* Node's `src/` is written against the V8 API. Its dependencies each duplicate
  an SDK capability, so compiling them would give two implementations of each capability and a C toolchain in
  every user's build.
- *Python and Java need nothing new.* A Python or Java adapter maps its own boundary onto the same SDK calls. Marshalling
  is one compiler rule per language, not hand code per function: bytes to `Uint8Array`/`bytes`/`byte[]`, strings,
  numbers, and an `IoError` to the language's exception with errno, code, syscall and path.

**Speed.** The library code costs nothing extra, for four reasons.
- Node's `primordials` are frozen copies of builtins, and the world is closed. The compiler binds them as intrinsics:
  `FunctionPrototypeCall(f, x)` becomes a direct call, with no guard.
- Hot work (codecs, hashing, compression, file and socket I/O) runs in SDK code.
- Dead code goes at link time: a program keeps only the library functions it reaches.
- Node's library runs on the VM, which boots it at the first builtin `require` or Node global ([VM](vm.md)).

**Not done.**
- The hand-written Node API layer is not kept. A JS shim of `fs`, `stream` or `buffer` is a second implementation of
  Node's semantics. Node's `lib` runs over `vm/node/`.
- V8 (see Embedded V8 above), and any C dependency, unless a measured gap remains after the SDK path.

**Order.** Each step is accepted by the library's own tests.
1. Node's library boots lazily on the VM (built).
2. The Node loader: `internal/*` resolution, `primordials`, `internalBinding` adapters for `path`, `events`,
   `util`, `buffer`, `string_decoder`, `url`, `fs`, `os`, `process_methods`, `crypto` (hashes), `zlib` and `spawn_sync`.
3. Node's `test/parallel` for those modules, then the top npm packages' own suites.
4. The remaining adapters: `tcp_wrap`, `tls_wrap`, `http_parser`, `cares_wrap`, `fs_event_wrap`, and `worker`.
5. CPython's C modules and OpenJDK's natives over the same SDK calls.

## Generated code

The emitted IR states what the language guarantees, so LLVM can drop checks that cannot fail:

- **Status.** The failure status is clear on entry, and no other pointer reaches it (`llvm.assume`, `noalias`), so a
  status check on a path with no call folds away. A call to a function that cannot fail (no `fail`, `io` or `console`
  effect, outside every call cycle) has no status check after it. Failure branches carry `llvm.expect`, so code after
  several checks keeps its frequency and its small calls are still inlined.
- **Stack.** A function outside every call cycle does not check the stack: recursion always passes through a function
  that does. A function on a cycle compares its frame address with the stack floor.
- **Arithmetic.** After its overflow check, an operation is `add nsw` (`nuw` for unsigned), so value ranges flow
  through it and a contract's bound removes the index checks it implies. A length is non-negative.
- **Aliasing.** A `mut` parameter is `noalias`, so its fields stay in registers across stores.
- **Ownership.** A read takes no reference; a binding of a place borrows when nothing writes the place while it
  lives, a record with functions or Refs too (its own root slot holds a copy of the cell, never owning it, and is cleared at the end of its scope: endLocal); only a consumer (a stored field, an element, a returned value) takes one. The release on a drop and the
  uniqueness check before an element write are inline (count 1: nothing to do); freeing a last reference and copying a
  shared buffer are out-of-line calls. In a loop, `p.f[i] = x` checks the uniqueness of `p.f` once before the loop
  when nothing in the loop can share it.
- **Faults and `finally`.** A fault is a status that the caller of each call tests; a function leaves by its one exit
  block, which drops its frame. Inside a `try` block with a `finally`, a fault leaves to the pad of the block's guard
  (`faultExit`): the pad holds the status, clears it and sets the guard's failed flag, so the failure copy of the block
  runs as after a failure. Right after the copy, before its rethrow, a held fault goes on, to the pad outside or to the
  exit (`resumeFault`). A jump out of the copy (a return, a throw, a break or continue to a loop outside it) lets
  the held fault go on first (`resumeCopies`): no statement takes a fault. The JavaScript back end keeps the fault of
  the try block and throws it again after the `finally` block (projectTry). An instance of a generic function has
  the same handler: a clone keeps the dead handler of
  the dispatch (`cloneSingle`). The failure copy shares no temporary slot with the statements before it (`holdSlots`): their
  slots hold what the fault left, and the exit drops it. A copy of the block that a jump runs leaves to the pad
  outside its guard. A freestanding image has no pad: a fault ends it at the function's exit.
- **Layout.** The cases of a union share storage, and dup and drop look only at the active case. A record of more
  than six words passes by pointer; a local or an element passes where it is.
- **Constants.** A Vec literal of constants is a static global, like a string literal. In live code, an owned
  reference leases its module. Capture-free function values use the same counted static-buffer protocol.
- **Inlining.** A program or a test program is one module whose functions are internal. A runtime operation is split into a small inline
  common case and an out-of-line rest (`concat`, `push`).

## Workspace and limits

All compiler data is in one `i64` workspace:

- A header of `WORKSPACE_HEADER_WORDS` words.
- Four words for each token.
- Nodes of 16 words: kind, token, type, a, b, c, d, next, binding, flags, scope, emitted, and
  four words specific to the kind.

`compiler/layout.giz` names each header slot, node kind, flag and error code. **Read it before
you read any other module.**

- Checker and lowering loop stacks, graph import depth, projection traversal, and inspection
  counters and indexes have separate header slots.
- The preparation step clears the full header for each request. Each phase initializes its
  own scratch area when it starts.
- Tokens stay indexes into the token table. Node identities stay aligned arena offsets. The
  named syntax owners access them.
- The program (header, tokens and node arena) is one flat view. A request starts again by
  clearing the header, and any word can hold a node identity.
- Code reads and writes a node word only through its accessor. `syntax.giz` owns each word that
  more than one pass reads (`a`, `next`, `resolvedTo`, `literalDatum`, and the others). It also
  owns the moves of whole nodes: `copyNode`, `copyAlone`, `becomes` and `clearNode`. A word that
  only one pass uses is a named constant in that pass, such as `FLATTENED` in `runtimecall.giz`.
  A raw offset outside these owners is a defect.
- Native layout queries use `ir.giz`'s existing `naturalSize`, `naturalAlign` and `naturalOffset`. The checker validates
  fixed unmanaged fields and contracts, and direct lowering and module-constant folding share `layoutQuery`.
  Queries remain semantic calls in canonical source; projecting a program never removes a layout contract.
- Nodes and types live only in the arena. A pass may keep a scratch list (`Vec`) of arena offsets or spans for
  the length of one request, such as the docs of `wasDocs`; it never holds program state across requests. The
  compiler never recurses past fixed depth limits (`E_LIMIT`).
- A compiler function that can fail declares no `throws`. It calls `fail(w, E_x)` (or `failAt`, `failLimit`): the
  first error goes to `W_ERROR`, with `W_ERROR_TOKEN`, `W_FUNCTION` and the `W_DETAIL` slots, and the call returns 0.
  The caller tests `w[W_ERROR]`. This is the one exception to the `throws` rule of the contributor guide: a check
  goes on after an error to report up to 20 (`checkBlockBody`), which an unwinding throw cannot do, and an error is
  words of the workspace, not an allocated value. The tools and the SDK use `throws`.
- For this reason, the compiler has its own small text, JSON, hex and Base64 readers (`text`,
  `json`, `lexer.hexValue`). The SDK readers allocate and grow values, and the workspace does
  not permit this. Each reader exists one time in the compiler.

### Driver limits

| Limit | Value |
| --- | --- |
| Input | 16 MiB |
| Selected source | 16,000,000 bytes |
| Workspace | 128,000,000 `i64` words |
| Files in package selection and transport | 1,024 |
| Fields in a record or in one union payload | 64. Union cases share payload storage, so their total field count is not limited by this value. |
| Nesting depth | 16 |
| Output | Starts at 128,000,000 words |

- The output grows only when the shared text codec requests a precise capacity. The host
  checks the growth arithmetic and allocation, then compiles the same immutable input again.
  A semantic `E_LIMIT` failure never causes growth.
- A record-limit diagnostic names the type or case, the measured count and the limit.
- The flattened size of a record or a union is not limited. A record value is one LLVM aggregate. A
  union is a tag word and the words of its largest case. A read or a write of a case field that is a
  record goes through a slot of the union type in the entry block of the function (`ir.giz`
  `unionSlot`): one store, one `getelementptr` and one load or store. LLVM's SROA then keeps only the
  parts that are used in registers. Thus the code of a case access does not grow with the leaves. A
  record of more than six words goes to a call as a pointer (`emit.giz` `byReference`), and a returned
  aggregate goes through a pointer to the result.
- A wide aggregate (more than 256 bytes, `ir.giz` `wide`) is built and read where it lies: a constructor
  zeroes its temporary once and writes each field there, a `try` writes its failure into the result and
  reads its operand's parts from the operand's temporary, and a slot passed by reference drops in place.
  SelectionDAG splits each whole-aggregate load and store into one per scalar, so a 22 KB model record
  stored after each field and on each `try` made 10 MB of code and three minutes of clang for one function.
- Checker diagnostics keep the first generic instance that fails. Thus a later invalid
  specialization points to its own caller, also when an earlier valid specialization shares
  the same template tokens.
- Named function values use the ordinary closure adapter with their own parameter scope.
  Synthesized adapters have no captures of caller locals. Real lambdas keep their capture and
  parameter-shadow checks.

## Driver

```sh
gizlang-compiler --check FILE                  # .giz or .gizgraph
gizlang-compiler --explain FILE                # the same, errors as text (explain.giz)
gizlang-compiler --emit-llvm FILE -o OUT.ll
gizlang-compiler --check-package package.json  # run from the package directory
gizlang-compiler --emit-llvm-package package.json -o OUT.ll
gizlang-compiler --emit-llvm-debug FILE -o OUT.ll  # with source places for a debugger (-package too)
gizlang-compiler --project FILE -o OUT.giz     # canonical source projection
gizlang-compiler --javascript FILE -o OUT.js   # ES module (-package, -module-package MODULE|* too)
gizlang-compiler --declarations FILE -o OUT.d.ts  # its .d.ts (the same variants)
gizlang-compiler --inspect FILE -o OUT.json    # entities and dependencies
gizlang-compiler --outline FILE -o OUT.json    # declarations, effects, docs, annotations, hash
gizlang-compiler --outline-package package.json -o OUT.json
gizlang-compiler --edit FILE -o OUT < REQUEST   # edit transaction (--edit-package too)
gizlang-compiler --emit-tool REQUEST -o OUT    # GIZLANG-TOOL-1 request
gizlang-compiler --imports FILE -o OUT.json    # import and re-export specifiers
```

`bin/gizlang` wraps these modes.

### Freestanding and kernel images

`--emit-freestanding FILE -o OUT.ll` (and `-package`) emits a C symbol of its own name for each export of the entry
module and for each name it re-exports (`export * from "./string"`), without process startup or a hosted task
context. Parameters and results are i64, u64, f64, bool, void or a narrow `i8`..`u32`, `f32` or `f16`, with the
extension C gives them (RISC-V 64 sign-extends 32-bit integers); a narrow result is narrowed when the function
returns. Owned values, mut parameters, generic and throwing exports are refused. A last parameter `...arguments: i64`
makes the symbol C variadic: it holds the address of the call's `va_list`, and `machine_argument(arguments)` and
`machine_argumentFloat(arguments)` read the next integer or double (64-bit CPUs). Each invocation owns its fault
status on its stack. Normal returns preserve the actual result; a language fault traps without calling the host fault
runtime.

A module `let` of an i64, u64, f64 or bool with a literal initializer is static data in a freestanding program; an
exported one is also a C data symbol of its name (`export let environ: i64 = 0;`). `@Export("name")` gives an
exported function or such a `let` of any module the C symbol `name` instead, in C's convention and its declared
types. Another module of the package may call that symbol through a C declaration (`declare function name(...)
from "c"`), which then declares nothing: no import, so no cycle. `_mem_static(x)` is the address of the module `let` x, and `_mem_static("text")` the address of a constant C
string. `_context()` is the address of the running call's context, which a runtime package charges a new buffer to
(`gizlang_buffer_take`); an `@Export` wrapper passes none, so there it is 0. Other module state needs a World and is
refused. `machine_clone` starts a Linux thread that runs a callback
with one argument, `machine_threadPointer` reads the thread pointer, `machine_handler` gives the C entry of a callback of three words (a signal handler), `machine_stackAddress` gives an address in the calling frame and `machine_signalReturn` gives x86-64's signal
restorer. `machine_copy` may copy between overlapping ranges. `machine_longjmp` jumps to a `setjmp` buffer;
in the C library it also defines `setjmp`, a naked function that saves the callee-saved registers. A C function pointer is
called through an `@Indirect` declaration (gizlang/target): its first parameter, a u64, is the address, and the other
parameters and the result are the exact C type, which Wasm checks at each indirect call.

The `--emit-tool REQUEST.json -o reset.ll` request
`GIZLANG-TOOL-1\nfirmware-entry\nPROFILE` emits the compiler-owned reset ABI for
`aarch64`, `armv6`, `armv7`, `riscv32`, `riscv64`, `xtensa` or `avr`. Unknown profiles fail.
Link this object with the freestanding program; the image owns its linker layout,
`__stack_top`, `__bss_start` and `__bss_end`. Non-AVR entries clear BSS and call
`run(): void`; avr-libc supplies vectors and data initialization, and the compiler
emits its `main` bridge. The AArch64 secondary entry is a separate section: use
`--gc-sections` to discard it on single-core boards. A PSCI HVC board can call
`machine_startSecondaryAarch64(cpu)` and supply `__secondary_stack_top` and
`secondary(): void`; check its returned status. Board selection and which CPUs to
start are image policy. `gizlang/machine` `firmwareTarget` owns the matching LLVM
triple, ISA/ABI flags and linker emulation; CPU model and memory remain board facts.
These reset contracts do not establish interrupts, MMU isolation or a full OS port.

`riscv32-process` adds a machine-mode execution boundary to the RV32 reset entry.
`machine_runRiscv32(entry, stack)` saves the kernel caller's registers and CSRs,
enters native code with interrupts disabled and directs exceptions to
`trap(frame): i64`. The 144-byte frame holds x0..x31 followed by mepc, mcause,
mtval and mstatus, all 32-bit words. Return the frame to resume with `mret`, or
zero to return its a0 value to the kernel caller. This boundary does not install
PMP protection or an address space. The image owns memory and exception policy.

`machine_syscallRiscv32` emits RV32 Linux's `ecall` register convention and
sign-extends the 32-bit result. `gizlang/linux` owns the RV32 ELF class, wire
identity and reviewed scalar syscall decoding; it does not substitute LP64
structure or time layouts. Adding a board that uses this CPU boundary needs no
copy of these instruction bodies or ABI tables.

`xtensa-process` adds a native Xtensa exception boundary. The kernel uses Call0.
Compile its reset object with the windowed target feature enabled to assemble
the overflow/underflow vectors; ordinary kernel functions keep Call0 codegen.
`machine_runXtensa(entry, stack, frame)` takes a caller-owned, aligned 112-byte
frame. Words 0..15 are a0..a15, followed by EPC1, EXCCAUSE, EXCVADDR and PS.
The remaining words save the kernel SP, VECBASE, EXCSAVE1, PS, WINDOWBASE,
WINDOWSTART and, at each trap, SCOMPARE1, so a kernel can emulate an S32C1I
that the memory refuses (external RAM on the ESP32-S3). Initialize a4/a5/a6 and PS before entry. Call0 and windowed code
are admitted through PS; a windowed entry needs CALLINC=1 for its root frame.
The vectors spill and restore 4/8/12-register windows using the ABI stack areas.
`trap(frame): i64` returns the frame to resume, or zero to return its a2 value
to the Call0 kernel caller. This is a flat execution boundary without isolation.
`machine_syscallXtensa` uses a2 for the wire number/result and a6/a3/a4/a5/a8/a9
for arguments, sign-extending the result. Linux wire identity and scalar decoding
remain in `gizlang/linux`; FDPIC relocation and OS services are image responsibilities.

Xtensa codegen needs Espressif Clang and a CPU-specific GNU linker; generic
LLD has no `elf32xtensa` emulation. The compiler suite accepts
`GIZLANG_XTENSA_CLANG` for that vendor compiler.

`--emit-freestanding-linux CPU FILE -o OUT.ll` (and `-package`) adds the Linux process entry for CPU: `x86_64`,
`aarch64`, `riscv64`, `riscv32` or `xtensa` (the `gizlang/linux` ABIs). `machine_syscall` takes that CPU's register
convention, `machine_linuxAbi()` is its ABI and `machine_setThreadPointer` sets its thread pointer. `_start` keeps the
kernel's stack in word 0 of the process words (`machine_process`; words 1-15 are the program's, 16-21 the linker's
bounds of the preinit, init and fini arrays), calls
`run(): void` and, when the link has a `main` (a hosted program on `runtime/libc`), runs `main(argc, argv)` and
exits with its result. Without a `main` the process exits with 0.

`--emit-runtime-package CPU-OS PACKAGE.JSON -o OUT.ll` builds the runtime's Gizlang half (`runtime/package.json`) as a
freestanding package for one target: CPU as above, OS `linux`, `darwin` or `windows`. Its machine operations lower
for that CPU (an `@Asm` variant, the system call registers), and `machine_os()` is the constant 1, 2 or 3, so a branch
for another system folds away with the operations it calls. An export named `gizlang_*` takes the status word and the
context first, as the runtime's C functions do, and a fault returns its status to the caller.

`--emit-kernel FILE -o OUT.ll` (and `-package`) adds the x86-64 PVH boot entry and the trap ABI. A hypervisor or
loader enters `_start` (named by a `.note.Xen` PHYS32_ENTRY note) in 32-bit mode; the entry maps the image owner's
2 MiB identity pages and calls `boot(info: i64, imageEnd: u64): void` with the PVH start-info address. The image
owner's linker script supplies the page-table storage, the page counts and the boot stack (`freestanding.giz`
`kernelEntry` names the symbols). Compile IR with `-target x86_64-unknown-none`, `-ffreestanding`, `-mno-red-zone`
and `-mgeneral-regs-only`.

Every vector 0..255 and the `syscall` instruction (vector 256) build one frame and call `trap(frame: i64): i64`,
which returns the frame to resume with `iretq`: the same frame or another thread's. A frame whose vector is 256 (made by
`syscall`) returns with `sysretq`, which sets rcx and r11 from its rip and rflags; a kernel that restores every
register of such a frame (as `rt_sigreturn` does) first sets its vector to another value. A frame holds the fifteen
general registers, the vector, the error code and the CPU's interrupt frame. Selectors are 0x08 and 0x10 for the
kernel, 0x1b and 0x23 for user code; the kernel sets the STAR sysret base to 0x13 so that `sysretq` loads these.
The kernel GS block holds the trap stack top, a scratch word and the running frame's top; entries from ring 3 swap GS.
The kernel owns its GDT, TSS, MSRs and scheduling; the compiler owns only these instructions.

`machine_secondary` gives the secondary-CPU entry: 16-bit code that the kernel copies below 1 MiB and starts the
other CPUs at with INIT and SIPI. Each CPU takes a ticket, goes from real mode to long mode in one step and calls
`secondary(n: i64): void` (every kernel exports it, with `boot`, `trap` and `fault`) on the stack at the top of its CPU block (`gizlang/target` lists the words the kernel
fills). `machine_loadGs64` and `machine_storeGs64` read and write the running CPU's record at the GS base.

`gizlang/target` owns raw machine declarations. One with `@Asm(cpu, code, constraints)` annotations is that inline
assembly, one annotation for each CPU (`freestanding.giz` `asmOperation`): x86 port I/O, IRQ controls, descriptor-table
loads, MSRs, XCR0, page invalidation and the GS block. The image whose CPU the compiler knows (a Linux process, the
x86-64 kernel) takes its CPU's variant; a firmware image, whose CPU only its link names, takes the one variant of an
operation that has one; a hosted image (its IR is built for several CPUs and wasm64), and an image of a CPU without a
variant, traps at a call. `freestanding.giz` writes the bodies that need IR or a CPU-dependent choice: volatile
memory, block copy and fill, aligned 64-bit acquire/release/CAS, control registers, CPUID, XSAVE state, the spin hint,
cycles, CRC-32C and SHA-256 (which return 0 where the CPU lacks them) and plain-function callbacks. Callback status is
stack-local, without host TLS. Machine operations have full target authority. A module that may declare a C function
(the same authority) may declare its own `machine_` operation with `@Asm`; any other `machine_` declaration is
`E_MODULE`. They lower the same way in a Linux program, which uses the system call, cycle and memory operations.
Atomic addresses require aligned normal RAM, never MMIO. Hosted CPU topology remains in `gizlang/machine`.

`machine_svmEnter` switches an AMD SVM guest and host VMCB with VMSAVE, VMLOAD and VMRUN.
It preserves the caller's ABI and exchanges guest general registers through the caller's buffer.
GIF blocks physical interrupts around the transition; VMRUN admits host IRQ exits, and return leaves IF clear.
The kernel owns SVM admission, VMCB storage, nested mappings, intercepts, FPU state and device policy.

`machine_vector` gives the trap entry of a vector 0..255 and `machine_syscallEntry` the `syscall` entry. The backend
normalizes frames with and without CPU error codes. GizOS resumes user page faults through it and verifies both
frame shapes with invalid-opcode and unmapped-page injections.

The target supplies no automatic heap, managed roots, task context or stack
limit service. IR may contain unused hosted declarations. Freestanding images
must reject undefined symbols after optimization and at the final link;
unsupported runtime paths must never silently link the host runtime.
The focused suite is `bin/gizlang test compiler/freestanding`. GizOS checks boot,
faults, Linux programs in ring 3 and the serial shell in QEMU.

### Debug information

`--emit-llvm-debug` is `--emit-llvm` with the source places as comments. Each function starts with
`; giz.function OFFSET LINE COLUMN NAME`, and each statement has `; giz.at OFFSET LINE COLUMN` before it. OFFSET is in
the prepared input; LINE and COLUMN are in the file. After the module, `; giz.file START END PATH` names each file by its
bytes. A named local or parameter has `; giz.local SLOT LINE COLUMN NAME TYPE` (or `; giz.param`) when it is
bound, and before it each record type it holds has `; giz.record IR-TYPE NAME`, then a tab, a field name and its type
for each field. TYPE is `i64`, `u8`, `f64`, `bool`, `string`, `bytes`, `Vec<T>`, a record's IR type, or `?` for
another type. Other emits write none of them. `giz build --debug` (tools/cli/debuginfo.giz) turns them into DWARF and links
the module whole: the unit split does not carry the metadata.

### Diagnostics and warnings

- A diagnostic is one JSON line on stderr, with exit status 1.
- `--explain` (used by `giz check`) writes the same errors as text. Each error is one line
  `LINE:COLUMN: error CODE in DECLARATION: meaning`, with the reason (`W_DETAIL`: expected and
  actual types, argument counts, a missing case or field), the source line, a caret and a hint.
- Lines count in the checked file. In a package, lines count in the module that contains the
  error, and the module path starts the line.
- A check reports up to 20 errors. A function's statements go on after an error
  (`checkBlockBody`), and a typed local that failed keeps its written type. An untyped local
  that failed stops its function, and a function that names a failed declaration is not
  checked: their errors would only repeat it. A tried check (`probeChecked`) keeps no error.
- A check that passes prints its warnings, if any, on stdout:
  `{"warnings":[{code, stable_id, location, message}]}`. With `--explain`, the warnings are
  text lines with `warning` in place of `error`.
- The only warning that the driver gives is `W_DEPRECATED` (`compiler/doc.giz`). Thus a
  warning never changes a build.
- An error inside embedded SDK code is reported at the call in the checked file that reaches
  it. As text, that line names the SDK function. As JSON, `call_site` is beside the SDK `location`.
- A JSON `location` or `call_site` addresses the prepared input, which starts with the tool header.
  Its `source` gives the span in the checked file: a package module names its path, a single file has the path `""`.
- An error that has one sure fix carries `fix`: `{"location": L, "text": T}`, which replaces the span L with T.
  Today only `E_IMMUTABLE` of an assigned `const` local has one: `let` in place of its `const`. Editors offer it
  as a quick fix.
- If `main` has no parameters, the program gets a process `main`. A number result is the exit status (its low byte;
  an `f64` truncated), and nothing prints it.

### Docs and annotations

Docs and annotations are workspace roots (`NODE_DOC`, `NODE_ANNOTATION`). They are before the
declaration that they belong to, and their target is in `binding`. No node word or header
word was added for them.

- A graph imports documentation and nominal annotations into the same roots. This includes
  the field and function `@was` names that Live migration uses.

### Packages

The driver runs the entry two times for a package:

1. `GIZLANG-PACKAGE-PATHS-1` lets `package.giz` parse the manifest and list the selected
   relative paths.
2. The driver opens only those paths, with directory-relative opens that do not follow links
   (no `..`, no symbolic links, no FIFOs). It sends their bytes back as `GIZLANG-PACKAGE-1`.
3. The compiler checks every pin (`E_PACKAGE_INTEGRITY`) before it parses. The package's own
   files may go unpinned; a dependency's manifest and files may not (`E_PACKAGE`).

### Library modules

For a single source file with an SDK bundle, the driver parses and checks the SDK prelude before it parses the
program. The prelude contains core, collections, text and their imports. Its tokens and roots precede the program's;
its source bytes still follow the input, so file offsets do not move. `W_PRELUDE_END` identifies its tokens and
`W_PRELUDE_LAST` and `W_PRELUDE_HEAP` delimit the checked roots and nodes. Program checks extend the declaration index
and check only the roots and nodes after those boundaries. Lookups can still see the SDK. Further SDK imports are
appended after the program. `syntax.giz` owns these boundaries and SDK token membership.

The source, prebuilt and released compiler carries a checked image beside its SDK bundle. `--sdk-image INPUT.giz -o IMAGE`
makes it with the same parser and checker: a dense header, used tokens, used nodes and their source, without the unused
arena reservation. Nodes have fixed arena identities; token source positions are shifted once when the host restores
the image behind a new request. Image segments and the node arena are aligned to 64 KiB, covering supported host page
sizes. On mmap hosts the SDK nodes are restored as writable private file pages: unchanged pages stay shared, and only
pages the request changes are copied. Windows restores those nodes by copying. The prebuilt folder is keyed by the
compiler and SDK content. The image checks its layout, bundle checksum and payload checksum once when loaded; a present
invalid image fails with `E_SDK_IMAGE`.

The image also keeps resolved managed-type flags. Lowering solves the program and newly imported types after the
prelude's arena boundary; dependencies on immutable prelude types read their resolved flags directly.

Hosted source and package requests reuse this checked prelude. SDK source construction, facts, graphs, target-specific
requests and inputs beyond the image's token capacity use ordinary preparation and retain their admission rules.
Lexical import discovery does not restore the image. The resident compiler restores it for each whole check and keeps
its existing incremental edit and forked emit paths. The profile counter `SDK image reused` reports actual use.

The libraries of this repository are GizHW (`hw/`), GizModel (`model/`), GizApp (`app/`), GizBrowser (`browser/`),
GizVM (`vm/`) and the tools (`giztools`, `tools/`); separately installed components add their own. Each is a package with its own name: a program imports
it by that name, not by a relative path, as it imports a dependency (`package/module`).

| Import | File |
| --- | --- |
| `@giz/db`, `@giz/app`, `@giz/vm`, `@giz/desk` | `db/main.giz`, `app/main.giz`, `vm/main.giz`, `desk/main.giz`: the public facade. |
| `@giz/db/PATH`, `@giz/app/PATH`, `@giz/fs/PATH`, `@giz/ai/PATH`, `@giz/hw/PATH`, `@giz/browser/PATH`, `@giz/game/PATH` | `db/PATH.giz`, …: for example `@giz/ai/tensor/core` is `ai/tensor/core.giz`; `@giz/game/world` is `game/world.giz`. |

- `gizlang/NAME` is only the standard library (the SDK). Scoped `@giz/*` packages resolve via `giz.work` / `giz.json` manifests (and installed `.giz/deps` or profile components).

- The CLI finds these files when it reads the imports of a script (`sources.giz libraryFile`). It
  gives each one the module name `_gizlang_lib_` + the folder path, with `/` as `__`
  (`libraryModule`; `librarySpecifier` is the way back).
- The compiler resolves a library name to the module of that name (`modules.giz libraryOf`,
  `libraryMatches`). One table, `compiler/libraries.giz`, names the libraries and their folders for the compiler and the CLI. A name with no file fails with the path that is missing.
- A library file that imports a sibling by a relative path gets the same module, because a module
  is one file. A library reaches another library only by its name (`gizfs/disk` in `db/`, `gizmodel/data` in `app/`),
  never by a `../` path into its folder, as the release builds it against their interfaces.
- Library modules are not SDK modules. They get no SDK permissions, and they do not count against
  the limit of 62 SDK modules.
- A release ships the libraries as interfaces and objects, not as source
  (`builder.giz libraryArtifacts`):
  1. The builder makes one package for each library unit: each package of `structure/packages` whose paths lie in a
     library folder (`db` is `db/` except `db/ml/`; `db-ml` is `db/ml/` and the `gizdb` program). The units come in the
     order of their `depends`, each after the ones it imports. A package holds the unit's files and the interfaces of
     the units before it, each with its `gizlang:binary` grant, as an installed CLI gives them.
     Each module has the publication fields `["*"]`.
  2. The compiler checks each package once. With the selection `*`,
     `--interface-module-package` gives the interface of each module, and
     `--emit-library-module-package` gives one IR of the library, in which only the exports of
     its modules are global. Each IR is a unit of its own in the units store, so a change to one
     library builds only that library's object (a storage fix: 78 s instead of 264 s).
  3. The interfaces go below `lib/gizlang/libraries/COMPONENT`, with each import changed to its
     library name. Each unit's object becomes its domain library in `lib/gizlang/domain`: a shared
     library (on Windows a DLL with its import library `NAME.dll.a`). The release's own programs link
     all objects from one archive, which the release does not ship.
  4. The installed CLI finds `gizdb:PATH` (and the others) below `lib/gizlang/libraries`, in the
     folder of the component that ships it. It grants each interface its `gizlang:binary` functions
     and links the domain libraries of the components that the program reaches.
- In a publication field, `"*"` approves each declaration of the module that its public API
  needs. It makes no declaration a root of its own. The SDK names each declaration for review.
- Known gap: the wasm target has no library archive.

### Tool requests

A tool request has the form `GIZLANG-TOOL-1\n<operation>\n<payload>`. Tool requests are
read-only. A tool payload cannot request files.

| Operation | Result |
| --- | --- |
| `check`, `explain` | Diagnostics. |
| `project` | Canonical source. |
| `javascript [MODULE\|*]` | The module as an ES module ([JavaScript back end](#javascript-back-end)). |
| `declarations [MODULE\|*]` | Its `.d.ts`. |
| `inspect` | Entities and dependencies. |
| `plan <0..4> <stable-id>` | The impact plan for an edit of one graph entity. |
| `imports` | A JSON array of the import and re-export specifiers, in source order, before resolution. |

`imports` parses source declarations with the same lexer, parser and Unicode string decoder. The native driver gives it
as `--imports FILE -o OUTPUT`. The script traversal of the CLI uses this metadata. It does not interpret source lines.
Empty named imports stay dependencies. Native library declarations are not included.

### JavaScript back end

`javascript` writes a checked module as an ES module, and `declarations` writes its `.d.ts`. `projection.giz` writes
both in the traversal that writes canonical source; `javascript.giz` holds only the JavaScript spellings. The source
stays the one original: nothing generated is kept in git.

- Values: `i64` and `f64` are a `number`, `bytes` is a `Uint8Array`, and `u64` is a `number` up to 2^53-1, else a
  `bigint` (one form for each value). The integer operators whose JavaScript meaning differs (`& | ^ << >> >>> / *`
  on `i64`, every operator but a comparison on `u64`) call the runtime, so a result is the same as on the native
  target. An `i64` result past 2^53 is not exact as a `number`, so `+`, `-` and `*` on `i64` fault R003 there (a
  host limit). `+` and `-` check the range inline.
- `Option` is the value or `undefined`; an `Option` in an `Option` is boxed. `Result` is the runtime's `Ok` or `Err`.
- A record is a class. A union is a class with a subclass for each case. A `namespace` is an object of its members.
  An annotation is nothing. A method is a free function `Owner$name`
  that the runtime puts on the class.
- A Vec, bytes, record or union is a value, and a JavaScript Array or object is shared, so a store into a new place
  copies it (runtime `copy`). No copy is made when no one can see the sharing (`markChanged`): a value of a record
  type that nothing changes in place, a value from a binding that nothing changes in place into another such binding,
  and the items of a Vec written as the iterable of a `for ... of` whose binding nothing changes. A local binding that
  the program changes in place owns its value: a name, field, cell or call result enters it as a copy, and a store
  from it copies, and so does an argument of it to a call whose result may hold a value (not a `mut` or View
  argument, which lends it); a callee copies a parameter it stores, since the caller may change it later; a
  `for ... of` binding that changes its item gets a copy of each. A class copies itself (`$copy`,
  its constructor): it keeps the fields of a type that nothing changes through a field, a cell or a module binding,
  and copies only the cells of a Vec of such values.
- A function that can suspend is `async`, and each call of it is awaited (`markSuspending`): one that waits on a task,
  a channel, a live cell or a leaf that returns a Promise (a stream, TLS), or calls such a function. Other I/O answers
  at once on Node (a file, the clock, a module `let`'s cell) and stays sync. A call of a function value whose type
  declares no effects may suspend, except in `**` when nothing that the program's own code reaches suspends: then no
  function value can, and a browser's event listener gets its answer in the same turn. A `throws` function returns its
  value and throws its error.
- SIMD values are lane arrays.
- A method of one instance beside another of its name (static dispatch) is its own function, named by its type
  arguments (`Box$show$f64`), or a generic one beside it by its bounds (`Box$kind$Named`), and not the class's
  method. A generic's body that calls such a method is `E_PORTABLE`:
  its one body has no type argument to choose by.
- The entry's `main` runs as giz runs it: `$.run(main)` makes a returned number the exit status, and a fault, or a
  value thrown out of `main` (R004), prints `runtime RNNN` and exits 1.
- Every module imports `gizlang/node/runtime.js`, the runtime of generated code (`sdk/node/runtime.js`); the SDK has a
  module `gizlang/runtime` of its own.
- A `declare function` has no JavaScript form, and the generator fails with `E_PORTABLE` on it, as on the memory,
  code-call and layout builtins. What differs by host is a sys module (a file `AREA.giz` in a `sys/` folder): on a
  JavaScript host its Node leaf (`sdk/node/sys/AREA.js`) is its functions and constants, so only its record classes
  are written. `giz publish --npm` adds `export * from` the leaf to them and exports the module as `gizlang/sys/AREA`.

- `JAVASCRIPT` of `gizlang/sys/core` is true there: `if (JAVASCRIPT) { ... }` is written as its block alone, and when
  that block ends in a `return`, the rest of its block is not written. An SDK function that asks the host (`indexOf`,
  `decimalPrefix`, `writeF64` ask `sdk/node/sys/text.js`) carries no native path into a script.

The module is named as in `--emit-llvm-module-package`; `*` writes every module that is a file of the package (not
an SDK module that it reaches), each after a line `//@module NAME`. A module that fails with `E_PORTABLE` there is the line `//@refused NAME` instead, and `giz publish
--npm` leaves it out with each module that imports it. Any other error fails the run. `**` writes every module the
package reaches, SDK modules too (named `gizlang/NAME`); a sys module is the line `//@sys NAME` and its records, which
its leaf completes. The CLI links that output into one browser script (a folder's `.script`, [GHTML](../reference/ghtml.md)).

### Resident check

`gizlang --serve` is one process that keeps the checked program between requests. It reads lines on stdin.
`gizlang --serve-socket PATH PID` returns once it listens on the Unix socket PATH; a process of its own session then takes
connections there, one after the other, with the same requests, until the process PID ends. A fast `live` host uses one
(below). A request there has 1800 seconds (`GIZLANG_COMPILER_SECONDS` sets another time): past them the server answers
it as failed and ends, so a compiler defect that never ends does not hold a build slot.

| Request | Meaning |
| --- | --- |
| `open check\|explain PACKAGE.JSON` | Check the package, as `--check-package` or `--explain-package`. The program stays in the workspace, with the text that the compiler checked (the input and what it added to it). |
| `move PACKAGE.JSON` | The program is now this package. INCREMENTAL is 1 when its manifest is the one checked; else nothing is kept until the next open or edit. |
| `edit RELATIVE-PATH` | The file under the package folder changed on disk. |
| `emit OUTPUT` | Write the kept program's live IR to OUTPUT, the bytes that `--emit-live-package` writes. |
| `outline OUTPUT` | Write the kept program's outline to OUTPUT, with the file places that `--outline-package` gives. An edit moves the declarations it did not change to the new text of their file (resident.giz repoint), so no whole check comes first. |
| `hints OUTPUT` | Write the kept program's inlay hints to OUTPUT, as `--hints-package` does. |
| `complete RELATIVE PROBE OUTPUT` | Write to OUTPUT the completion that PROBE asks for: the file RELATIVE with `__complete__` written at the cursor ([Completion](#completion)). The kept program does not change. |
| `quit` | End. |
| `command SIZE` followed by SIZE framed bytes | Run a complete compiler command using the same execution function as the command line. It invalidates the kept incremental program. |

Each reply is a line `ok|err INCREMENTAL LENGTH` and then LENGTH bytes: the output of the check, or its diagnostic.
INCREMENTAL is 1 when the kept program took the edit.

A complete command is `frameBytes([cwd, frameStrings(environment), frameStrings(args), stdin])`, at most 8 MiB, with
up to 64 environment entries and 16 arguments. Paths may contain spaces. The host restores the working folder and
environment after each command, including a failed one. Successful output commands write their named file and reply
with an empty body; checks reply with their warnings, and failures with their diagnostic. SDK bytes, their validated
image and compiler buffers stay in the process. Each request restores its own checked workspace, so declarations and
errors cannot leak into the next program.

`tools/cli/compile.giz` owns this transport for checks, source discovery, projection and emission. On Unix hosts the
CLI starts the existing socket resident for its process lifetime, with separate lanes for test and kernel workers.
The source compiler and each prebuilt compiler have separate residents. Windows retains command-line execution.
`compiler --MODE` remains the direct interface for bootstrap stages and isolated compiler tests; it shares the command
implementation with the resident. The profile counter `compiler resident requests` counts commands sent this way.

`--emit-library-bundle-package INPUT -o OUTPUT` checks one library package and returns two length-framed fields,
`interfaces` and `ir`. They match `--interface-module-package *` and `--emit-library-module-package *` respectively.
Both outputs start from the same checked workspace: projection can change nodes, so it cannot feed its mutations
into emission. The bundle and `library-each` share the dense workspace save and restore owner.
`--emit-sealed-library-bundle-package` is the same bundle naming no source: each function's symbol, fault frame and
task site is its stable identity only (`gizlang_x…`), which ends its readable name in any other emit, and a frame shows
no argument. A release builds the libraries of a held package this way (`tools/cli/unitlibs.giz`); the development
build of the same commit reads a sealed trace or profile back by those identities.
The bundle takes the unit lists of a live emit (`GIZLANG_LIVE_UNITS`, below): a library in development is made of keyed
units as a live generation is (`tools/cli/unitlibs.giz` `keyedLibrary`), so the `ir` field holds only the units the host
does not list. A function of a unit that is left out is declared `hidden` when it is internal, as the split declares
it to the other units of an IR that defines it: a unit's text and its needs do not follow what else was emitted.

A check does not lower, resident or not. Every judgment of a program is the checker's (`checkProgram`, then
`checkNodes` over every node; an edit runs `checkNodesFrom` over its own nodes), so it answers as `--check-package`
does: a Ref that crosses to a thread or a crossing channel, or a Ref whose target has no heap layout, is
`E_MEMORY_UNSUPPORTED` in both. A `machine_` function declared outside `gizlang/target` is `E_MODULE`: its signature
is that module's. What depends on the build is the build's error: a C export's signature in a freestanding image, a
machine operation the target lacks (`machine_argument` on a 32-bit CPU), the IR's size against its output.

An edit is a delta after the kept text: the new text of the file. The compiler scans and parses it behind the old tokens
(`compiler/driver/resident.giz`), so every token and node of the program stays where it was. When the file differs from the old
one only in the bodies of functions, those functions take the new bodies and are checked again (`recheckBody`); nothing
else is checked. A function added to the file (with its doc) joins the program too: it goes among the roots after the
declaration before it, as a fresh check has it, its signature resolves and it is checked (`checkAdded`) before the edited
bodies, which may call it. An added function that is generic, native, a method or a test, or whose name the module
already has, and one whose check makes roots (a closure, an instance) that a fresh check places elsewhere, make the
driver check the whole program. A function whose header changed keeps its node, so what refers to it stays bound: it
takes the words of the new header and body and is checked as an added one (`recheckHeader`), then each function of the
file that refers to it is checked again with its new body. A changed doc takes the new text and is checked against its
target as it is then. A reference from another file, a generic, native, method or test function, and a change of its
effects make the driver check the whole program. Any other difference (a type, a declaration removed, a file that does
not scan or parse) leaves the program as it was (`W_DELTA_AT` is -1) and the driver checks the whole program again. A
body that does not check also makes the driver check the whole program (W_DELTA_AT -2), so a diagnostic is the one of a
fresh check. Slots 132 to 134 of the header carry the delta offset and the kept text; slot 135 is `W_SDK_LOADED_HIGH`.

After an edit, the program is the one a fresh check of the new text makes: the header nodes of an edited function take
the new header's tokens, and the nodes of its old body, and those of the delta that the program did not take, become
scratch, which every pass over the heap skips (`settle`). A unit key counts a node by the bytes of its token, so a
token that a lowering spelled is told by its bytes, not by its number (`units.giz` `place`). String constants are written
in the order of their names. A body's nodes are told by the bytes of the token they were written
at: a lowering's spelled token by its origin (`return v` in a function that throws is `return Result.ok(v)`). A
closure's capture record goes with its closure, and the new body's closures take the old ones' place among the roots.
The delta's end token names the scans before it, so a declaration at a token a lowering made is its own last token, as
in a fresh check (`names.giz` `scanEnd`), and a made token has no file line (`scanned`). Markup is a body like any
other: the instances an old body made for its own types (`Memory.region<F>` for each closure it passes) and their
closures leave the roots (`dropInstances`), and the calls it wrote at a callee's token go with it (`dropCalls`).
The roots the new body makes take the places of the ones it dropped, one for one, and its records take the places of the old
records (`placeRoots`, `replaceRecords`), so names and order are the ones of a fresh check. The checker leaves no
unused copies a key would count: a function type it already has and the type arguments of an instance it already has
become scratch. So the resident `emit` writes the same bytes as `--emit-live-package`.

An emit, an outline, hints or a completion changes the workspace. So a child process of the server runs it, on a
copy-on-write copy of the workspace, and replies; the server keeps the checked program for the next edit. The emit
request is `W_DELTA_AT` = -3 (`RESIDENT_EMIT`), the outline -4 (`RESIDENT_OUTLINE`), the hints -5 and a completion -6
(`RESIDENT_COMPLETE`). An editor (`giz lsp`) asks its project's resident compiler for them, so hover, definitions,
semantic tokens and member completion do not check the program again in a new process. The server keeps its input
buffer from request to request and writes only the 64 KiB pieces that changed, so a fork copies few pages.

The units a live generation does not emit are the ones that its `// gizlang-cached:` line lists. The lists are no source:
`emit OUTPUT UNITS` names their file, and `--emit-live` and `--emit-library-bundle-package` read it from
`GIZLANG_LIVE_UNITS`. The transport puts them after
the program, at `W_UNITS_AT`. The driver splits them there and passes them separately through lowering; source comments
cannot select cached units. Neither a source copy nor a search of SDK text is needed when the lists are empty.

A fast `live` host builds each generation through its resident compiler (`tools/cli/compile.giz` `residentEmit`): the
CLI sends `move` with the generation's package, an `edit` for each file that changed since the last generation and for
the entry, and `emit`. Private live inputs use packages even for a single file, so those edits use the same resident
path. Unsupported platforms or line-protocol paths select a complete framed command before work begins. A failed
resident request or link is reported and rejects the generation without another whole emission.

The live worker owns one private compiler-input folder per host, separate from its raw source snapshot. It refreshes
only changed generated files before a compiler request and never shares this mutable folder with the optimizer. The
optimizer reads the generation's retained raw snapshot and makes its own immutable compiler input. A worker's scratch
input needs no disk durability; immutable inputs in the shared store keep their atomic, durable publication.

GHTML emits a page's content revision as a function, and the route calls it when making the site. A text edit then
changes function bodies only; a module constant containing the revision would force a whole resident check.

The profiler names `live generation`, `live prepare`, `live compiler input`, `live emit`, `live link` and each
`resident` request. The `resident incremental` counter says whether the compiler accepted that request incrementally;
the word `resident` in the generation log alone does not mean its edit was incremental.

Test: `tests/compiler/resident`.

## Stable names

### Source ranges

The parser records the first and last lexical token of each source declaration in the
numeric index owner (`names.recordSourceRange`, `W_SOURCE_RANGES`).
Debug sites use the lexer's recorded line before moving the source cursor. Only lowering-created tokens need to
count crossed bytes; emitted code can visit source positions in either order.

- Content hashes, meaning hashes and declaration edit spans use that range.
- Lexical tokens added after synthetic documentation tokens do not change the range and
  identity of an unchanged declaration.
- Metadata roots stay separate. Edit spans still include their bound docs and annotations.
- Derived nodes without a parser-recorded source range use the earlier scan.
- Canonical graph JSON has no lexical declaration spans. Graph unit and interface keys
  conservatively include the full tokenized graph. Declaration meanings also include the
  stable IR name.
- White space does not invalidate graph units. Any change of graph content invalidates every
  graph unit. This conservative limit prevents stale linked code and distinguishes empty graph
  functions. It does not claim fine-grained reuse of the graph cache.

### IR names

IR names do not depend on node addresses (`compiler/names.giz`).

- A function has the name of its module and its name. An instance also has its type
  arguments. A closure has the function that contains it and its capture, parameter and
  result types.
- A type has the name of its layout key.
- Nodes with the same identity are numbered in node order, so names stay unique.
- Equal string constants share one name and one definition.
- Locals (`%p`, `%task`, ...) are numbered in each function, in the order of first use.

Thus, when you add or change one function, the IR of every other function stays
byte-identical. Per-function compile caches depend on this. `tests/tools/stable/run.giz` is
the contract.

## Native and live units

### Constructors

- Record and union constructors consume each owned operand in source evaluation order, before
  later operands can change its origin.
- Partial construction uses the owned result slot. Thus a failure releases every completed field.
- The order of named fields stays the source order, independently of the physical field layout.
- No additional value store or copy rule is added.
- The native constructor regression covers Map snapshots, positional and named records, union
  payloads and interrupted construction.

### Fill loops

The scalar fill lowering recognizes a literal pushed into a new empty Vec in a counted loop
that starts at zero.

- It accepts only a literal or a name as the upper bound, and only one `push` statement.
- Calls in bounds, aliases, computed elements and additional statements keep the ordinary
  loop semantics.
- The literal fill and `filled` share one owner of allocation and lowering.
- `tests/language/control/fill-loop` specifies negative and empty bounds and observable calls in bounds.

### Build model

Every build uses one object store and one rule: an object is compiled once for each (IR bytes, flags, backend,
target), and a build that finds it does not compile it again. The store is `$GIZLANG_CACHE`
(`~/.cache/gizlang` by default). Sessions, slots, CI and release builds on one machine share it.

| Store | Holds | Key |
| --- | --- | --- |
| `units/KEY-sdk.ll` | the IR of one SDK module (`sdkModuleIRs`) | the compiler binary, the SDK manifest, the module and its SDK closure |
| `units/KEY-sdk.o`, `units/KEY-release.o` | the object of one SDK module (`moduleObjects`) | the IR bytes, the optimization, the flags, the backend and the target |
| `units/KEY-O2-TARGET.o` | one optimized object (`partObjects`) | the part bytes, the flags, the backend and the target |
| `units/KEY-runtime.o`, `runtime/libuv-KEY.a` | one C file of the runtime, and libuv (`bin/gizlang` `runtime_archive`) | the preprocessed source, the flags and the compiler binary; for libuv, its pin, the flags and the compiler |
| `units/kKEY-COMPILER-O0.o` | one live unit ([Live units](#live-units)) | the unit key |
| `units/kKEY-TAG-O1….o`, `.needs` | one unit of a library in development (`keyedLibrary`) | the unit key; TAG is the compiler, the runtime interface, the library recipe and the interfaces the library compiles against |
| `units/KEY-RECIPE.library` | the answer of a library's sources in development: its joined object, link libraries and whether it loads kernels | the library's files, the compiler, the SDK interfaces it reaches and the recipe |
| `linked/KEY` | a linked program (`storedLink`) | the bytes of everything that the link reads, and its arguments |
| `tests/generation-KEY.so`, `.tests` | a test file as a live generation, and its tests' names and keys (`inputTests`) | the compiler, the runtime, the library units and each source |
| `outcomes/KIND-KEY` | the pass of a suite, a case or a test: the inputs its run observed (`passPath`) | its code, the toolchain, the runtime and GC stress |
| `outcomes/KIND-KEY.why` | why that run keeps no pass (`refused`): the note that refused it | the same key |
| `outcomes/made-KEY` | the digest of a suite's runner as built, so an unchanged suite finds its pass before a check or a build (`suiteMade`) | the toolchain, the runtime, the library units' files, the runner's sources and the programs the suite owns |
| `compilers/`, `tools/` | the compiler and the toolchain programs ([Shared caches](#shared-caches)) | their sources |

- **Keys hold content, not paths.** A key holds the digest of the backend binary, never the path of a build folder.
  Thus a release that starts in a clean folder uses the objects of the last build.
- **Large modules compile in units.** IR larger than 1 MB is cut at the compiler's unit marks (`partObjects`,
  tools/cli/split.giz). Release parts are grouped by source module, compiled at `-O2` and kept in `units/` by their
  bytes. An edit recompiles only the parts whose IR changed. Each part holds the bodies of the small functions it
  calls from other parts (`available_externally`), so LLVM inlines them with no link-time pass. Every program and
  the compiler build this way: there is no link-time optimizer.
- **A library in development is made of keyed units.** On an ELF target below `-O2`, `libraryUnit` gives the compiler
  the keys of the units that the library's last build in this tree left in the store, the compiler emits only the
  others, each is compiled under its key, and the linker joins them into an object named by its parts. An edit of
  one body costs the package's check, its units and the join; no IR of the library is kept. A unit whose text holds a
  fact the build reads from the IR (a vector type, which decides the CPU level copies over every such function, or a
  kernel load) is a part by its bytes and is emitted each time, so those facts are whole. A unit's key covers the
  library's own text, so the units' names also hold the interfaces of the earlier units and of the SDK modules the
  library reaches: a change of one emits the library's units again. An emitted unit is compiled as a part by its
  bytes, and its key's name is a link to that object, so only the units whose bytes changed compile. Each unit holds
  its own copy of the string constants it names (`splitNotes` CONSTANTS): the compiler writes a constant only for
  the code it emits, so a held unit must need no other part for one. A release keeps the whole emit: its parts
  hold copies of the bodies they inline, which no unit key covers.
- **Other targets build this way too.** A Wasm module and a static Linux program for another CPU compile their units
  for the target and link them with lld (`targetParts`), so an edit compiles its changed units only. A Wasm unit
  keeps clang's own inline bounds, since the module is fetched before it runs. A Wasm module's IR holds only what
  the module runs: the compiler keeps what its export table reaches, or `main` when it has none
  (`pruneUnreached`), as the linker would (a game: 4,683 of 7,942 functions). So each function the IR declares is
  one the module needs of the runtime, and `linkWasm` asks lld for them from the runtime objects alone before a
  unit compiles: a program that starts a process fails in 0.3 s with the function that calls each one.
- **The compiler links in units too.** bin/gizlang `ir_objects` cuts the compiler's IR (33 MB) with `tools/split`, one
  unit for each function (split.giz EACH), each with the bodies of the small functions it calls. A compiler code
  change compiles the units that hold the changed function and links.
- **The compiler is its IR.** bin/gizlang `compiler_ir` hashes `build/gizlang.ll` and the runtime compiler C files.
  The tools and the prebuilt SDK are keyed by it, not by the compiler sources, so a comment change rebuilds neither.
- **An SDK module stays one object.** `moduleObjects` joins the parts of a module with `ld.lld -r` and makes local
  again the symbols that the split made global (`llvm-objcopy --localize-hidden`). Thus each module keeps its
  internal helpers, and an archive of the modules links as before.
- **The SDK emits in groups.** `sdkModuleIRs` gives the modules whose IR is missing to at most `emitJobs` compiler
  processes. Each one checks the SDK once and emits each module of its group (`--emit-library-modules-package`). One
  process per module checked the SDK 49 times: 46 s after a compiler change, 23 s in one process, 3.7 s in five.
  Each process also emits the IR prologue once (llvm.giz `emitPrologue`: the whole-program passes, types, layouts and
  strings, which read no module selection) and then only each module's functions. All 49 modules in one process went
  from 11.6 s to 7.1 s with byte-identical output.
- **A program link is the last step.** `linkParts` (the CLI) and `linkNative` (the release) link the parts of the
  program with the objects of the SDK and the runtime. They keep the result in `linked/`. If nothing that the link
  reads changed, the program is a copy.
- **Three links use the same objects.**
  - `run` and `build` compile the program's own code at `-O2` and link it with the prebuilt SDK archive and the
    `-O2` objects of the library units it reaches. Each unit is compiled once for every program, with a section for
    each function, and the link keeps only what the program reaches. An installed toolchain links the domain
    libraries of the components that the program reaches (shared libraries, or archives on Windows).
  - `--fast` compiles the program at `-O0` and links the `-O1` shared objects of its library units.
  - A release links each toolchain program statically from its optimized objects.
  - `giz live` links live units at `-O0` into a shared object for each generation.
- **A compiler change rebuilds the library units.** The first build or live generation of a GizApp app after
  it builds the prebuilt SDK and the units the app reaches, unless the build store holds them: fs, db and web, each
  after the units its `depends` names in `structure/packages`. A unit no file of the program reaches is not built
  or loaded: a GizApp app links no ai or hw unless it imports them, and `CREATE EXTENSION pgml` works where the
  program links PostgresML (the `gizdb` server; `Server.Options.pgml`). The program compiles against the
  interfaces it reaches, not all of each unit's. The CLI says each unit that it builds or waits for, and a live
  host shows that line in its heartbeat.
- **A library unit compiles only its changed functions.** Its IR is cut into batches of up to 32 functions
  (`split.giz` BATCH), and each function is known by the hash of its own unit. The next build of the same unit keeps
  each earlier batch's unchanged functions that reach, in their batch, only unchanged ones (a batch's object may hold
  them inlined), and compiles the rest in new batches. The join links the new batches first, so the first definition
  of a symbol wins and the stale copies go (`--allow-multiple-definition --gc-sections`). A batch that keeps fewer
  than half of its functions is compiled again. After three hours of compiler changes, db compiled 155 of 884
  batches (41 % of the cold CPU time); the hashed units compiled 86 % of its IR again (2026-11-03).
- **The runtime library is an archive of stored objects.** `bin/gizlang` `runtime_archive` makes the host's
  (a release target builds its own with `tools/native/payload.giz`). An unchanged runtime compiles nothing (0.15 s), and an
  edit to one file compiles that file (0.3 s). One serial build of all files took 645 s in a release (2026-10-13).
- **One slot for each build.** A release construction holds one build slot for all of its work. Its compiles and
  its 8 programs run in parallel in that slot, in groups of `buildJobs`.

Known gap: the separate prebuilt archive. The plan is that live units become the only path for SDK code, and that the
prebuilt archive is then removed.

### Live units

The compiler compiles the functions of a live generation in units (`compiler/units.giz`).

- Each function belongs to the unit `hash(name) % parts`. A unit has approximately 32 functions.
- The key of a unit is a hash of:
  - the names and signatures (with inferred effects) of its functions;
  - the source text that they come from (the function of a closure, the template of an instance);
  - the signatures of the functions that they call;
  - the shared interface: native declarations, types, interfaces and constants. Enums retain their members and
    values in the interface so clients can use both the type and its value namespace.
- Thus a signature edit rebuilds the units of the function and of its callers. A body edit
  that changes inferred effects also rebuilds the units of its callers.
- `giz live` lists the keys that it has compiled in a last source line. The compiler then
  emits only a `declare` for the functions of those units.
- `tools/cli/split.giz` splits the IR into the units, a base unit (helpers, entries) and a data
  unit (globals).
- The CLI (`tools/cli/units.giz`, in its own process: only clang and the linker run) uses
  `$GIZLANG_CACHE/units/kKEY-COMPILER-O0.o` again for listed units, and caches the other units
  by content. `$GIZLANG_CACHE` is `~/.cache/gizlang` by default, one store for each machine.
  The key also includes the sources of the compiler and the runtime, and the target (`compiler_id`).
- Both live engines use this split, the unit keys and the dependency lists. For `--engine jit`, the CLI writes a
  manifest of cached objects and missing units. The host compiles only those misses through LLVM's target machine,
  atomically caches their relocatable objects, and loads the objects into a separate ORC namespace per generation.
  Its cache level includes the selected LLVM library and the JIT implementation. Indirect TLS keeps JIT objects
  separate from native objects. No whole-generation IR module is compiled by ORC on symbol lookup.
  ORC uses RTDyld's SectionMemoryManager, which releases every mapped section when a generation closes.
  LLVM 18's default JITLink memory manager skips allocations with no deallocation actions.

`tests/tools/units/run.giz` is the contract: for all kinds of edits, an unchanged key means
byte-identical IR, and a partial generation emits the same units as a full generation.
`tests/tools/live-jit/run.giz` checks cached edits, rejected edits, old literals and HTTP serving across native optimization.

### Shared caches

- `bin/gizlang` keeps bootstrapped compilers in `$GIZLANG_CACHE/compilers/KEY` (the binary and its
  IR). KEY is the hash of the compiler sources, `runtime/glibc235.c` and the clang version. No CPU
  identity enters a key: every build is for the baseline CPU ([the language reference](../reference/language.md)). It does not include the
  seed, because the fixed point makes one compiler from one source.
  A changed compiler source gives a new KEY, so a stored compiler is never used for other sources.
- The compiler sources include `compiler/sdk.pin`, not the SDK. The compiler is built from the SDK
  modules that it imports as that file names them: the git blob of each one at the last
  `bin/gizlang pin compiler`. Thus an edit to `sdk/` never bootstraps. The compiler reads the
  current SDK beside it (`gizlang.sdk`) for the programs that it compiles. `giz ci` also runs
  `bin/gizlang bootstrap --current-sdk`, which checks the fixed point against the current SDK.
- It keeps toolchain programs in `$GIZLANG_CACHE/tools/NAME-KEY`. The key is the compiler key,
  the SDK modules that the program imports and the program sources. The program's IR is kept beside it in the build
  folder by its own key, without the runtime: an edit of the runtime or the C library links the program again but
  compiles no module.
- A bootstrap links the compiler on the system C library, since no CLI exists yet. The first CLI call after it links
  the compiler again, static on the Gizlang C library (`giz _link-compiler`), under the build folder's lock, once
  for each compiler it places (`build/gizlang.static`).
- A new build folder copies a stored compiler and CLI instead of a bootstrap and a link. A build
  folder whose compiler or tool is current but not in the store puts it back.
  `bin/gizlang bootstrap` always bootstraps and checks the fixed point, then stores the result.
- A write goes to a temporary name and is published with one rename. When two writers store the
  same KEY, the first one stays. A compiler is stored only if its sources did not change during
  the bootstrap.
- A hit or a use touches the entry. The CLI evicts, at most once a day, every entry that nobody touched for seven
  days (`tools/cli/files.giz` `pruneArtifacts`), in every cache folder of the store: a file by itself in the folders
  of files, a whole entry in `compilers/`, `tools/` and `runtime/`. An entry is renamed out of the way and then
  removed, so no reader copies half of it. Test data, package sources and the bench store are not caches and keep
  what they hold.
- Test passes proved on a different machine are read from `$GIZLANG_SHARED_CACHE`. This is the
  store of that machine as a folder, or served over HTTP. The CLI never writes there.
- A shared pass skips only a test whose key matches. The key is the meaning of the test, the
  sources of the compiler and the runtime, clang and the target. It is taken only when it is signed
  (`outcomes/NAME.sig`) with a key in `GIZLANG_TRUSTED_KEYS`. If not, the test runs on this machine.
- An executable comes from the shared cache only when it is signed (`NAME.sig`, written by a
  machine with `GIZLANG_SIGNING_KEY`) with a key in `GIZLANG_TRUSTED_KEYS`. If not, the CLI
  builds it on this machine.
- The same rule applies to a missing keyed live unit (`units/NAME.o.sig`), before clang
  compiles the units that are still missing.

### Build locks

- Cold executable builds share a native file lock for each content key under `$GIZLANG_CACHE/locks`.
- A caller that waits checks the published executable again. Thus concurrent cold requests
  compile it one time.
- Process exit releases the lock after a failure.
- Empty lock files are not removed by executable eviction. They stay in place, so that
  competing lock inodes cannot occur.
- Warm hits keep their direct path.
- `tests/tools/cache-builds` checks concurrent compilation, changed keys, failed
  builders and repair of static Linux programs. It does not measure link speed, and it adds no
  other executable cache.

## Edits

Agents and tools change a program by declaration, not by text offsets (`compiler/driver/transaction.giz`).

### Outline

`giz outline FILE` (or a `package.json`) prints each declaration on a line: its file and line, its
signature and inferred effects, and its doc summary under it. `giz outline --json FILE` lists every
declaration (`name`, `kind`, byte span, inferred `effects`, `doc`, `annotations`, fields, cases, parameters,
result), the source `hash` and `checked`, for scripts. A program that does not check still has an outline, for the
editor; its `checked` is false, and `giz codec` refuses it.

The outline also has checked `files`, `symbols`, `bindings`, `calls` and `definitions`:

- `calls` records a direct call's `caller` and `target` as indexes into `symbols`, and its file-relative `location`.
  Targets and enclosing functions come from the checker's effect graph; generic instances name their source
  templates. The list is empty for a program that did not check. Calls in toolchain library bodies are excluded.

- `declarations`, hashes and transport byte spans keep their edit meaning.
- Each symbol has a file-relative `location` and `name_location`; a function with a body has `body`, the place of its `{`.
- Each binding names a symbol index and its file-relative use span.
- Bindings follow nodes that the checker resolved and generic templates. They never follow
  matches of spelling.
- Only declarations in the supplied source or package transport are shown. Embedded private
  SDK declarations are not shown.
- The bindings and definitions are those of the uses in the program's own files, not in a toolchain library's
  (`_gizlang_lib_` modules): gizapp and gizdb gave 178 MB of them for a small app. The resident compiler's outline,
  which an editor asks for after each edit, also has only the library symbols that the program's files use; `giz
  outline` and `giz doc` have them all.
- Unsupported targets have no binding.
- Diagnostic byte locations also include the exact selected source span when it is available.
  Otherwise the span is null.

### Completion

`gizlang --complete FILE -o OUT` (or `--complete-package`) completes a member. The editor writes the
member `__complete__` at the cursor (`p.__complete__`). The check types `p` and stops at that member,
and OUT lists what the type of `p` offers:

```json
{"receiver":"Point","items":[{"label":"x","kind":"field","detail":"i64"},{"label":"norm","kind":"method","detail":"i64"}]}
```

- The fields of a record come first, then the methods of its type that are visible there.
- A Vec also has `length`, its builtins `map`, `push` and `slice`, and the exported functions of
  `gizlang/collections` that take a Vec first (`v.filter(f)`). A string has `length` and the functions of
  `gizlang/text` that take a string first.
- `detail` is the type of a field or the result of a function. A function also has `parameters`
  (`[{"name":"by","type":"i64"}]`), without the receiver; signature help reads them.
- When the check stops before the member, there are no items.
- The resident compiler completes too: `complete RELATIVE PROBE OUTPUT` reads PROBE, the file RELATIVE with the member
  written in, and checks it as an edit of the kept program in a child process (`RESIDENT_COMPLETE`, -6), so only the
  changed declarations are checked again. The kept program stays as it was. `giz lsp` completes a member this way:
  60 ms for `sys.` in a 1,700-line file, where a new process took 170 to 250 ms.

### Hints

`gizlang --hints FILE -o OUT` (or `--hints-package`) gives the type of each local whose type is not
written: `const x = e;`, `let x = e;` and the item of `for (const x of v)`. Each hint is at the name of the
local. When the check stops, the locals that it typed are still listed. A `let` that a lambda names is a shared
cell, a traced Ref ([LANGUAGE](../reference/language.md#closures-and-function-values)): its value is freed at a collection and cannot go
to another thread. Its hint says so, also when its type is written (`: i64 (shared cell)`, ` (shared cell)`).

```json
{"hints":[{"location":{"path":"main.giz","start":110,"end":111},"label":": i64"}]}
```

An instance of a generic function repeats its locals, each with its type in that instance.

### Facts

`gizlang --facts FILE -o OUT` (or `--facts-package`) checks the program and tells tools what the check found about
the code as written. The rewrites of `giz fmt` read it ([TOOLS](tools.md#formatter)); the rules live in the tool, so a new
or changed rule needs no new compiler. The request is one line on stdin, the files to describe by their unit paths
(none: every file of the program):

```json
{"files": ["lib/money.giz"]}
```

When the check fails, the reply is its diagnostic. Else it has one fact a line, its words split by tabs, each offset
from the first byte of its file:

| Line | Meaning |
| --- | --- |
| `unit U PATH` | a file described, and its number U |
| `node U START END KIND TYPE EXPECTED DECLARATION READ FUNCTION` | an expression as written: its bytes, its kind (`call`, `member`, `name`, `literal`, `binary`, `unary`, `index`, `array`, `object`, `other`), its type, the declaration it reaches, the function it is in. A line of KIND `-` adds the type EXPECTED there, or a READ, to the expression of its bytes |
| `lambda U START END TYPE...` | a lambda's head to its `=>`, and each parameter's type (`mut TYPE` for one passed in place) |
| `function U DECLARATION START` | a function and the first byte of its name |
| `warning U CODE START END` | a warning (code 18: code the check cut as never run) |
| `type ID CATEGORY PART... TEXT` | a type: `option` (its value type), `result` (its ok and error types), `string`, `bytes`, `number`, `bool`, `record`, `union` or `other` |
| `declaration ID KIND FLAGS KEY` | a function, type or value, its flags (`exported`, `generic`, `instance`, `throws`, `throws-void`, `extern`), and its key `MODULE:NAME@OFFSET` (or `builtin:NAME`), the same in every check |
| `prelude NAME` | a type that every module has without an import |

READ says how the code reads a call's Result: `raw` (the Result itself), `try` (an implicit try), `fault` (a failure
faults, as the function cannot return it) or `ambiguous` (a Result method or an untyped local that the value type
reads the same way). `throws` marks a call whose callee is declared `T throws E`: a function, an interface method or
a function value's type, which has no declaration of its own. `whole` marks a name narrowed to its value, and `method`
a call with its receiver first. An
expression of a generic function's body is listed once for each instance.

The check runs in facts mode (`W_FACTS`): the parser keeps the tokens of each expression (node word 11) and the checker
records each written expression before it rewrites the node (compiler/facts.giz). Facts mode changes no meaning.

### Context

`giz context FILE WORD...` gives, in one call, what a change about those words must read:

- In full, every declaration whose name or code contains a word (in an identifier, in any case).
- The first line of each declaration that they use or that uses them.

For example, for depot and a request about holds, the output is 6 KB of the 21 KB program
(`tests/tools/edit`).

### Edit requests

`giz edit FILE` reads one request on stdin:

```json
{"base": "<hash>", "edits": [{"replace": "Point.move", "with": "function Point.move(...) {...}"},
                             {"delete": "unused"}, {"insert": "function added(): i64 { return 1; }"}]}
```

- To name a declaration of another module of the program, use its file relative to FILE, as
  the report names it: `{"replace": "lib/money.giz:Money.add", "with": "..."}`.
- `"from"` puts an insertion at the end of that module, not of FILE:
  `{"insert": "...", "from": "./lib/money.giz"}`. Write the path as an import in FILE writes it.

#### Rename

`{"rename": "total", "to": "totalCents"}` renames a declaration of FILE and every use of it.

- A use is each identifier with the same spelling. Member and method names after a dot, and
  the field names of types, are not uses.
- The new name must not occur anywhere in FILE. Thus nothing is captured, and the program has
  the same meaning.
- A request that renames holds only renames. Each rename starts from the base, and no new name
  is used two times.
- To rename a method, replace it.

`{"rename": "Counter.label", "to": "title"}` renames a record field by the checked types, not
by the spelling. It changes the declaration, every member bound to it, and the field names of
its object literals. The `label` fields of other types do not change. The doc of the field
gets `@was label`, so live state keeps the value ([SYSTEM](system.md#live-state)).

#### Move

`{"move": "Money", "to": "./money.giz"}` moves a declaration (a type with its methods) to a
different module of the program. `"from"` names its module when it is not FILE. Write both as
an import in FILE writes them.

- The text and docs of the declaration move to the end of the new module.
- What it uses from its old module is exported there and imported into the new module.
- Every importer, also the old module, imports it from the new module. A namespace use
  `old.Money` becomes `Money`.
- It is exported when another module uses it.
- A name that the new module already binds refuses the move (`E_NAME`). A re-export of the old
  module also refuses it (`E_MODULE`).
- A request holds one move.

#### Transaction rules


The request is one transaction over the whole program of FILE: FILE and every module that it
imports (the relative imports of a script, or the modules of a package).

1. The request applies only to the program that its `base` names. Otherwise the result is `E_CONFLICT`.
2. Each name must identify exactly one declaration (`E_NAME`).
3. The edited program must pass the full check: types, effects, ownership and contracts.
4. Each edit is a set of splices of the base. In a package, the compiler frames and pins each
   changed file again. Thus it checks the edited program exactly as its files will be read.
5. A rejection changes nothing. The `stable_id` of its diagnostic names the declaration at fault.
6. On success, each changed file is replaced. This occurs only if no file of the program
   changed in the meantime. The pins of a package follow.

The report lists:

- the `changed`, `added` and `removed` declarations of the program;
- every function whose effect row changed (`before` and `after`);
- the `affected` functions: the changed functions and their callers, transitively;
- the `tests` among them, which `giz test FILE` runs again;
- the `files` written.

`tests/tools/edit/run.giz` is the contract.

## Bootstrap

`bootstrap/compiler.ll.xz` is the IR of the compiler, compiled by itself, and `bootstrap/runtime.ll.xz` the IR of the
runtime package (`runtime/package.json`) that the compiler links, one section for each host that bootstraps
(x86-64 and ARM64 Linux and macOS). `giz bootstrap` does these steps:

1. It builds the seed, with the seed's runtime package of this host.
2. It compiles `compiler/` with the seed (stage1), linked with the same runtime package.
3. It compiles `compiler/` and `runtime/package.json` with stage1 (stage2 and its runtime package).
4. It requires that the IR of stage1 and stage2 is the same.

`compiler/` imports no SDK module, so it keeps its own hex, base64 and sha256 encoders; `runtime/libc/` imports only the SDK's `target`, `linux`, `time` and `math`.

The seed is the only input that is not source. It is textual LLVM IR (`xz -dc bootstrap/compiler.ll.xz` prints it),
and `bin/gizlang seed` writes both files from the sources of the commit that stores them, so a reviewer can rebuild them
and compare.

A change to code generation shows first in stage2. In that case, the bootstrap builds stage3
with stage2, and requires that the IR of stage2 and stage3 is the same.

### Procedure to change the compiler

1. Edit `compiler/*.giz`. A new file also goes in `compiler/package.json` (its path; no sha256).
2. Run `bin/gizlang bootstrap && bin/gizlang test`.
3. Commit the sources. Run `bin/gizlang pin compiler` first only to build the compiler from the current SDK
   (it rewrites `compiler/sdk.pin`).

Do not commit a new seed with each change. Any seed that compiles the sources bootstraps them
to a fixed point. Commit `bin/gizlang seed` output only when the committed seed cannot
bootstrap the sources (refer to [New language features](#new-language-features)).

### Local loop and CI

The local loop is only the procedure above (nothing that is not necessary
before a push).

CI (`bin/gizlang ci`, ours: a fresh clone of each new `main`) runs every check:
the live, edit, stable, unit and fault suites, the reference goldens, and the regression and
agent benchmarks. Run one of those locally only when the change is in its area. While you
work, use `bin/gizlang test NAME` for only the cases that a change touches.

`bin/gizlang test` runs cases and suites in sequence at -O0. Each build owns its backend
parallelism:

- Backend workers use the lower of `Task.cores()` and one worker for each
  two GiB of half the observed available memory.
- If the memory capacity is unknown, one worker is admitted.
- `System.availableMemory()` owns the physical headroom of Linux, including every visible
  cgroup ancestor. This observation decreases concurrency. It is not a reservation.
- `bench/perf` measures optimized code.
- `test --shard I/N` distributes independent tests across machines.

### CI resource limits

The execution host requires a systemd user manager. CI owns `gizlang-ci.slice` on that host:

| Limit | Value |
| --- | --- |
| Hard memory | 8 GiB |
| Memory pressure threshold | 6 GiB |
| Swap | 0 |
| Tasks | 128 |
| CPU | 2 CPU equivalents |

- Bootstrap, dependency installation, test builds and delegated suite scopes all join this slice.
- CI sets `GIZLANG_THREADS=1`.
- `$GIZLANG_CI/runner.lock` serializes coordinator runs. On the execution host,
  `$XDG_RUNTIME_DIR/gizlang-ci-admission.lock` protects the slice.
- CI runs where builds and tests run. The coordinator writes a temporary slots file with only the
  remote `build` hosts of `GIZLANG_SLOTS_CONFIG`. The slot scheduler
  selects the host with the most free slots and memory, and waits while all are full.
- Only when the file has no remote `build` host does CI run locally. Then the coordinator checks
  local physical headroom against the 8 GiB budget plus a 4 GiB reserve, and refuses with exit
  status 3 if the headroom is low or unknown.
- The coordinator sends a temporary Gizlang suite through `bin/gizlang test`. The suite and its
  copy of the coordinator are in `tests/ci-execution`, not in `tools/cli`: the launcher builds
  `tools/cli`, and a second `ci.giz` there fails it. The suite removes its driver files, then runs
  bootstrap, dependency installation and all tests. Nested builds keep the selected slot.
- A local execution host checks headroom again before it installs the slice limits.
  Remote slots use the bounded scope and the fleet headroom policy. CI does not compare the
  remaining capacity of their own 8 GiB scope with a second 12 GiB admission requirement.
- The coordinator stays outside the execution slice. It records an admission refusal,
  a signal, or an infrastructure exit as `error`. The reason names the step. A headroom
  refusal includes available, budget, reserve and required bytes. Test failures remain `fail`.
- The slot wait and execution have a one-hour deadline. `timeout` returns exit status 124
  at the deadline. It sends SIGKILL after a further 30 seconds if the command does not stop.
- Each attempt has one row in `results/index.tsv`. CI publishes an `error` row before each
  coordinator step, then replaces that row with the observed result. If the coordinator itself
  is killed, the row keeps the last step and states that its signal or exit code is unavailable.
  A process cannot observe its own SIGKILL.
- `ci next` uses the last indexed verdict. It retries an `error` at most twice, for three
  attempts in total. The row stays `error` after that limit. It does not retry `pass` or `fail`.
  After main has a terminal result, it retries older errors within the same bound.
  `ci run COMMIT` permits an explicit further attempt. A log file alone does not stop a retry.
- `ci status` prints the rows and their reasons. Each row also has an attempt identity.
  An infrastructure error does not update `results/full.time`.
- The result log contains launcher output. A failed temporary suite also exposes step output.
  A successful temporary suite exposes its summary.
- Other workloads can change after admission. The slice limits the share of CI, but it does
  not keep memory for unrelated services.
- A slice OOM records an error. When CI stops the slice that it owns, the remaining descendants stop.

### New language features

A new language feature that the compiler itself will use takes two commits:

1. The first commit teaches the feature to the compiler without use of it, and stores a new seed.
2. The second commit uses it.

Module constants came into the compiler in this way. The second commit replaced the magic
numbers of the compiler with `layout.giz` names. Its IR was identical to the IR of the
previous compiler.

IR names are stable ([IR names](#ir-names)). Thus, to prove that a refactor changes nothing,
compare the IR of the two compilers.

## Tests

Each golden case has an `.expected` file. A golden case is a `.giz` file, a package folder or a
`.gizgraph` file anywhere under `tests/` ([tests/README](https://github.com/gizai/gizlang/blob/main/tests/README.md)). The `.expected`
file contains `ok`, `error CODE`, the output of the program, or `runtime RNNN`.

`bin/gizlang test` compiles, links, runs and compares each case. It also runs every example.


### Result reuse

- Only cases and tests that the compiler certifies as pure can use a passing result
  again. The reuse key includes the compiler, the runtime, the sources and the golden.
  Artifact reuse also includes the emitted IR and the link recipe.
- Cases and tests with effects run again.
- Every scenario suite (a folder of `tests/` with `run.giz`) runs on each selected run.
- A repository read set does not prove that the environment, hardware, external services,
  cgroups or clocks are unchanged.
- Earlier cache timings do not certify this implementation.

### Sharding and optimized links

- `giz test --shard I/N` runs every Nth case and suite, from the Ith. Several machines can
  share a run. The wall time is then one bootstrap plus the slowest shard.
- An -O2 link divides IR larger than 8 MiB into parts of approximately 8 MiB, to a maximum of
  32 parts. Smaller IR uses one `clang -O2` (`tools/cli/toolchain.giz`).
- CPU admission independently limits concurrent optimizer children, also for
  a single worker. The LLVM splitter sets the actual balance of the parts.
- This is a source policy.

### Ownership of link and file operations

- `tools/cli/toolchain.giz` owns the link policy for native programs, shared generations and Wasm,
  including split objects; `tools/cli/levels.giz` owns the CPU level copies of vector functions, and `tools/cli/machine.giz` the definitions of the
  machine builtins (`aesRound`, `clmul`) for the target CPU, made where IR becomes an object.
- `bin/gizlang` keeps only the prerequisite seed bootstrap to a fixed point, the build of the
  native C and libuv runtime, and the link of the first CLI executable.
- Steady CLI file operations use the bounded copy, tree and atomic publication owners of the SDK.
- HTTP downloads use the URL and streaming HTTP codecs of the SDK.
- Package discovery and pinning use directory capabilities. Worker counts use `Task.cores`.
  CI timestamps use `Time.iso`.
- The compression of the seed still runs the external `xz` tool, because the SDK has no XZ
  encoder. Its output uses the same staged publisher.

### How goldens are written

- Write a golden by hand from the specification. Check it against the native run.
- Each `tests/language/graphs/NAME.giz` keeps its committed canonical `NAME.gizgraph`.
- Each case also has a second route to its golden, with no second implementation to maintain:
  its canonical projection must be a fixed point and print the golden.
  Thus this check is sharded and cached with the case.

## Canonical graph

`.gizgraph` files are versioned JSON, `gizlang.graph.v8`, with four fields: `format`, `nodes`, `roots` and
`metadata` (an empty list when there is none). Other versions are refused.

- Every declaration and node has a stable ID. Edges are `{"$node": id}`.
- Roots are `fn`, `record`, `variant`, `generic`, `protocol`, `module` and `const`.
- A constant use is `{"kind": "name", "data": {"const": id}}`.
- The compiler reads graphs as well as source. `tests/language/graphs` holds its fixtures.

### Graph v8 metadata

v8 adds one required top-level `metadata` array, beside `format`, `nodes` and `roots`.

- Each ordered entry has `target` (a stable graph ID), an optional `doc` (normalized
  documentation text) and `annotations` (an array).
- An annotation has `type` (`{"$type": record-id}`) and `arguments` (ordinary literal graph edges).
- Targets are declarations, fields, union cases or interface methods. Metadata cannot bind to
  other executable nodes.
- The shared checker validates documentation tags, the nominal types of annotations, literal
  kinds and argument count.
- Unknown targets, duplicate docs and extra schema fields fail explicitly.
- The importer decodes only documentation literals, through the shared Unicode codec, into
  bounded token backing bytes. It does not parse generated program text.
- Projection, outline and Live use the metadata roots and keep `@was` origins.

The compiler has no public exporter from source to graph. The supported graph routes are
committed graphs and the projection from graph to source.
