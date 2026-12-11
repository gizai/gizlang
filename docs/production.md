---
title: Gizlang in Production
description: "Developer Preview (0.y.z) maturity and risks, what Giz Inc. runs on Gizlang every day (giz.ai's 17-GPU inference fleet, 85M+-row GizDB warehouse, game servers, gizstack.com), and how to get support."
---
# Gizlang in Production

Gizlang is in **Developer Preview (`0.y.z`)**. Giz Inc. still runs its own products on it every day, because live
traffic finds the systems bugs that test suites miss. This page owns the facts about that use: what runs, at what
scale, how mature each part is, and how to get help.

## Maturity and risk

**How Gizlang is built.** Kyungtae Kim, the founder of Giz Inc., directs a fleet of coding agents that write and
refactor the code ([Why Gizlang](why-gizlang.md#origin)). Every change passes automated gates before it lands: the
two-stage LLVM self-hosting bootstrap, `giz structure` ownership and cycle checks, differential test suites, and then
live `giz.ai` traffic. Not every line has had a human review, and there has been no independent security audit yet,
so paths that production does not exercise can still hold defects.

| Subsystem | Maturity | Risk before `1.0`, and what to do about it |
| --- | --- | --- |
| Compiler, LLVM codegen, value/CoW memory (`compiler/`, `runtime/`, `sdk/`) | **In daily production use** | Syntax, library names and ABIs change across `0.y`; pin exact toolchain versions in CI and service units. |
| GPU kernels and paging (`hw/kernel.giz`, `hw/gpu.giz`) | **In daily production use** on NVIDIA Ampere, Ada and Blackwell cards; tested on AMD RDNA/CDNA and Apple silicon | Driver or PCIe quirks on uncommon cards can appear under sustained load; validate on your hardware. |
| Database (`GizDB`, `@giz/model`) | **In daily production use** for `giz.ai` analytics and `bench.gizstack.com` | Statement fault grants and automatic standby failover are still hardening; `giz.ai` keeps its billing database on PostgreSQL 16 until a 30-day zero-incident soak completes. |
| Live web, WebGPU surfaces and game host (`app/`) | **In daily production use** on `gizstack.com`, `bench.gizstack.com` and `giz.ai/ai-game/` | Component APIs and the `.ghtml` / `Surface` contracts still tighten before `1.0`. |
| Polyglot VM and C/C++ import (`vm/`) | **Preview** (Node-API, CPython 3.15 wheels, Wasm SIMD, Lua, C/C++) | Corner cases of the Node and CPython C APIs remain; load-test third-party packages before you roll them out. |
| Security boundary | **No independent audit yet** | Never run untrusted multi-tenant code in a process that holds secrets; isolate services in OS containers or VMs. |

Do not run `0.y.z` unattended in life-safety systems, regulated primary ledgers, or places that cannot upgrade a pinned
binary. It fits best today in GPU inference services, analytical event stores, `.ghtml` and WebGPU apps, agent
sandboxes, and native command-line tools.

## What runs on Gizlang today

Scale as measured on 2026-12-11; daily figures are the average of the 7 days before it.

| Organization / Project | Workload and scale | Subsystems | Hardware | Link |
| --- | --- | --- | --- | --- |
| **Giz Inc. — giz.ai inference fleet** | 9 hosts, 17 GPUs: ~20K language-model requests a day on one RTX 5090, and ~12K image, video, voice, avatar, 3D and OCR jobs a day | `compiler`, `runtime`, `@giz/hw`, `GizInfer` (`@giz/llm`, `@giz/ai-media`) | Linux x86-64; NVIDIA RTX 5090, 4090, 4080 / 4080 SUPER, 4070 Ti SUPER, 3090 / 3090 Ti | [giz.ai](https://giz.ai) · [gizstack.com/inference](https://gizstack.com/inference) |
| **Giz Inc. — giz.ai analytics warehouse** | 85M+ rows in 20 tables (35M+ billing records, 35M+ web events), loaded every 1–10 minutes | `@giz/model`, `GizDB` (MVCC + SIMD columnar SQL over the PostgreSQL wire protocol) | Linux x86-64, inside a 9 GB / 4-CPU cgroup | [giz.ai](https://giz.ai) |
| **Giz Inc. — giz.ai AI game** | Browser WebGPU/Wasm client and native multiplayer servers that call the inference fleet for 3D characters, voice and music | `@giz/app` (`Surface`), ECS and fixed-step simulation, `GizInfer` | Browser Wasm + WebGPU; Linux x86-64 servers | [giz.ai/ai-game](https://www.giz.ai/ai-game/) |
| **Giz Inc. — GizStack and GizBench** | Docs, Playground, the `@giz/*` package registry, and an LLM benchmark board that verifies every submitted run | `@giz/app` (`.ghtml` live views), `@giz/model`, HTTP/TLS/QUIC, `GizDB` | Linux x86-64 | [gizstack.com](https://gizstack.com) · [bench.gizstack.com](https://bench.gizstack.com) |
| *Your team here* | *Your service, internal tool or GPU pipeline* | *e.g. `@giz/app`, `@giz/hw/kernel`, `@giz/model`, `@giz/vm`* | *Linux / macOS / Windows / GPU / MCU* | *Open a pull request or a [Discussion](https://github.com/gizai/gizlang/discussions)* |

### giz.ai inference fleet (`GizInfer`)

Every GPU process on the fleet is a Gizlang server (`giz ai` for media, `gizlang llm serve` for the language
model); none runs Python. A new build goes live by closing intake (`POST /v1/intake/close`), letting running
requests finish, swapping the binary, and passing a health and golden-output check.

- **Language model (one RTX 5090, 16 cores, 41.9 GB RAM limit).** Serves `Qwen4-35B-A3B` in NVFP4 with a DFlash 2
  draft model to 16 concurrent requests of up to 262,144 tokens each. The shared 4-bit KV pool holds about 800K
  token positions (50,018 pages of 16) on the card, and conversations that leave it wait in an 80 GB store on local disk.
- **Video and 3D (RTX 4090, 4080 / 4080 SUPER, 3090 / 3090 Ti).** MiniMax H3 Turbo (~3,800 videos a day) and LTX-2.5
  Distilled (~1,700 a day), plus Pixal3D and ARDY 3D characters.
- **Images (RTX 4080 SUPER and 4070 Ti SUPER).** H3-Image (~4,100 a day), FLUX.3 [klein], Krea 2, Z-Image Turbo and
  Ming-Image 0.2 Design, with two hosts covering for each other.
- **Voice, avatars and documents.** Speech and voice cloning (OmniVoice, ZONOS3 Mini), speech recognition and
  diarization, Stable Audio and ACE-Step music, FlashHead live avatars, and PaddleOCR-VL / Nemotron Parse documents.
  A worker that hosts many models moves an idle one to page-locked host RAM and restores it at the same GPU
  addresses in about 1–11 s (`hw/gpu.giz`).

### giz.ai analytics warehouse (`GizDB`)

One `gizdb` process replaced an external StarRocks cluster in November 2026. It speaks the PostgreSQL 16 wire protocol
and the MySQL/StarRocks functions the old queries used.

- **Footprint.** Capped by systemd at `MemoryMax=9G` / `MemoryHigh=8G` with 4 CPUs; 6.2 GB resident; 13.8 GB on ZFS
  (2.27× compression).
- **Data.** `giz_billing_usage` (35M+ rows: token and media usage, latency, retail and provider cost), `web_events`
  (35M+), `web_visits` (7.7M+), `rybbit_events` (5.9M+), `giz_principal` (850K+ accounts), and the Stripe,
  provider-cost and bank tables.
- **Loading.** `INSERT ... ON CONFLICT DO UPDATE` batches every 1–10 minutes (the billing batch takes under a second)
  are visible to queries at once. They feed trending lists, cohort and churn analysis, checkout A/B tests and margin
  checks.

### giz.ai AI game

One Gizlang game stack compiles through `@giz/app` (`Surface`) to browser WebAssembly + WebGPU and to desktop `wgpu`,
with glTF/KTX2 streaming, skeletal animation and spatial audio. Its multiplayer server holds 256 players in one world
at 60 Hz with a 9.6 ms p99 tick, and every dropped player gets their seat back
([`game/net` result](https://github.com/gizai/gizlang/blob/main/bench/results/game/net.json), 2026-11-25).

### gizstack.com and bench.gizstack.com

- **[gizstack.com](https://gizstack.com)** serves docs, the Playground, `@giz/*` packages and signed releases as
  `.ghtml` pages that a WebSocket (`/_s`) patches in place, with no client framework. A deploy reaches an open page in
  under 2 s and keeps the focused form field.
- **[bench.gizstack.com](https://bench.gizstack.com)** (`GizBench`) is a single native binary on `@giz/model` that
  checks each submitted LLM benchmark run with a one-time live challenge, records hardware power (`tok/s/W`), and
  exports every run (`/api/v1/export.jsonl`).

## Production support

Support is written and asynchronous. If a compiler, GPU, database or runtime bug blocks a production deployment, open
a [GitHub Issue](https://github.com/gizai/gizlang/issues) with your environment and a minimal reproduction, or ask in
[Discussions](https://github.com/gizai/gizlang/discussions). Production blockers are triaged first.

For support contracts, SLAs or private engineering help, write to [support@giz.ai](mailto:support@giz.ai).
