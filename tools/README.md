# tools

Developer toolchain, CLI, language server, debugger, profiler, package manager, and release distribution (`tools/`).

## Layout

- `tools/cli/` (`package: cli`): the `giz` command-line program (`main.giz`, `commands.giz`):
  - `build.giz`, `compile.giz`, `toolchain.giz`, `unitlibs.giz`, `split.giz`, `buildstore.giz`, `slots.giz`: incremental unit compilation, ThinLTO function splitting, distributed build cache, and local/remote build slot admission.
  - `structure.giz`, `repository.giz`: the structural guard (`bin/gizlang structure`) enforcing package boundaries, single-owner concepts, duplicate detection, and code ownership.
  - `format.giz`, `modern.giz`, `edits.giz`, `facts.giz`: source formatter and semantics-checked codemod engine (`bin/gizlang fmt`).
  - `test.giz`, `bench.giz`, `ci.giz`, `doc.giz`, `deploy.giz`: parallel test runner, benchmark harness, CI gate, documentation generator, and live deployment client.
- `tools/lsp/` and `tools/vscode/`: Language Server Protocol implementation and VS Code extension.
- `tools/cli/debug.giz`, `tools/cli/debuginfo.giz`: debugger commands and DWARF debug information.
- `tools/perf/`: low-overhead sampling profiler, flamegraph/critical-path analyzer, and session comparator (`bin/gizlang profile`).
- `tools/distribution/` (`package: release`, `package: distribution`): Ed25519-signed release envelopes, cross-target sysroots, Mach-O/ELF packaging, and installer generation.
- `tools/conformance/`: external specification test harnesses (Test262, TypeScript, CPython, Node.js, WebAssembly spec, SQL logic tests).

## Documentation

- Guides: [Command line](../docs/guides/command-line.md), [Debugging](../docs/guides/debugging.md), [Editors](../docs/guides/editors.md), [Performance](../docs/guides/performance.md)
- Internals: [Tools internals](../docs/internals/tools.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
