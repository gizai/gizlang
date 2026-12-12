# Giz CLI (`@gizai/cli`)

**Zero Python · Zero PyTorch · Zero Telemetry · 100% Local Single Binary.**

`giz` (as in *gizmo*) runs native local LLM and media inference across **NVIDIA CUDA**, **AMD ROCm/HIP**, **Apple Silicon Metal**, and **CPU**, with a built-in localhost Web Console and drop-in OpenAI / Anthropic / MCP APIs — plus the open-source [Gizlang](https://github.com/gizai/gizlang) native toolchain (`giz init`, `check`, `run`, `test`, `build`, `live`).

**No account, no login, and no cloud connection required for local inference or development.**

[GitHub](https://github.com/gizai/gizlang) · [Benchmarks & Inference](https://gizstack.com/inference) · [Docs](https://gizstack.com/docs) · [Models on Hugging Face](https://huggingface.co/gizai) · [giz.ai](https://www.giz.ai)

## Install

Choose either the standalone native binary (no Node.js needed) or npm:

### Direct native binary (recommended on Linux & macOS — zero Node.js, zero glibc)

```bash
# Linux x86-64 & macOS (Apple Silicon arm64 / Intel x86-64)
curl -fsSL https://gizstack.com/install | sh
```

```powershell
# Windows x64 (PowerShell)
irm https://gizstack.com/install.ps1 | iex
```

### Via npm (Linux, macOS & Windows — Node.js 20.12+)

```bash
npm install -g @gizai/cli
giz --version
```

> **How `@gizai/cli` works:** On the first local toolchain or inference command, `giz` downloads the Ed25519 + SHA-256 verified native binary for your OS into `~/.giz` (`GIZ_INSTALL`), showing its size first. No telemetry is collected: the one background task is a version check a day, an anonymous read of the public release lists (`GIZ_NO_UPDATE_CHECK=1` turns it off).

Update later with `giz upgrade`: it installs the newest toolchain. The npm package only installs and starts the toolchain, so it changes rarely (`npm update -g @gizai/cli`).

## Local LLM inference (100% offline, no account)

```bash
# Check local CPU/GPU hardware and runtime readiness
giz doctor

# Serve Qwen4-35B-A3B NVFP4 directly from Hugging Face
# Auto-adapts from 32 GB RTX 5090 (9,317.6 tok/s peak) to 16 GB GPUs, AMD Strix Halo UMA & 8 GB laptops
giz serve gizai/Qwen4-35B-A3B-Gizlang-NV4 --port 8000

# Or try a small local model on any laptop or CPU
giz serve Qwen/Qwen3.5-0.8B --port 8000

# List detected local GPUs, NPUs, and CPU memory
giz llm devices
```

Every `giz serve` instance automatically exposes on `http://127.0.0.1:8000`:
- **Built-in localhost Web Console** (`Playground`, `Models` Hugging Face hot-swap, `Monitor` with 1-click benchmarks & live GPU/KV telemetry, and copy-ready `API` snippets)
- **OpenAI API** (`/v1/chat/completions`, `/v1/completions`, `/v1/models`)
- **Anthropic Messages API** (`/v1/messages` — drop-in for Claude Code)
- **Local MCP endpoint** (`/mcp`)

## Local Gizlang toolchain (Apache-2.0, no account)

Compile TypeScript-syntax `.giz` programs natively through LLVM with zero Python or Node runtime overhead:

```bash
giz init hello && cd hello
giz check main.giz
giz run main.giz
giz test
giz build main.giz
```

## Optional: GizStack & giz.ai cloud account (`giz auth login`)

Everything above runs **100% locally without an account**. If you also want hosted cloud models, Drive, Computers, Apps, or cloud MCP tools on [gizstack.com](https://gizstack.com) / [giz.ai](https://www.giz.ai), sign in once:

```bash
giz auth login                                   # opens your browser, one-time sign-in
giz chat gpt-6-luna "Say hello in Korean"        # hosted cloud text model
giz generate image "A paper observatory at blue hour"
giz credits                                      # check hosted balance
giz --help                                       # every command
```

Full cloud account & MCP guide: [Use your Giz account from the command line](https://github.com/gizai/gizlang/blob/main/docs/guides/giz-account.md).

## Authentication and security (optional cloud login)

- `giz auth login` uses browser OAuth with a loopback callback; the CLI never sees or stores your password.
- Credentials are stored as JSON in `~/.config/giz/credentials.json` with mode `0600` (owner only), written atomically. `GIZ_CONFIG` overrides the path. `giz auth logout` revokes the token and removes the file.
- `giz auth status --json` shows the granted scopes; a missing scope error names the permission it needs. After updating from 1.0.1, sign in again to grant `giz.inference`.
- Create a scoped API key with `giz api-key create "My app"` (the secret is shown once). Set `GIZ_TOKEN` only for short-lived automation.
- An OAuth access token copied by hand expires after one hour. Prefer `giz mcp add`, which refreshes it for you.

## Configuration

| Variable | Purpose |
| --- | --- |
| `GIZ_TOKEN` | Use this API key or token instead of the stored login |
| `GIZ_CONFIG` | Path of the credentials file |
| `GIZ_NO_UPDATE_CHECK=1` | Turn off the update notice |

The update check is cached for up to 24 hours and prints only in interactive terminals.

## Upgrading from 1.x

Version 2.0 removes `giz capability` with no alias. Skills, MCP servers and Agents now install as one plugin.

| 1.x | 2.0 |
| --- | --- |
| `giz capability list` | `giz connection list` (connected apps), `giz plugin list` (installed plugins) |
| `giz capability search skill\|mcp QUERY` | `giz plugin search QUERY [--origin skill\|mcp]` |
| `giz capability install skill\|mcp ID --query QUERY` | `giz plugin install ID --query QUERY` |
| `giz capability update\|remove ID` | `giz plugin update\|remove NAME` |

New in 2.0: `plugin inspect`, `install --path`, `enable`, `disable`, `publish` and `unpublish`. A Giz server that supports plugins reports 2.0.0 as its minimum CLI, so 1.x prints an update warning there.

## Version 3

Version 3 holds no command of its own: the installed toolchain runs every command, giz.ai's (`auth`, `chat`, `drive`, `mcp`, …) included, so `~/.giz/bin/giz` and the npm `giz` are one program. The first command installs the toolchain. `giz upgrade` updates the toolchain only.

## Command reference

Generated from the CLI dispatcher and the Giz tool descriptors.

<!-- cli-surface:start -->
| Command | Tool ID | MCP tool | Required input | Scope | Agent discovery |
| --- | --- | --- | --- | --- | --- |
| model list | model.list | model_list | - | giz.read | model.list |
| model get | model.get | model_get | model | giz.read | model.get |
| model run | model.run | model_run | model, input | giz.inference | model.run |
| generate image | generateImage | generateImage | prompt | giz.write | generateImage |
| generate video | generateVideo | generateVideo | prompt | giz.write | generateVideo |
| generate music | generateMusic | generateMusic | prompt | giz.write | generateMusic |
| generate talking-head | generateTalkingHead | generateTalkingHead | prompt, references | giz.write | generateTalkingHead |
| generate audio | generateAudio | generateAudio | purpose | giz.write | generateAudio |
| job list | job.list | job_list | - | giz.read | server job |
| job get | job.get | job_get | job | giz.read | server job |
| job wait | job.get | job_get | job | giz.read | server job |
| job cancel | job.cancel | job_cancel | job | giz.destructive | server job |
| credits | account.credits | account_credits | - | giz.read | account.credits |
| drive ls | drive.list | drive_list | - | giz.read | drive.list |
| drive list | drive.list | drive_list | - | giz.read | drive.list |
| drive search | drive.search | drive_search | query | giz.read | drive.search |
| drive read | drive.readFile | drive_readFile | path | giz.read | drive.readFile |
| drive write | drive.writeFile | drive_writeFile | path, content | giz.write | drive.writeFile |
| drive mkdir | drive.makeDirectory | drive_makeDirectory | path | giz.write | drive.makeDirectory |
| drive move | drive.movePath | drive_movePath | from, to | giz.write | drive.movePath |
| drive delete | drive.deletePath | drive_deletePath | path | giz.destructive | drive.deletePath |
| table list | workspace.objects | workspace_objects | - | giz.read | workspace.objects |
| table get | workspace.objects | workspace_objects | - | giz.read | workspace.objects |
| table read | table.readRows | table_readRows | table | giz.read | table.readRows |
| table write | table.writeRows | table_writeRows | table | giz.write | table.writeRows |
| table action | workspace.executeAction | workspace_executeAction | view, action | giz.execute | workspace.executeAction |
| computer list | computer.list | computer_list | - | giz.read | computer.list |
| computer get | computer.get | computer_get | - | giz.read | external only |
| computer start | computer.start | computer_start | - | giz.execute | external only |
| computer stop | computer.stop | computer_stop | - | giz.destructive | external only |
| computer exec | computer.exec | giz_computer_exec | - | giz.execute | computer.exec |
| app list | app.list | app_list | - | giz.read | app.list |
| app create | app.save | app_save | id, expectedRevision | giz.execute | app.save |
| app save | app.save | app_save | id, expectedRevision | giz.execute | app.save |
| app run | app.run | app_run | id, expectedRevision | giz.execute | app.run |
| app publish | app.publish | app_publish | id, visibility | giz.write | app.publish |
| app open | app.open | app_open | id | giz.read | app.open |
| app delete | app.delete | app_delete | id, expectedRevision | giz.destructive | app.delete |
| plugin list | plugin.catalog | plugin_catalog | - | giz.read | plugin.catalog |
| plugin search | plugin.catalog | plugin_catalog | - | giz.read | plugin.catalog |
| plugin inspect | plugin.catalog | plugin_catalog | - | giz.read | plugin.catalog |
| plugin install | plugin.install | plugin_install | - | giz.execute | plugin.install |
| plugin update | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin enable | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin disable | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin remove | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin publish | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin unpublish | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| connection list | capability.status | capability_status | - | giz.read | capability.status |
| agent start | agent.start | agent_start | agentId, prompt | giz.execute | external only |
| agent status | agent.status | agent_status | turnId | giz.read | agent.status |
| agent cancel | agent.cancel | agent_cancel | turnId | giz.execute | agent.cancel |
<!-- cli-surface:end -->

## Support

Questions and bug reports: [support@giz.ai](mailto:support@giz.ai) or the Support Forum at [giz.ai](https://www.giz.ai).

## License

Apache-2.0 ([LICENSE](LICENSE)). Copyright 2026 Giz Inc. Use of the giz.ai and GizStack services is governed by the [Terms of Use](https://www.giz.ai/terms-of-use).
