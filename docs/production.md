---
title: Gizlang in Production
description: "Pre-1.0 maturity boundaries, concrete production topology and capacities of Gizlang behind giz.ai's 16-GPU ML fleet, 75M+-row GizDB analytical warehouse, and gizstack.com, plus direct engineering support for early adopters."
---
# Gizlang in Production

Gizlang is currently in **experimental preview (`0.y.z`)**. We publish the toolchain before `1.0` because real traffic exposes systems bugs that synthetic test suites miss—and because Giz Inc. already runs its own customer-facing AI inference fleet, analytical data warehouse, and live web platforms on Gizlang in production every day.

This page documents what is and is not ready for third-party production, details the exact hardware topology, capacities, and operational lessons from running Gizlang behind [giz.ai](https://giz.ai), [gizstack.com](https://gizstack.com), and [bench.gizstack.com](https://bench.gizstack.com), and explains how external teams adopting Gizlang receive direct core-team support and list their deployments here.

## Maturity and risk disclosure (`0.y.z`)

Before deploying Gizlang outside Giz Inc., evaluate these subsystem boundaries explicitly:

| Subsystem | Current maturity | Pre-1.0 risk to plan around |
| --- | --- | --- |
| Compiler, LLVM codegen, value/CoW memory (`compiler/`, `runtime/`, `sdk/`) | **Dogfooded in production daily** (2-stage self-hosted bootstrap, deterministic `GIZLANG_MEMORY_LIMIT` budgets, zero-glibc Linux binaries) | Language details, stdlib declarations, and binary ABIs evolve across `0.y` releases; pin exact release versions in CI and production systemd units. |
| Cross-vendor GPU kernels, paging & collectives (`hw/kernel.giz`, `hw/gpu.giz`) | **Dogfooded in production daily** across 16 NVIDIA Ampere/Ada/Blackwell server GPUs and tested on AMD RDNA/CDNA and Apple Silicon | Driver and PCIe topology quirks on uncommon GPU SKUs or older kernel drivers can surface under sustained load; validate on your exact target card. |
| Analytical & operational database engine (`GizDB` / `@giz/model`) | **Dogfooded in production daily** for `giz.ai` analytical warehousing and `bench.gizstack.com` | Single-writer ingestion and statement-level fault/memory-grant isolation are still being hardened; Giz Inc. keeps its primary transactional OLTP billing ledger on PostgreSQL 16 until automated standby failover and statement fault boundaries complete a 30-day zero-incident soak. |
| Live web server & `.ghtml` views (`app/`) | **Dogfooded in production daily** serving public HTTPS/QUIC traffic and live WebSocket sessions | High-level component APIs and `.ghtml` conventions continue to tighten before `1.0`. |
| Polyglot VM & Clang C/C++ interop (`vm/`) | **Active preview** across Node-API, CPython 3.15 C-extensions, WebAssembly SIMD, Lua, and C/C++ headers | Not every dynamic Node or CPython C-API edge case is implemented; load-test third-party packages before relying on them in production. |
| Security boundary | **No independent third-party security audit yet** | Never run untrusted multi-tenant code in the same process as sensitive secrets; isolate workloads inside OS containers or hardware VMs. |

**When NOT to deploy Gizlang unattended yet:** Do not deploy `0.y.z` without core-team coordination in life-safety systems, regulated primary financial ledgers, or unattended mission-critical infrastructure that cannot tolerate pinned-version upgrades.

**When Gizlang IS a strong production fit today:** High-density LLM and multimodal GPU inference servers, analytical telemetry and event warehouses, real-time `.ghtml` web dashboards and developer tools, sandboxed AI agent runners, and zero-dependency CLI or edge binaries where removing Python, Node.js, and CUDA-toolkit container sprawl delivers immediate operational leverage.

## First-party production deployments at Giz Inc.

### 1. `giz.ai` — 9-host, 16-GPU LLM and multimodal inference fleet (`GizInfer`)

[giz.ai](https://giz.ai) serves multi-turn LLM chat, coding agents, vision-language understanding, video generation, typography-accurate image synthesis, real-time voice/ASR, talking-head streaming, 3D character generation, and document OCR from a **9-host, 16-GPU production fleet (~296 GB aggregate VRAM)** running one unified native Gizlang worker binary (`giz ai` / `gizlang llm serve`, ~66–83 MB, zero Python, zero PyTorch, zero ComfyUI, zero CUDA-toolkit container dependency):

| Fleet tier | Hardware & memory envelope | Live production pools & capacity |
| --- | --- | --- |
| **Dedicated primary LLM node** (1 host, 1 GPU) | **1× NVIDIA RTX 5090 (32.6 GB VRAM)**, 16 CPU cores, 41.9 GB cgroup RAM (`GIZLANG_MEMORY_LIMIT` 33.5 GB), **80 GiB** on-disk KV & recurrent-state store | Serves `giz.ai`'s default `Qwen4-35B-A3B` MoE model (**NVFP4** weights + **DFlash 2** speculative drafter + 4-bit `Q4_0` n-gram table compressed from 41 GB BF16 to **11.52 GB** in process RAM) across **16 concurrent slots**. Sustains **1,200–1,680 requests/hour** (~30K+ requests/day; 17%–32% vision turns, 41%–44% agent tool-calling turns; prompt p90 ~35K and p99 ~150K tokens; **75%–79%** prefix-cache hit rate). |
| **High-VRAM video & 3D nodes** (2 topologies, 3 GPUs) | **1× RTX 4090 (24 GB)** + **2× RTX 3090 / 3090 Ti (24 GB)** across 31–62 GB RAM hosts | Primary 24 GB decoders for **1080p LTX-2.5 Distilled** video generation, **MiniMax H3 Turbo** long-form video/enhancement/interpolation bursts, and co-located 3D character generation (**Pixal3D** 24 GB peak, **ARDY** 8.6 GB encoder) paged dynamically onto the card. |
| **Ada 16 GB video & image synthesis mesh** (5 topologies, 8 GPUs) | **5× RTX 4080 / 4080 SUPER (16 GB)** + **3× RTX 4070 Ti SUPER (16 GB)** across 31–94 GB RAM hosts (1 card reserved for dev, 7 serving live traffic) | Dedicated low-latency **MiniMax H3 Turbo** video workers (~26.5 s warm generation), **FastH3 Omni** 22 GB INT8 reference-video worker, dedicated **H3-Image** primary card (**~5,200 images/day** at ~12.6 s/image, ~75% steady utilization with automatic peak overflow), and a **2-node PCIe Gen4 x16 elastic failover mesh** serving **FLUX.3 [klein]**, **Krea 2 Turbo (W4A4)**, **Z-Image Turbo**, and **Ming-Image 0.2 Design** (streaming routed-expert INT4/INT8). |
| **Dedicated LAN text & vision encoder servers** (3 GPUs) | **2× RTX 4080 SUPER (16 GB)** + **1× RTX 4070 Ti SUPER (16 GB)** on 62–63 GB RAM hosts (`LimitMEMLOCK=infinity`, 0 unlocked bytes) | Pure `giz ai serve --text` workers keeping **Qwen3-VL-32B Q4** (~15.5 GB), **Gemma4-12B** (~12 GB), **Qwen3-VL-4B** (4.5 GB), and **Ming-Image BailingMoE** (12.6 GB page-locked) warm for the entire video/image fleet, with SHA-256 host-RAM caching of reference-image vision embeddings. |
| **Real-time voice, audio, avatar & OCR co-residency** (2 GPUs) | Co-resident on one **RTX 4080 SUPER (16 GB)** (`14/16 GB` 100% VRAM-pinned) + one **RTX 4070 Ti SUPER (16 GB, 94 GB host RAM)** | Zero-swap real-time voice/ASR/cutout card (`omnivoice`, `nemotron-asr`, `audio2face`, `ben2` pre-warmed before `/v1/health` opens), plus a **13-pool single-process multi-tenant worker** paging Stable Audio 3, ACE-Step 1.5 XL, ComplexSync lip-sync, FlashHead live streaming avatars, VOSR 2.0 upscaling, ZONOS3 Mini, Whisper diarization, PaddleOCR-VL 1.6, and Nemotron 3.5 Parse. |

Key architectural mechanisms proven on this fleet:

- **700K-token single-GPU KV density & stateful disk spill**: On the 32.6 GB RTX 5090 LLM node, active VRAM holds **20.83 GB** NVFP4 weights, **0.89 GB** vision tower, **0.40 GB** drafter, **3.0 GiB** reserved for 128-entry LRU CUDA Graph step recordings, and a **5.6 GB shared 4-bit paged KV pool** (`698,240–701,584` token positions across 43,640 16-token pages at 8.0 KB/token)—keeping ~26 concurrent 26K-token agent sessions hot on one card. Idle sessions spill to an **80 GiB disk tier** (~1,561 persisted conversations, ~250,000 page files / ~4M tokens, handling 33–83 GB/hr of KV turnover) and survive binary upgrades via ~3 s SIGTERM state handoff.
- **Virtual-address-preserving GPU owner paging**: Multiple model families share a single 16 GB or 24 GB GPU as independent owners (`hw/gpu.giz`). Under VRAM pressure, staged weight blocks yield first, then the least-recently-used model evicts to page-locked host RAM (preserving at least `8 GiB` free host room) and restores to identical GPU virtual addresses on its next job in ~1.3–11 s without invalidating captured execution state.
- **Rolling intake-drain deployments**: Every GPU worker runs under hardware watchdog supervision (`RuntimeWatchdogSec=20s`) and upgrades via `POST /v1/intake/close` → active/pending queue drain → atomic binary swap → `/v1/health` and golden-output gate verification (`gizstack.com/inference`).

### 2. `giz.ai` — 75M+-row analytical data warehouse in a 9 GB cgroup (`GizDB`)

In November 2026, Giz Inc. retired its external **StarRocks** OLAP deployment and migrated `giz.ai`'s production analytical warehouse (`giz_analytics`) to a single native **GizDB** server process (`/opt/gizlang/current/bin/gizdb`, speaking the PostgreSQL 16 wire protocol alongside MySQL/StarRocks SQL compatibility functions):

- **Co-located resource envelope**: Runs directly on the primary production host inside a strict systemd slice (**`MemoryMax=9G` / `MemoryHigh=8G`**, **3.5–4.5 GB** typical resident RSS including **1.6 GB** hot column cache; `--threads 4`, `CPUQuota=400%`, `Nice=10`) so customer-facing web traffic always preempts analytical scans.
- **Dataset scale & storage compression**: Stores **75M+ live rows** across **20 normalized tables and 2 unified treasury views** in **6.4–6.5 GB on ZFS (`2.34×` compression ratio, ~510 compacted MVCC + columnar segments)**:
  - `giz_billing_usage` (**33M+ rows**, 41 columns): Every inference call's token/media counts, elapsed latency, TTFT, hold/release ledger IDs, retail charge, authoritative vs. estimated provider cost, and 9-decimal unit margin.
  - `web_events` (**35M+ rows**): Canonical `Category:Action` product, paywall, checkout-intent, and A/B funnel events across historical Matomo and live Rybbit streams.
  - `web_visits` (**7.5M+ session rows**) and `rybbit_events` (**2.3M+ raw JSON event rows**).
  - `giz_principal` (**800K+ user and organization accounts**), joined directly against **9 Stripe subscription/invoice/charge/dispute tables**, **3 external provider cost & balance-snapshot tables**, and **5 Wise/Mercury banking tables**.
- **Continuous zero-ETL upsert cadence**: Systemd timers execute idempotent `INSERT ... ON CONFLICT DO UPDATE` primary-key upserts every **1 minute** (`billing-usage`, ~0.7 s/batch), **2 minutes** (`principal`, ~0.28 s/batch), **5 minutes** (500-row batches into the 35M-row `web_events` table in ~0.27–0.55 s), and **10 minutes** (Stripe, Wise, Mercury, and provider balances). Because GizDB unifies MVCC delta rows and SIMD columnar segments in one engine, committed writes are immediately visible to analytical queries.
- **Live analytical workloads**: Drives `giz.ai` Trending feeds, 30-day active-day cohort retention and subscription churn forensics, factorial A/B checkout causal diagnostics (Wilson 95% confidence intervals and Benjamini-Hochberg FDR across millions of sessions), daily unit-economics margin reconciliation, and 7-language lifecycle retention campaigns filtering millions of user events in seconds.
- **Pre-1.0 hardening in the open**: Operating 75M+ rows under an 8–9 GB RAM cap exposed real compaction and memory-accounting bugs that synthetic benchmarks missed—driving ordered-tree key tightening (`272 B → 48 B` per key), size-tiered key-range segment joins (`2,760 → 509` segments in 60 seconds), live heap attribution (`pg_stat_gizdb_memory`), and loop-liveness `/-/ready` probes.

### 3. `gizstack.com` and `bench.gizstack.com` — Live web platform, registry, and attested leaderboard (`GizApp` & `GizBench`)

Both public developer sites are native Gizlang binaries built on `@giz/app` (`.ghtml`) and `@giz/model`:

- **[gizstack.com](https://gizstack.com)**: Serves the documentation CMS, browser Playground, `@giz/*` package registry, and Ed25519-signed toolchain/model release distribution over native Gizlang HTTP/TLS/QUIC listeners, streaming fine-grained DOM patches over one persistent WebSocket (`/_s`) with zero React/SPA client hydration and **under 2 s** zero-downtime live rollouts that preserve open form focus ([Benchmarks](operations/benchmarks.md)).
- **[bench.gizstack.com](https://bench.gizstack.com) (`GizBench`)**: A single ~24 MB zero-Python native Gizlang binary powering the cross-engine local LLM benchmark runner, GPU hardware/wattage probe (`tok/s/W`), and public leaderboard. Backed by 8 normalized `@giz/model` tables, it verifies community runs across 11 engines (`GizInfer`, `vLLM`, `SGLang`, `llama.cpp`, `TensorRT-LLM`, `MLX`, `Ollama`, and others) using a 4-layer single-use HMAC live challenge and correctness attestation, and exports the full public dataset at `/api/v1/export.jsonl`.

## Early-adopter production support program

While we caution against blind unattended `0.y.z` deployment in mission-critical systems, we actively want forward-leaning engineering teams to build real products and infrastructure with Gizlang—and we back early adopters directly rather than leaving them alone on a pre-1.0 toolchain.

If you plan to run Gizlang in production, staging, or an internal engineering service, the core Gizlang team offers **direct engineering support at no cost**:

- **Workload and risk review**: Architecture review of your target workload, memory/sandbox isolation boundary, and GPU/CPU hardware to confirm where Gizlang `0.y.z` fits cleanly and what to guard.
- **Priority compiler, GPU, and runtime fixes**: Fast-track triage and patches for codegen, GPU kernel/driver, database, or C++/Python/JS interop blockers affecting an active deployment.
- **Guided upgrades across `0.y.z`**: Early notice and hands-on migration help whenever pre-1.0 language or library contracts change.

Reach out by opening a thread in [GitHub Discussions](https://github.com/gizai/gizlang/discussions) or emailing **[support@giz.ai](mailto:support@giz.ai)** with `[Production]` in the subject line for private architecture discussions.

## Production deployments & community showcase

Running Gizlang in production, an internal developer tool, or a live GPU pipeline? Open a pull request adding your deployment below or share it in [GitHub Discussions](https://github.com/gizai/gizlang/discussions) so we can feature your work.

| Organization / Project | Workload & scale | Gizlang subsystems used | Target OS & hardware | Link |
| --- | --- | --- | --- | --- |
| **Giz Inc. — giz.ai Inference Fleet** | 9 hosts, 16 GPUs (~296 GB VRAM): ~30K+ LLM/agent req/day (700K 4-bit KV positions on 1× RTX 5090) + ~5.2K+/day image, video, voice, avatar, 3D & OCR jobs | `compiler`, `runtime`, `@giz/hw` (PTX, GPU owner paging), `GizInfer` (`@giz/llm`, `@giz/ai-media`) | Linux x86-64; NVIDIA RTX 5090, 4090, 4080S, 4070 TiS, 3090 Ti | [giz.ai](https://giz.ai) · [gizstack.com/inference](https://gizstack.com/inference) |
| **Giz Inc. — giz.ai Analytical Warehouse** | 75M+ rows across 20 tables (33M+ billing rows, 35M+ web events) in 6.4 GB ZFS inside a 9 GB RAM / 4-CPU cgroup; 1–10 min zero-ETL upserts | `@giz/model`, `GizDB` (MVCC + SIMD columnar SQL, PG wire protocol) | Linux x86-64 (4 threads, 3.5–4.5 GB typical RSS) | [giz.ai](https://giz.ai) |
| **Giz Inc. — GizStack & GizBench** | Public docs CMS, Playground, `@giz/*` registry, and 11-engine HMAC-attested LLM benchmark leaderboard | `@giz/app` (`.ghtml` live WebSocket views), `@giz/model`, native HTTP/TLS/QUIC, `GizDB` | Linux x86-64 (~24 MB standalone binary) | [gizstack.com](https://gizstack.com) · [bench.gizstack.com](https://bench.gizstack.com) |
| *Your team here* | *Describe your live service, internal platform, or GPU workload* | *e.g., `@giz/app`, `@giz/hw/kernel`, `@giz/model`, `@giz/vm`* | *Linux / macOS / Windows / GPU / MCU* | *Submit a PR or Discussion link* |
