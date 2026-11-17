---
description: "How the VM runs JavaScript and Python: values, the collector, the interpreter, the JIT, Node and the CPython bridge."
---
# VM

One VM runs JavaScript and Python programs: `vm/`, built as `gizvm`. This document states what is built.

Beside it, `vm/lua.giz` (`gizvm/lua`) is Lua 5.1 to embed: a small interpreter of its own, generic over the host that
adds libraries (GizDB KV adds `redis` for EVAL). It keeps Lua's byte strings and tables, and a run's values live in
arenas that the run's end drops, so it needs no collector.

## 1. Run

```sh
bin/gizlang FILE.py ARG...                                # a Python program: run builds the VM and runs it
bin/gizlang FILE.js|FILE.ts ARG...                        # a JavaScript or TypeScript program, the same way
bin/gizlang build FILE.js -o app                          # the VM with the script's project, see below
bin/gizlang build --fast vm/package.json -o /tmp/gizvm    # a fast build of the VM
/tmp/gizvm FILE.js|FILE.py ARG...
bin/gizlang test vm                                       # tests/vm/run.giz
```

Flags go before the file:

| Flag | Effect |
| --- | --- |
| `--no-jit` | The interpreter only |
| `--jit-eager` | Each function compiles at its first call, each loop at its first turn |
| `--exit-stress` | `--jit-eager`, and a guard exits at a random countdown |
| `--gc-stress` | A collection at each slow allocation (each eighth one full); a dead object is poisoned, a native that gets a dead argument ends the run, and each minor collection checks that no marked object holds an unmarked one |
| `--rope-stress` | Each concatenation of two characters or more makes a rope, so a reader that skips `flat()` shows |
| `--jit-trace` | Reports each compile, with its code's address and size (the lines of a profiler's symbol map, such as perf's `/tmp/perf-PID.map`), and each exit; the code memory goes to `gizvm-code.bin` |
| `--jit-mir` | Prints each graph before and after the optimizer |
| `--vm-stats` | Counts compiled code's slow operations by opcode, native calls by id, the generic paths and the keys that take them; writes them to standard error at the end |
| `--dump` | Prints the bytecode and stops |
| `--python` | The arguments after it are CPython's command line (`-c`, `-m`, a script, `-`), as `giz python` passes them |

## 2. Layers

