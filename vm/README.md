# @vok/vm

VokVM (`vm/`): the polyglot virtual machine for JavaScript (ES2025), TypeScript, Python 3, WebAssembly (including 128-bit SIMD), and embedded Lua 5.1.

```ts
import * as Vm from "@vok/vm";
import * as Lua from "@vok/vm/lua";
```

## Layout

- `vm/heap.vok`, `vm/bytecode.vok`, `vm/runtime.vok`: value representation, heap management, and the shared bytecode interpreter.
- `vm/jsparse.vok`, `vm/compile.vok`, `vm/builtins.vok`, `vm/jsregexp.vok`: ECMAScript and TypeScript parser, bytecode compiler, standard built-in objects, and RegExp engine.
- `vm/node/`: Node.js compatibility layer (`fs`, `http`, `crypto`, `child_process`, `worker_threads`, module resolution, and `napi.vok` over `runtime/napi.c`).
- `vm/pyparse.vok`, `vm/compile.vok`, `vm/pycapi.vok`: Python parsing, shared bytecode compilation, and the bidirectional CPython C-extension bridge (`runtime/cpython.c`).
- `vm/wasm.vok`, `vm/wasmsimd.vok`: WebAssembly binary decoder, validator, interpreter, and SIMD lane operations.
- `vm/lua.vok` (`package: vm-lua`): standalone Lua 5.1 lexer, parser, and tree-walking AST interpreter depending only on `sdk`, used by `vokdb` KV scripts without linking the full JS/Python VM.

## Documentation

- Guides: [Language interop](../docs/guides/javascript-python.md), [C and C++ interop](../docs/guides/c-cpp.md)
- Internals: [VM internals](../docs/internals/vm.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
