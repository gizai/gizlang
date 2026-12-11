---
title: Gizlang in Production
description: "Developer Preview (0.y.z) maturity and agent-built risk disclosure, production deployments across giz.ai's 10-host 18-GPU ML fleet, 75M+-row GizDB warehouse, AI game engine, and gizstack.com, plus issue-based and enterprise support."
---
# Gizlang in Production

Gizlang is in **Developer Preview (`0.y.z`)**. We ship before `1.0` because live traffic exposes systems bugs that
synthetic suites miss—and because Giz Inc. runs its customer-facing AI inference fleet, analytical data warehouse,
multiplayer AI game engine, and developer web platforms on Gizlang every day.

## Production deployments & community showcase

Running Gizlang in production, staging, or an internal tool? Open a pull request adding your deployment below or post in
[GitHub Discussions](https://github.com/gizai/gizlang/discussions).

| Organization / Project | Live workload & scale | Subsystems used | Hardware & OS | Link |
| --- | --- | --- | --- | --- |
| **Giz Inc. — giz.ai Inference Fleet** | 10 hosts, 18 GPUs: ~30K+ LLM/agent req/day (700K 4-bit KV positions on 1× RTX 5090) + ~5.2K+/day image, video, voice, avatar, 3D & OCR jobs | `compiler`, `runtime`, `@giz/hw` (PTX, GPU paging), `GizInfer` (`@giz/llm`, `@giz/ai-media`) | Linux x86-64; NVIDIA RTX 5090, 4090, 4080/4080S, 4070 TiS, 3090/3090 Ti | [giz.ai](https://giz.ai) · [gizstack.com/inference](https://gizstack.com/inference) |
| **Giz Inc. — giz.ai Analytical Warehouse** | 75M+ rows across 20 tables (33M+ billing, 35M+ web events) in 6.4 GB ZFS inside a 9 GB RAM / 4-CPU cgroup; 1–10 min zero-ETL upserts | `@giz/model`, `GizDB` (MVCC + SIMD columnar SQL, PG wire protocol) | Linux x86-64 (4 threads, 3.5–4.5 GB typical RSS) | [giz.ai](https://giz.ai) |
| **Giz Inc. — giz.ai AI Game Engine** | Browser WebGPU/Wasm client + 5-worker blue/green multiplayer cluster (sub-10 ms p99 server ticks at 256 players/server) + live AI 3D/audio assets | `@giz/app` (`Surface` WebGPU/Wasm), ECS & fixed-step simulation, native room servers, `GizInfer` | Browser Wasm + WebGPU; Linux x86-64 workers | [giz.ai/ai-game](https://www.giz.ai/ai-game/) |
| **Giz Inc. — GizStack & GizBench** | Docs CMS, Playground, `@giz/*` registry, and 11-engine HMAC-attested LLM benchmark leaderboard | `@giz/app` (`.ghtml` live WebSocket views), `@giz/model`, HTTP/TLS/QUIC, `GizDB` | Linux x86-64 (~24 MB standalone binary) | [gizstack.com](https://gizstack.com) · [bench.gizstack.com](https://bench.gizstack.com) |
| *Your team here* | *Describe your service, internal tool, or GPU pipeline* | *e.g., `@giz/app`, `@giz/hw/kernel`, `@giz/model`, `@giz/vm`* | *Linux / macOS / Windows / GPU / MCU* | *Submit a PR or Discussion link* |

## Production support

We welcome teams running Gizlang on real workloads. Community support is **asynchronous and written**: if a compiler,
GPU, database, or runtime bug blocks a production deployment, open a
[GitHub Issue](https://github.com/gizai/gizlang/issues) with your target environment and a minimal reproduction (or ask
in [Discussions](https://github.com/gizai/gizlang/discussions)). Production blockers receive priority triage.

For commercial enterprise engagements—dedicated support contracts, custom SLAs, or private engineering
assistance—contact [support@giz.ai](mailto:support@giz.ai).

## Maturity, agent-built velocity, and risk disclosure (`0.y.z`)

**How Gizlang is built:** Gizlang and GizStack are built by a small human systems team directing a large autonomous
coding-agent fleet. Humans own architecture, invariants, and operations, while every change must pass automated gates
(2-stage LLVM self-hosting bootstrap, `giz structure` single-owner/cycle checks, differential correctness suites, and
live `giz.ai` traffic). Because velocity outpaces traditional line-by-line human review across cold paths—and no
independent third-party security audit has been performed yet—unexercised edge cases can contain defects.

| Subsystem | Maturity | Pre-1.0 risk & required operational guard |
| --- | --- | --- |
| Compiler, LLVM codegen, value/CoW memory (`compiler/`, `runtime/`, `sdk/`) | **Dogfooded daily** (2-stage bootstrap, `GIZLANG_MEMORY_LIMIT`, zero-glibc binaries) | Syntax, stdlib names, and ABIs evolve across `0.y`; pin exact toolchain versions in CI and systemd units. |
| Cross-vendor GPU kernels & paging (`hw/kernel.giz`, `hw/gpu.giz`) | **Dogfooded daily** across an 18-GPU NVIDIA Ampere/Ada/Blackwell server fleet; tested on AMD RDNA/CDNA & Apple Silicon | Driver or PCIe quirks on uncommon GPU SKUs can appear under sustained load; validate on target hardware. |
| Analytical & operational DB (`GizDB` / `@giz/model`) | **Dogfooded daily** on `giz.ai` analytics and `bench.gizstack.com` | Statement fault grants and automatic standby failover are still hardening; `giz.ai` keeps primary OLTP billing on PostgreSQL 16 until a 30-day zero-incident soak completes. |
| Live web, WebGPU surfaces & game host (`app/`) | **Dogfooded daily** on `gizstack.com`, `bench.gizstack.com`, and `giz.ai/ai-game/` | Component APIs and `.ghtml` / `Surface` contracts continue to tighten before `1.0`. |
| Polyglot VM & Clang C/C++ interop (`vm/`) | **Active preview** (Node-API, CPython 3.15 wheels, Wasm SIMD, Lua, C/C++) | Dynamic Node/CPython C-API corner cases remain; load-test third-party packages before production rollout. |
| Security boundary | **Agent-accelerated; no third-party audit yet** | Never run untrusted multi-tenant code in-process with secrets; isolate services in OS containers or hardware VMs. |

**Avoid unattended `0.y.z` deployment** in life-safety systems, regulated primary ledgers, or environments unable to
upgrade pinned binaries. **Best fit today:** GPU inference services, analytical event warehouses, `.ghtml` / WebGPU
apps, agent sandboxes, and zero-dependency native CLIs.

## First-party production architecture and capacity

### 1. `giz.ai` — 10-host, 18-GPU multimodal inference fleet (`GizInfer`)

The 10-host, 18-GPU fleet runs one unified ~66–83 MB zero-Python native binary (`giz ai` / `gizlang llm serve`) under
`LimitMEMLOCK=infinity`, 20 s hardware watchdogs, and zero-downtime intake-drain deploys (`POST /v1/intake/close` →
queue drain → binary swap → health/golden-output gate):

- **Primary LLM node (dedicated RTX 5090, 16 cores, 33.5 GB RAM cap, 80 GiB disk KV store)**: Serves `Qwen4-35B-A3B`
  MoE (NVFP4 weights, DFlash 2 speculative drafter, 128-entry LRU CUDA Graph recordings, and an 11.52 GB 4-bit n-gram
  table in host RAM compressed from 41 GB BF16) across **16 slots** (**1,200–1,680 req/hr**; 17%–32% vision, 41%–44%
  tool-calling; prompt p90 ~35K, p99 ~150K; **75%–79%** prefix-cache hit rate; 0 `R0xx` faults). A shared 4-bit paged KV
  pool holds **~700K token positions** (43,640 × 16-token pages, ~26 concurrent 26K-token sessions) on one card; LRU
  sessions spill to **80 GiB disk** (~1,561 conversations, ~250K page files / ~4M tokens, 33–83 GB/hr turnover) and
  survive restarts via ~3 s SIGTERM handoff.
- **High-resolution video & 3D generation (RTX 4090 and RTX 3090 / 3090 Ti workers)**: Decoders for **1080p LTX-2.5
  Distilled** and **MiniMax H3 Turbo** video bursts, co-paging **Pixal3D** and **ARDY** 3D character generation.
- **Ada video & image synthesis mesh (RTX 4080 / 4080S and RTX 4070 TiS workers)**: Dedicated H3 video (~26.5 s warm),
  **FastH3 Omni** INT8 reference video, dedicated **H3-Image** (**~5,200 images/day** at ~12.6 s, ~75% steady
  utilization + peak overflow), and a **2-node PCIe Gen4 x16 failover mesh** for **FLUX.3 [klein]**, **Krea 2 W4A4**,
  **Z-Image Turbo**, and **Ming-Image 0.2 Design** (streaming INT4/INT8).
- **Shared LAN encoders & 13-pool audio/avatar/OCR workers**: Page-locked text/vision encoder servers (`Qwen3-VL-32B
  Q4`, `Gemma4-12B`, `Qwen3-VL-4B`, `BailingMoE`) with SHA-256 host-RAM image-embedding caches; a pre-warmed zero-swap
  real-time voice/ASR/cutout worker (`omnivoice`, `nemotron-asr`, `audio2face`, `ben2`); and a single-process
  multi-tenant worker co-paging **13 pools** (Stable Audio 3, ACE-Step 1.5 XL, ComplexSync, FlashHead live streams, VOSR
  2.0, ZONOS3 Mini, Whisper diarization, PaddleOCR-VL 1.6, Nemotron 3.5 Parse). Idle GPU owners evict to page-locked
  host RAM (keeping an `8 GiB` host reserve) and restore to identical GPU virtual addresses in ~1.3–11 s (`hw/gpu.giz`).

### 2. `giz.ai` — 75M+-row analytical warehouse in a 9 GB cgroup (`GizDB`)

Replaced an external **StarRocks** OLAP deployment (`2026-11`) with one co-located native `gizdb` process speaking the
PostgreSQL 16 wire protocol plus MySQL/StarRocks compatibility functions:

- **Envelope & footprint**: Bounded to **`MemoryMax=9G` / `MemoryHigh=8G`** (**3.5–4.5 GB** typical RSS incl. **1.6 GB**
  column cache; `--threads 4`, `CPUQuota=400%`, `Nice=10`). Stores **75M+ rows** across **20 tables and 2 treasury
  views** in **6.4–6.5 GB on ZFS (`2.34×` compression, ~510 MVCC + columnar segments)**: `giz_billing_usage` (**33M+
  rows**, 41 columns of token/media usage, TTFT, retail/provider costs, 9-decimal margins), `web_events` (**35M+
  rows**), `web_visits` (**7.5M+**), `rybbit_events` (**2.3M+**), `giz_principal` (**800K+ accounts**), **9 Stripe
  tables**, **3 provider cost/balance tables**, and **5 Wise/Mercury tables**.
- **Zero-ETL ingestion & queries**: 1–10 min `INSERT ... ON CONFLICT DO UPDATE` batches (`billing-usage` ~0.7 s/1m,
  `principal` ~0.28 s/2m, 500-row `web_events` upserts ~0.27–0.55 s/5m, Stripe/treasury/provider syncs/10m) are visible
  to analytical snapshots immediately—powering Trending feeds, 30-day cohort/churn forensics, factorial A/B checkout
  causal diagnostics (Wilson CI / Benjamini-Hochberg FDR), margin reconciliation, and 7-language retention targeting.
- **Operational hardening**: Running 75M+ rows inside 8–9 GB drove ordered-tree key compaction (`272 B → 48 B/key`),
  size-tiered key-range segment joins (`2,760 → 509` segments in 60 s), `pg_stat_gizdb_memory` heap census, and
  `/-/ready` loop-liveness probes.

### 3. `giz.ai/ai-game/` — WebGPU client and 5-worker multiplayer game cluster

Compiles one Gizlang game stack through `@giz/app` (`Surface`) to browser WebAssembly + WebGPU (and desktop `wgpu`) with
glTF/KTX2 streaming, skeletal animation, OpenType atlases, and spatial audio, backed by a **5-worker blue/green
multiplayer host cluster** (verified at **256 concurrent players/server with sub-10 ms p99 ticks** and automatic
drop-reconnect recovery) invoking the `GizInfer` fleet directly for live 3D character, voice, and music generation.

### 4. `gizstack.com` and `bench.gizstack.com` — Live web, registry, and attested leaderboard

- **[gizstack.com](https://gizstack.com)**: Native HTTP/TLS/QUIC + `.ghtml` server-rendered WebSocket (`/_s`) DOM
  patching (zero React/SPA hydration) serving docs, Playground, `@giz/*` packages, and Ed25519-signed releases with
  **under 2 s** zero-downtime deploys preserving open form focus.
- **[bench.gizstack.com](https://bench.gizstack.com) (`GizBench`)**: Standalone ~24 MB zero-Python binary backed by 8
  `@giz/model` tables, verifying runs across 11 LLM engines via 4-layer single-use HMAC live challenges, hardware power
  telemetry (`tok/s/W`), and open `/api/v1/export.jsonl` exports.