| Layer | Files | What it does |
| --- | --- | --- |
| Values and objects | `core.giz`, `object.giz`, `bigint.giz` | One 64-bit word per value: an address, a small special, an int of 48 bits (top 16 bits 0xFFFE), or a double's bits plus 2^49. An object has a header, a map (hidden class), out-of-line slots, elements and 4, 8 or 16 inline slots. A Python instance is an object whose map's prototype is its class. The maps of a chain that adds one key after another share one keys array and one lookup table. A string is UTF-8 with its length in characters; a concatenation of 256 bytes or more is a rope (its two parts), which its first byte reader flattens once, so `s += t` costs `t` |
| Memory | `heap.giz` | Mark-region (Immix) collector with two generations that do not move. A small object's mark is a bit in a bitmap beside the start bits, and the marking marks its lines, so the sweep reads no dead object. Marks stay set, so the marked objects are the old ones: a minor collection (each 8 MiB allocated; twice as far, up to the live bytes, after one where over half of the young bytes lived, and half as far after one where they did not) marks from the roots and the dirty cards of old objects; a full one clears the marks when the old bytes doubled. A value store marks the 512-byte card of its address (`core.giz` written): the heap is reserved at 2^44 and the card of address A is at A >> 9. The native stack and the registers `getcontext` saved are scanned conservatively, so a collection needs no machine code. The code memory (one range mapped writable and executable at two addresses: a memory file on Linux, a Mach remap on macOS) is made at the first code the VM writes, so `--no-jit` maps no executable page. What differs between systems (the reservation at a fixed address, the zeroing of a dead heap, the code memory, the stack range, library flags) is the runtime's (`runtime/os.giz`, `runtime/memory.giz`), reached through `gizlang/native` and `gizlang/task` |
| Front ends | `jsparse.giz`, `pyparse.giz`, `ast.giz`, `compile.giz` | Both languages to one tree, then to one register bytecode (`bytecode.giz`). The JavaScript scanner is the SDK's `gizlang/jslex`, which gizapp's assets read scripts with too |
| Interpreter | `interp.giz`, `runtime.giz`, `define.giz`, `builtins.giz`, `pybuiltins.giz`, `realm.giz` | The dispatch loop with inline caches; the full meaning of each operation once, per language. `runtime.giz` is the object model, a proxy's traps and a typed array's elements included; `define.giz` defines the built-in values a realm makes |
| JavaScript built-ins | `jsobject.giz`, `jsasync.giz` | Symbols, property attributes (read-only, hidden, fixed) and extensibility in the maps, Object reflection, Reflect; promises with their jobs, async functions (an await yields to a driver that waits with no closure), async generators, for await, async-from-sync iterators. An object of a built-in class with state (a promise, a timer) is a host object: its map carries the class brand, and its internal words come before its inline slots, so its properties have the usual inline caches |
| Event loop | `loop.giz` | One loop for every language: the job queue (microtasks), timers (a binary heap by due time) and immediates, run after the program in Node's order until no referenced timer or immediate is left |
| Binary data | `typed.giz`, `jsbinary.giz` | ArrayBuffer (resizable, transferable), SharedArrayBuffer, the twelve typed arrays, DataView and Atomics: a buffer is a host object over a raw block, a typed array or view a host object over a buffer, an offset and a length; elements are read and written in place and reach `o[i]`, `in`, keys and iteration through the runtime hooks |
| Date | `jsdate.giz` | A host object holding its time value; local time from the C library zone (`localtime_r`), ISO and English date parsing, the setters and text forms |
| Weak references | `jsweak.giz`, `heap.giz` | WeakMap, WeakSet, WeakRef and FinalizationRegistry, and Python's `weakref.ref`, over weak tables (raw blocks the collector does not trace): after marking, an ephemeron keeps its value only while its key lives, and a registry entry whose target died is queued for the event loop's cleanup |
| WebAssembly | `wasm.giz`, `jswasm.giz` | `gizvm/wasm`: WebAssembly 2.0 (SIMD, multi-value, sign extension, saturating conversions, bulk memory, reference types), decoded and validated in one pass to a flat code whose branches carry their target, arity and stack height, run by a typed interpreter over 64-bit slots on the SDK alone. A v128 takes two slots, and each SIMD operation is one Gizlang SIMD operation on them (`wasmsimd.giz`), so the compiler gives it the machine's vector instructions; the embedder owns a memory's storage. `jswasm.giz` is the JavaScript API (Module, Instance, Memory, Table, Global, the error classes, validate, compile, instantiate and the streaming forms), made at the first read of the global: a memory's storage is an ArrayBuffer of the realm, so `Memory.buffer` is the memory, and a grow detaches the old buffer, and a v128 at the boundary is a TypeError. The spec's core tests, the SIMD ones included, pass (`conformance wasm run`, [README](https://github.com/gizai/gizlang/blob/main/tools/conformance/README.md#webassembly)). Wasm code does not go through the JIT yet |
| Iterator helpers | `jsiter.giz` | `Iterator`, `Iterator.from` and the lazy and eager methods of `Iterator.prototype` over the VM's own iterators and any object with `next` |
| Modules | `jsmodule.giz`, `jseval.giz` | CommonJS and ES modules resolved as Node resolves them (package.json `main`, `exports`, `imports`, `node_modules`, `.ts`; a module is its real path, so a link loads its target), JSON modules, `eval` and `new Function` with completion values, syntax errors named by file and line |
| Decorators | `jsdecorate.giz`, `compile.giz` | A class with decorators or `accessor` elements is compiled to a call of a JavaScript runtime (TC39 2023: kinds, `context`, `addInitializer`, `access`, `metadata`) that the first such class evaluates; a `.ts` file takes the same path |
| Explicit resource management | `jsparse.giz`, `jsusing.giz`, `jseval.giz` | The parser turns a block with `using` or `await using` into `try`/`catch`/`finally` over a scope record; `DisposableStack`, `AsyncDisposableStack` and `SuppressedError` are a JavaScript runtime that the first use of one of them, or the first `using`, evaluates |
| Intl | `jsintl.giz` | `Intl` over the `host.giz` API, made at the first read of the global: a binding of `gizlang/locale` (CLDR) for number, date (tz database zones), plural, relative time, list and collator in every locale CLDR has; segmenter, locale and display names; currency and unit names are English |
| Node | `host.giz`, `node/*.giz` | Node's own `lib/` runs on the VM, fetched by tag and commit into the cache. `host.giz` is the embedding API of the bindings; each `node/*.giz` is one `internalBinding` (`fs`, `buffer`, `net`, `crypto`, `zlib`, `os`, `url`, `v8` serialization, ...). Node starts at the first builtin `require` or the first read of a Node global (`process`, `Buffer`, `URL`, `fetch`, `structuredClone`, ...), so a plain script pays nothing |
| Script programs | `app.giz` | A binary built from a script: the VM, the files of the script's project and a trailer |
| Embedding | `main.giz`, `cli.giz` | `main.giz` is the library `gizvm`: a Gizlang program opens a JavaScript, a Web (a page's JavaScript, no Node) and a Python realm in its own process and calls them ([SYSTEM](system.md#javascript-and-python)). Each realm has its own heap. `heap.giz` claims one whole 128 GiB span and its card table in the write barrier's 128-slot address region. Occupied candidates are skipped; a card-table conflict releases the candidate's heap reservation. Retired spans stay reserved, so stale pointers cannot reach a later realm. Handles are rooted in `R_HANDLES`; a task enters a realm under `R_ENTERED`, and the collector scans that task's stack (`Task.stackTop`). `cli.giz` is the `gizvm` executable |
| JIT | `flow.giz`, `mir.giz`, `opt.giz`, `gen.giz`, `x64.giz`, `jit.giz` | Below |

The modules import one another without a cycle (`giz structure` checks it). The object model (`runtime.giz`) calls up
only through code boxes in the VM state that the upper modules set: `interp.giz` `install` a call, a construct and a
generator's resume, and `pycapi.giz` the step of an `array.array` iterator. `typed.giz` holds the bytes of binary data
(element types, buffers, the typed arrays' records) below the object model; `jsbinary.giz` has the constructors,
methods, DataView and Atomics.

`build FILE.js -o app` (also `.ts` and `.py`) copies the VM and appends the files of the script's project (the folder of
the nearest `package.json` at or above the script, else the script's folder; never a folder with `.git`; `.git` itself is
left out) and a trailer. The first start unpacks the project into `$GIZLANG_CACHE/app/KEY` and runs the entry there, so
requires, `node_modules` and file reads find the project as built. Every argument of the program is the script's.

`node:http` servers take a face of their own (`node/http.giz`): a connection of a server with Node's classes is parsed
natively, its requests and responses are objects with Node's prototypes and fields, a request's stream state is made at
its first read, and a response's head and body go out through one native write (`writeHttp` in `node/net.giz`, the
head as Node's `_storeHeader` makes it). Anything else (other classes, async hooks, diagnostics channels) runs Node's
own server code. `tests/vm/node/http-face.js` checks the bytes against Node's.

Native addons (`.node` files) load through `process.dlopen` over Node-API (`node/napi.giz`): `runtime/napi.c`,
built by `giz` into the cache as `libgiznapi` (a Linux release ships it in its core) and passed as `GIZNAPI`,
exports the `napi_*` functions. An addon runs on stacks of its own, as CPython's C does: each `napi_*` call that
needs a value switches back to the VM, which serves it and resumes. A `napi_value` is an index in the table of
the values of the calls in progress. The VM keeps no weak references, so a wrap's or an external's finalizer does
not run; async work runs its execute on a task and its complete on the loop.

A `vm` context's sandbox holds its globals; its `this` and `globalThis` are a proxy that reads a name the sandbox lacks
from the real global (one realm: the builtins are the real ones).

Not built yet: workers (`worker_threads`), function source text in `toString`.

JavaScript callables keep `name` and `length` in ordinary property slots. Their initial descriptors are read-only,
non-enumerable and configurable. Closures made by the interpreter and the JIT use the same layout. Bound callables
use the common object header and keep their target, receiver and arguments before those slots.

CommonJS `require` and namespace creation read `module.exports` through JavaScript property access. An export getter
receives the module as `this`; its exceptions reach the caller. A CommonJS namespace keeps the export value it first read.
Dynamic `import` converts its specifier to a string and rejects its promise when that conversion throws.

Python attribute writes and deletion dispatch the type's overrides first. `object.__setattr__` and
`object.__delattr__` use the shared descriptor and storage operations without dispatching the override again.

Array prototype methods read and write the original receiver through the indexed object protocol. They keep the
initial length while argument conversions and callbacks can change its elements. Mutations use throwing property
stores and deletions; copying methods read only the retained elements, in their specified order. Array iterators
read the current length on each step and stay exhausted after their first completed step.

Arrays keep logical length independently from their allocated element prefix. Far indices and indices with
descriptors use ordinary property slots; promoting an index removes its dense value. Dense JavaScript JIT loads
guard this storage contract, while Python lists keep their dense representation. Length writability, extensibility,
sealing and element freezing are independent states. Shrinking length stops at a non-configurable element.
Array-like argument copying captures length once and reads the current element storage after each getter.

JavaScript primitive wrappers are host objects with one immutable internal value. String wrappers expose UTF-16
characters and length as fixed data properties; their other properties use ordinary slots. Built-in value methods
check that internal value rather than the current prototype. Array, String, Number and Boolean constructors use
the prototype selected by `new.target`.

JavaScript strictness has one owner in the shared tree. It preserves raw directive spelling before lowering and is
used by both declaration resolution and bytecode flags. The resolver rejects strict binding and assignment names,
duplicate lexical bindings and invalid parameter lists before execution. Legacy octal literals and escapes remain
available in sloppy scripts and are rejected in strict code.
Strict global identifier stores check binding existence before writing, in the interpreter and JIT alike.

## 3. JIT

- **Property caches.** Each access site has an inline cache: one map, its location and holder, and a record of up to
  4 maps. Past 4 maps (megamorphic) the site stops filling, and the global property cache serves it: (map, key) to
  the location and holder, for data slots and accessors, filled by every generic lookup (`runtime.giz` `propHit`), so
  computed keys and natives use it too. Entries hold the prototype epoch and the collection count. The epoch moves
  only when a prototype or a class gains, loses or changes a key, or gets a new prototype: an object that is no
  prototype moves to another map instead (Express sets the prototype of each request). A prototype set on such an
  object reuses the map it made before for the same map and prototype.
  A value that is no slot is cached by its map too (`IC_VIRTUAL`): an array's or a string's length.
  An element access `o[k]` whose key is one atom or symbol that is no index (Node's `this[kHeaders]`) has a keyed
  cache: a raw record of that key and a property cache, which compiled code guards on the key and embeds like
  `o.k`. A second key makes the site generic. Each collection marks the maps, holders and keys of the feedback
  words, the polymorphic records and the keyed records. A function gets its feedback words at its first run
  (`bytecode.giz` `feedback`): most functions of a page's scripts never run.
  A read cache also holds a getter (the interpreter and the helper call it on the receiver) and an absent key
  (`IC_ABSENT`: each object of the chain is made a prototype, so a key added to one moves the epoch; compiled code
  gives undefined after the map and epoch guards). A string's methods are cached on the map all strings share. An
  index key (`{0: x} = array`) names an element, which no map holds, so it fills no cache. A string's `length` is
  cached on the strings' map; the helper reads it (compiled code has no UTF-16 count to load).
  Python's method load caches a function found on the class for the instance's map, an own attribute (a module's
  function: `math.sqrt`) for the module's map, and a classmethod called on a plain class for the class itself
  (classes with the same attribute names share a map). `super(...).m(...)` and `super().m(...)` compile to
  `LOADSUPER`, which makes no super object while the global `super` is the builtin: its cache holds the instance's
  maps, the class named and the function found after it.
- **When.** A function compiles after enough calls; a loop compiles at its header after enough turns (OSR) and is
  entered from the running interpreter frame. An OSR graph holds the outermost loop around its header: an edge out
  of it exits, and the interpreter runs on, so the code after the loop (a script's next loop) compiles later with its
  own feedback. That exit marks no site. A property access whose cache is still empty (a loop nested in the same
  graph that has not run yet) exits instead of calling the generic helper: the interpreter fills its cache, the code
  drops, and the next compile embeds the access. The site is marked, so it exits once.
- **Graph (MIR, `mir.giz`).** SSA over basic blocks, built from the bytecode and the inline-cache feedback. Types:
  Value, Int, F64, Bool, Obj, Word. Each instruction that can exit has a frame state: the interpreter frames (inlined
  ones too) and the SSA value of each live register. Calls to a known function are inlined up to depth 6 within the
  compile budget, and a function already on the chain (recursion) up to depth 3, as each level doubles its code; `new`
  of a known class inlines the constructor with the new object as `this`. A closure the code makes is a known function,
  so a callback passed to an inlined function is inlined too. A call of `forEach`, `map`, `filter`, `some`, `every`,
  `find`, `findIndex`, `reduce` or `reduceRight` on an array inlines that method's JavaScript form (`jseval.giz`
  arrayInline, made and run once at the first such native call) in place of the native. A loop header has a phi only
  for the registers the loop writes. A guard moved before its loop that fails marks the loop to keep its guards in
  place, not its first instruction generic. A call from an inlined frame writes the link stack entries of the inlined
  frames, so a stack a native captures shows them.
- **Speculation.** A guard checks what the feedback saw: an int, a double, an object's map, a function's identity, the
  prototype epoch (prototypes and Python classes only; a JavaScript own property needs none). An int that enters a
  loop (an OSR register, a word the loop keeps in a register, an invariant read) is guarded to [0, B], with B at least
  twice what it holds as the compile runs (at least 2^20, below 2^31). A property access or method call that saw 2 to
  4 maps (polymorphic) dispatches on the map to the code of each. Once a guard there failed (the site is generic), a
  read or write sends a map it has not seen to the generic helper, so a site that meets new maps does not exit
  again and again.
- **Optimizer (`opt.giz`).** In order: phis of one value go; straight-line blocks merge; value numbering; new objects
  that do not escape become the SSA values of their slots; per loop, inner first, invariant guards and pure
  instructions move before the header and each word the loop reads and writes stays in a register; value numbering
  again; int ranges; unused pure instructions go. Int ranges come from constants, arithmetic, the compares of
  dominating branches, the entry guards and the trip count of a counted loop. A sum or product that fits needs no
  overflow check, and a remainder or quotient of a dividend that is not negative by a constant needs no sign
  correction (below 2^32: two multiplies, Lemire's method).
- **Code (`gen.giz`).** Linear-scan registers, x86-64. An unguarded result is computed in its own register; a guarded
  one is written there after its last exit. Rare paths (a JavaScript double that holds an int) are out of line. A
  value across calls takes rbx or rbp. When it has more uses than twice the calls it crosses (a call on a branch that
  only leads to exits does not count), it can take any other register instead: each call saves that register before
  it and restores it after. Otherwise it lives in a spill slot.
- **Generators.** A generator keeps its frame in a VALUES object and runs it on the VM stack at each resume. Its
  code compiles like a loop's: each place it resumes is an entry, and a yield is an exit that returns to the resume.
  A generator expression that `list`, `tuple`, `set`, `sum` or another built-in consumer takes at once (and no
  assignment hides that name) compiles as a list comprehension, with no generator.
- **Helpers.** A call of the builtin `len`, `range` or `int` calls its runtime helper with no native call, and so do
  `list.append` and `list.pop` (`pop(i)` of an int too). `math.sqrt` of a number that is not negative is one
  instruction; `min` and `max` of two numbers are a compare, and `abs` of an int or a float is a negation. Any other
  argument calls the native. `object.__init__(self)` is no call. A call with
  keywords, `in` and `await` are helper calls too, and so are closures, object literal keys (a literal's own key
  takes its inline cache: the next map and a store), getters, setters, computed keys, `typeof`, `~`, template strings,
  `throw`, Python's `raise` (so a function with one can be inlined), `instanceof` and the `arguments` array. A call of a frequent native (`builtins.giz` `nativeIntrinsic`: `toLowerCase`,
  `charCodeAt`, `indexOf`, `slice`, `Array.isArray` and others) seen at the site is the helper `H_NATIVE`: its plain
  case runs with no frame, else the native call. An addition at a site that saw only strings is two kind guards and the concatenation. `===` against undefined, null, a boolean or an object, and of
  `typeof` against a literal, compares the words. A `new` of one constructor seen is inlined: a base one with the object it makes from new.target's prototype as this, a derived one with new.target as its self word. Its `super(...)` then inlines the parent the same way (the prototype of the known callee, with the same new.target). A `new` or `super(...)` that is not inlined takes the generic call with its mark (`jitCall` constructs; a super call reads the parent at run time), never a slow instruction. A spread call, `new` or `super(...)` (`f(...xs)`, `f(*t, **d)`) is the generic call with a spread mark: `jitCall` makes the arguments from the array (and Python's dict) in place, as the interpreter does. The spread's items (`EXTEND`) are a helper. No helper flushes the frame, so a function that holds them can still be inlined. After each native call, compiled code reads the Gizlang status word: a run-time fault in the VM's own code (an index out of bounds) returns at once, so the fault is reported with its stack.
- **Calls.** A call of a known function, or of one FuncInfo, enters its compiled code. A JavaScript call of a simple
  function with another count of arguments is entered or inlined the same way: a missing argument is undefined, an
  extra one is dropped. JavaScript parameter defaults run in the function's prologue, so a function with them is still
  simple. A Python call of a known function that leaves out parameters with defaults passes the defaults as
  constants (setting `__defaults__` moves the epoch). A Python class called with no arguments that is a list subclass
  of list's own `__new__` and `__init__` is its new instance. A call of a plain class (metaclass `type`, object's
  `__new__`) makes the instance inline and inlines an `__init__` that returns nothing, with its frame past the
  caller's registers. An exit there keeps the class in the call's register, and the frame's return to a call of a
  class gives its self word, the instance. A call of a known native goes from the generic call straight to `callNative`. A callee seen only at run time
  is checked inline (a compiled simple function of that many parameters) and entered the same way; any other callee
  takes the generic call.
- **Exits.** A failed guard writes the live values of each frame (boxed), makes the objects and iterators the
  optimizer removed, and the interpreter continues at that instruction. A failed guard marks its site, so the next
  compile takes the generic path there; a failed range guard stops only the range guards of its loop. After too many
  exits the code is dropped and the function compiles again; after too many drops it stays in the interpreter. An exit of a loop that the interpreter entered (OSR) returns to that
  interpreter, which runs on from the exit's instruction, so a loop that exits and enters again keeps the native stack
  flat.

## 4. Tests

`tests/vm/run.giz` runs each program in `tests/vm/cases` in four modes (`--no-jit`, `--jit-eager`, `--exit-stress`,
`--exit-stress --gc-stress --rope-stress`) and compares the output with `NAME.expected`, what Node 24 or CPython 3.12 prints
(`PYTHONHASHSEED=0`). A program named `fail.*` ends with an uncaught error. `tests/vm/node` holds the programs that
start Node's lib (`--node`: modules, event loop, `structuredClone`, `net` and `http`); they run in three modes.
`napi/addon.js` loads `napi/addon.c`, a Node-API addon the suite builds with clang.

## 5. Performance

`bench/vm` holds the programs; `bin/gizlang bench/vm/run.giz` runs every one of them and checks that the VM prints what the
reference prints. The table is a release build on a build host's bench CPUs (2026-10-24), each program
as a whole process, best of 3 (the empty programs best of 5), the VM and the reference alternately (Bun 1.3.11, PyPy
7.3.20). Ratio = reference time / VM time (above 1: the VM is faster).

| Program | VM ms | Reference ms | Ratio |
| --- | --- | --- | --- |
| fib.js (fib 35) | 82.0 | Bun 66.0 | 0.80 |
| loop.js | 209.0 | Bun 363.0 | 1.74 |
| obj.js | 52.0 | Bun 94.0 | 1.81 |
| prop.js | 337.0 | Bun 416.0 | 1.23 |
| method.js | 219.0 | Bun 375.0 | 1.71 |
| fib.py (fib 35) | 64.0 | PyPy 100.0 | 1.56 |
| loop.py | 264.0 | PyPy 362.0 | 1.37 |
| nbody.py | 229.0 | PyPy 251.0 | 1.10 |
| attr.py | 94.0 | PyPy 134.0 | 1.43 |
| method.py | 68.0 | PyPy 129.0 | 1.90 |
| empty.js | 6.0 | Bun 8.0 | 1.33 |
| empty.py | 5.0 | PyPy 27.0 | 5.40 |
| callbacks.js | 91.0 | Bun 62.0 | 0.68 |
| classes.js | 54.0 | Bun 46.0 | 0.85 |
| closures.js | 97.0 | Bun 63.0 | 0.65 |
| collections.js | 249.0 | Bun 177.0 | 0.71 |
| json.js | 182.0 | Bun 111.0 | 0.61 |
| strings.js | 178.0 | Bun 106.0 | 0.60 |
| chaos.py | 403.0 | PyPy 360.0 | 0.89 |
| deltablue.py | 637.0 | PyPy 638.0 | 1.00 |
| go.py | 2271.0 | PyPy 2942.0 | 1.30 |
| nqueens.py | 2872.0 | PyPy 1146.0 | 0.40 |
| raytrace.py | 623.0 | PyPy 364.0 | 0.58 |
| richards.py | 866.0 | PyPy 560.0 | 0.65 |

The micro programs run one hot loop the JIT compiles whole. The real programs spend their time where compiled code
still calls the runtime: callbacks of natives (`reduceRight`, `map`), calls whose callee varies, object allocation and
attribute reads of many classes.

A Python arithmetic site that saw ints and floats compiles three paths: the int op for two ints, the double op for
two numbers, and the generic helper for anything else, so neither kind exits. A site whose left operand had one or
two classes calls their operator method (`__sub__`), inlined when it fits, past the frame's registers. An exit in it
keeps the operands, so its NotImplemented still tries the reflected method. The callbacks a native runs count as back
edges of the interpreted loop that called it: a loop of 400 turns that maps 5000 rows compiles, and its map inlines. Compiled
code allocates objects, Python instances and closures from the current hole itself, and calls the allocator only when
the hole is full.

A named property read whose map the feedback saw is two loads: the map compare and the slot.

A web realm (`main.giz` `web`) compiles a function at its first call. The parser skips its body with a scan of the
tokens that keeps its free names and directive (`jsparse.giz` `lazyBody`). The function's FuncInfo holds the span
of the source and the free names (`FI_LAZY`), and `compile.giz` `compileLazy` parses and compiles it when it is
first entered. A parenthesized function, `(function () {...})()`, is compiled at once. Nested lazy functions share
one copy of the source. A body with `eval`, `with`, `super` or `new.target` is compiled at once. A syntax error in
a skipped body is raised at the first call. A module's tokens and tree are freed before its body runs. On
github.com, 10% of the largest bundle's tree is built. A pattern's automata are built only after its searches
have scanned 4096 units (`gizlang/regex` `EsRegex.used`). Before that, its compiled code runs. Each set of
automata is about 150 KB.

FastAPI (`/bench` returning a small dict, the ASGI app called in process, 10000 calls after 3000): VM 45.3 us,
CPython 3.15 27.1 us a call (a build host bench CPUs, 2026-10-20). A regex match (`re` over the native `_sre`) is 0.43 us
on the VM and 0.12 us on CPython (a build host; the bridge took 1.25 us).

## 6. Pitfalls

- A binary in `/tmp` does not identify its sources. Keep the source revision and the uncommitted diff with each
  comparison. Run the baseline and the change on the same host, in turn, with the same build mode and Python bridge,
  and read engine versions from that run.
- List arithmetic keeps Python semantics before specialization: `+=` keeps the list's identity, `+` makes a new list,
  subclasses can override operators, and JavaScript arrays coerce. `vm/object.giz` owns list storage;
  `tests/vm/cases/list-subclass-ops.py` and `array-arith.js` cover the boundary.
- An interpreter fast path still records feedback for the JIT. Fewer interpreter helper calls do not prove that the
  compiled path improved: check the emitted MIR and the work counters.
- An embedded VM needs the same environment for Python's native modules as a Python entry. `tools/cli/build.giz` owns
  that setup for `giz run`; test an import such as `json` without a hand-set `GIZPYTHON`.
- A bytecode pattern can hold a `MOV` between a call and `GETITER`. An escaping iterator stays an iterator: its aliases
  can see it run out.
- `OP_NEWSET` operand C is the number of input registers, not a capacity. The empty-set and comprehension forms carry
  their flags in operand D.
- A subclass constructor keeps its constructor metadata: `setPrototype(vm, f, parent)` changes the prototype lookup
  and keeps `length` and `name` in their inline slots. Giving `f` the map of `rootMapFor(vm, parent, ...)` wipes those
  slots, and the subclass then reports the name of its base class.
- Generators and async generators are ordinary objects. In strict mode a property store on one (`iter.stream = stream`
  in Node's readable streams) throws if `hasSlots` refuses `K_ITER` or if a receiver check compares maps shallowly
  (`mapOf(gen) === st(vm, R_ASYNC_GEN_MAP)`); follow transitions to the root map through `M_PARENT`.
- A sparse array has no backing store for its holes (`O_ELEMENTS == 0` or `cap < length`). Spread, `Array.from` and
  `listFromArrayLike` check the capacity before they read `ld(v, O_ELEMENTS) + 8`.
- Semantic output and the speed gate are separate checks. A failure on unchanged HEAD is a baseline defect, not a pass.
  A benchmark comparison keeps every row, losing ones included, and is measured anew for each edit: wall time and peak
  memory of release builds on the same CPUs.
