# compiler

The Gizlang compiler (`compiler/` and `compiler/driver/`): lexes, parses, type-checks, verifies ownership and effects, and lowers `.giz` programs and packages to LLVM IR.

```sh
bin/gizlang bootstrap
bin/gizlang check FILE.giz
```

## Layout

- `compiler/lexer.giz`, `compiler/tokens.giz`: UTF-8 tokenization, template and markup literal scanning, and token stream representation.
- `compiler/parser.giz`, `compiler/markup.giz`: recursive-descent parser for Gizlang declarations, statements, expressions, `try`/`finally`/`using` lowering, and embedded `.ghtml` markup.
- `compiler/checker.giz`, `compiler/types.giz`, `compiler/builtins.giz`: type inference, generic instantiation, union narrowing, `T throws E` propagation, and effect verification.
- `compiler/ownership.giz`, `compiler/managed.giz`: deterministic reference-counted buffer lifecycle (`gizlang_rc_retain` / `gizlang_rc_release`) and precise GC shadow-stack root frame emission for `Ref<T>`.
- `compiler/llvm.giz`, `compiler/emit.giz`, `compiler/ir.giz`, `compiler/runtimecall.giz`: LLVM IR generation, SIMD vector intrinsic lowering, and multi-target ABI emission (`x86-64`, `aarch64`, `riscv64`, `wasm32`, `avr`).
- `compiler/graph.giz`, `compiler/projection.giz`, `compiler/facts.giz`: canonical graphs, source projection, and checked facts for developer tools.
- `compiler/driver/`: the compiler driver (`main.giz`), resident incremental check server (`resident.giz`, `transaction.giz`), diagnostic explanations (`explain.giz`), and IDE/LSP inspection queries (`inspection.giz`).

## Architectural Invariants

- **Zero external dependencies**: `compiler` imports no other package (`depends:` is empty in [structure/packages](../structure/packages)). Its SDK modules are bundled alongside the binary (`compiler/sdk.pin`).
- **Workspace allocation**: The core compiler operates over a flat arena workspace (`compiler/layout.giz`) with explicit memory limits.
- **Bootstrap fixed point**: Any change to `compiler/` must reach a two-stage LLVM IR fixed point via `bin/gizlang bootstrap`.

## Documentation

- Internals: [Compiler internals](../docs/internals/compiler.md)
- Language specification: [Language reference](../docs/reference/language.md), [TypeScript differences](../docs/reference/typescript.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
