# compiler

The Vok compiler (`compiler/` and `compiler/driver/`): lexes, parses, type-checks, verifies ownership and effects, and lowers `.vok` programs and packages to LLVM IR.

```sh
bin/vok bootstrap
bin/vok check FILE.vok
```

## Layout

- `compiler/lexer.vok`, `compiler/tokens.vok`: UTF-8 tokenization, template and markup literal scanning, and token stream representation.
- `compiler/parser.vok`, `compiler/markup.vok`: recursive-descent parser for Vok declarations, statements, expressions, `try`/`finally`/`using` lowering, and embedded `.vhtml` markup.
- `compiler/checker.vok`, `compiler/types.vok`, `compiler/builtins.vok`: type inference, generic instantiation, union narrowing, `T throws E` propagation, and effect verification.
- `compiler/ownership.vok`, `compiler/managed.vok`: deterministic reference-counted buffer lifecycle (`vok_rc_retain` / `vok_rc_release`) and precise GC shadow-stack root frame emission for `Ref<T>`.
- `compiler/llvm.vok`, `compiler/emit.vok`, `compiler/ir.vok`, `compiler/runtimecall.vok`: LLVM IR generation, SIMD vector intrinsic lowering, and multi-target ABI emission (`x86-64`, `aarch64`, `riscv64`, `wasm32`, `avr`).
- `compiler/graph.vok`, `compiler/projection.vok`, `compiler/facts.vok`: canonical graphs, source projection, and checked facts for developer tools.
- `compiler/driver/`: the compiler driver (`main.vok`), resident incremental check server (`resident.vok`, `transaction.vok`), diagnostic explanations (`explain.vok`), and IDE/LSP inspection queries (`inspection.vok`).

## Architectural Invariants

- **Zero external dependencies**: `compiler` imports no other package (`depends:` is empty in [structure/packages](../structure/packages)). Its SDK modules are bundled alongside the binary (`compiler/sdk.pin`).
- **Workspace allocation**: The core compiler operates over a flat arena workspace (`compiler/layout.vok`) with explicit memory limits.
- **Bootstrap fixed point**: Any change to `compiler/` must reach a two-stage LLVM IR fixed point via `bin/vok bootstrap`.

## Documentation

- Internals: [Compiler internals](../docs/internals/compiler.md)
- Language specification: [Language reference](../docs/reference/language.md), [TypeScript differences](../docs/reference/typescript.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
