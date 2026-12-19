# tools

Developer toolchain, CLI, language server, debugger, profiler, package manager, and release distribution (`tools/`).

## Layout

- `tools/cli/` (`package: cli`): the `vok` command-line program (`main.vok`, `host.vok`, `commands.vok`):
  - `host.vok`: ultra-thin zero-glibc installed `bin/vok` host (`@vok/core`) handling package/component management, live-reload hosting, and in-process `dlopen` plugin dispatch.
  - `build.vok`, `compile.vok`, `toolchain.vok`, `unitlibs.vok`, `split.vok`, `buildstore.vok`, `slots.vok`: incremental unit compilation, ThinLTO function splitting, distributed build cache, and local/remote build slot admission.
  - `structure.vok`, `repository.vok`: the structural guard (`bin/vok structure`) enforcing package boundaries, single-owner concepts, duplicate detection, and code ownership.
  - `format.vok`, `modern.vok`, `edits.vok`, `facts.vok`: source formatter and semantics-checked codemod engine (`bin/vok fmt`).
  - `test.vok`, `bench.vok`, `ci.vok`, `doc.vok`, `deploy.vok`, `packages.vok`: parallel test runner, benchmark harness, CI gate, documentation generator, live deployment client, and package/component manager.
- `tools/dev/`: developer CLI plugin entry (`main.vok` -> `libvok_tool_dev.so`, packaged inside `@vok/compiler`).
- `tools/lsp/` and `tools/vscode/`: Language Server Protocol implementation (`libvok_tool_lsp.so`) and VS Code extension.
- `tools/repl/`, `tools/codec/`: interactive REPL (`libvok_tool_repl.so`) and JSON codec generator (`libvok_tool_codec.so`).
- `tools/cli/debug.vok`, `tools/cli/debuginfo.vok`: debugger commands and DWARF debug information.
- `tools/perf/`: low-overhead sampling profiler, flamegraph/critical-path analyzer, and session comparator (`bin/vok profile`).
- `tools/metal/`: fake Objective-C/Metal runtime (`fake_metal.vok`) and MSL syntax checker (`syntax.vok`, `metal_stdlib`) shared by hardware and AI Metal tests.
- `tools/distribution/` (`package: release`, `package: distribution`): Ed25519-signed release envelopes, modular `@vok/*` component graph (`components.vok`), package/CAS store rules (`packages.vok`), cross-target sysroots, Mach-O/ELF packaging, and installer generation.
- `tools/conformance/`: external specification test harnesses (Test262, TypeScript, CPython, Node.js, WebAssembly spec, SQL logic tests).

## Documentation

- Guides: [Command line](../docs/guides/command-line.md), [Debugging](../docs/guides/debugging.md), [Editors](../docs/guides/editors.md), [Performance](../docs/guides/performance.md)
- Internals: [Tools internals](../docs/internals/tools.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
