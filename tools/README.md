# tools

Developer toolchain, CLI, language server, debugger, profiler, package manager, and release distribution (`tools/`).

## Layout

- `tools/cli/` (`package: cli`): the `giz` command-line program (`main.giz`, `host.giz`, `commands.giz`):
  - `host.giz`: ultra-thin zero-glibc installed `bin/gizlang` host (`@giz/core`) handling package/component management, live-reload hosting, and in-process `dlopen` plugin dispatch.
  - `build.giz`, `compile.giz`, `toolchain.giz`, `unitlibs.giz`, `split.giz`, `buildstore.giz`, `slots.giz`: incremental unit compilation, ThinLTO function splitting, distributed build cache, and local/remote build slot admission.
  - `structure.giz`, `repository.giz`: the structural guard (`bin/gizlang structure`) enforcing package boundaries, single-owner concepts, duplicate detection, and code ownership.
  - `format.giz`, `modern.giz`, `edits.giz`, `facts.giz`: source formatter and semantics-checked codemod engine (`bin/gizlang fmt`).
  - `test.giz`, `bench.giz`, `ci.giz`, `doc.giz`, `deploy.giz`, `packages.giz`: parallel test runner, benchmark harness, CI gate, documentation generator, live deployment client, and package/component manager.
- `tools/dev/`: developer CLI plugin entry (`main.giz` -> `libgiz_tool_dev.so`, packaged inside `@giz/compiler`).
- `tools/lsp/` and `tools/vscode/`: Language Server Protocol implementation (`libgiz_tool_lsp.so`) and VS Code extension.
- `tools/repl/`, `tools/codec/`: interactive REPL (`libgiz_tool_repl.so`) and JSON codec generator (`libgiz_tool_codec.so`).
- `tools/cli/debug.giz`, `tools/cli/debuginfo.giz`: debugger commands and DWARF debug information.
- `tools/perf/`: low-overhead sampling profiler, flamegraph/critical-path analyzer, and session comparator (`bin/gizlang profile`).
- `tools/metal/`: fake Objective-C/Metal runtime (`fake_metal.giz`) and MSL syntax checker (`syntax.giz`, `metal_stdlib`) shared by hardware and AI Metal tests.
- `tools/distribution/` (`package: release`, `package: distribution`): Ed25519-signed release envelopes, modular `@giz/*` component graph (`components.giz`), package/CAS store rules (`packages.giz`), cross-target sysroots, Mach-O/ELF packaging, and installer generation.
- `tools/conformance/`: external specification test harnesses (Test262, TypeScript, CPython, Node.js, WebAssembly spec, SQL logic tests).

## Documentation

- Guides: [Command line](../docs/guides/command-line.md), [Debugging](../docs/guides/debugging.md), [Editors](../docs/guides/editors.md), [Performance](../docs/guides/performance.md)
- Internals: [Tools internals](../docs/internals/tools.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
