---
language:
- en
- zh
- ko
- ja
- multilingual
license: apache-2.0
license_link: LICENSE
base_model: Qwen/Qwen4-35B-A3B
base_model_relation: quantized
pipeline_tag: image-text-to-text
tags:
- qwen
- qwen4
- moe
- quantized
- 4-bit
- fp4
- safetensors
- dflash2
- speculative-decoding
- multimodal
- vision-language
- tool-calling
- openai-compatible
- anthropic-compatible
- mcp
- vok
---

# Qwen4-35B-A3B-Vok-NV4

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`fp4`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4/tree/fp4) (`main`) · [`cb3`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4/tree/cb3) · [`fp8`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4/tree/fp8) · `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4` runs `main`; `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4:FORMAT` runs a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

Qwen4-35B-A3B (35B parameters, 3B active per token) as a Vok package (`fp4` on `main`, `fp8` on its branch), served locally on your own GPU by `vok serve` from [Vok](https://vok.sh/inference) (built on open-source [Vok](https://github.com/vok-sh/vok)). One download scales from 8 GB laptops to 32 GB+ and multi-GPU rigs with built-in Chinese-character leakage prevention (`--script-guard`, on by default) — zero Python, no account, and zero telemetry.

> **At a Glance**
> - **Requirements:** 32 GB+ system RAM and a `34.15 GB` (`31.8 GiB`) download (pre-converted; zero setup conversion).
> - **Format:** Vok safetensors for [Vok](https://vok.sh/inference) (`@vok/llm`): `fp4` is NVFP4's E2M1 values and E4M3 block scales in Vok's own lane order, with a scale a row. Not directly loadable by `vLLM`, `Transformers`, or `llama.cpp` (`config.json` names `quant_method: gizstack`).
> - **License:** Weights are Apache-2.0; the `vok` toolchain is open source (Apache-2.0); `@vok/llm` is open source (Apache-2.0).

[![1.0× real-time demo: RTX 5090, 16 GB RTX 4070 Ti SUPER, Strix Halo and an 8 GB RTX 4060 Laptop](https://img.youtube.com/vi/SxB13uQ-HUg/maxresdefault.jpg)](https://youtu.be/SxB13uQ-HUg)

## ✨ Key Highlights

- **Verified cross-engine speed ([VokBench](https://bench.vok.sh/models/qwen4-35b-a3b))** — `439.1 tok/s` solo and `9,170 tok/s` at 32× concurrency on one RTX 5090, benchmarked beside **Basalt, llama.cpp, vLLM, SGLang, Strata, and MLX**.
- **Chinese-character leakage solved by default (`--script-guard`)** — Cuts cross-script slips (`6/11 → 0/11`, `15/15` total on Radeon 8060S, NVFP4) at zero speed cost while keeping thinking, kanji, hanja in parentheses, and code intact.
- **One zero-conversion package across GPUs & custom finetunes** — Automatic VRAM/RAM memory management runs across 8 GB–32 GB+ NVIDIA CUDA, AMD ROCm/HIP, Apple Silicon Metal, CPU, and multi-GPU; convert custom Qwen4 HF or GGUF finetunes via `vok llm convert`.
- **Both lossless speculative drafters bundled** — Ships default **DFlash 2** (`396 MB`) and updated **Qwen4 native MTP** (`503 MB`, `--draft mtp`), plus pure AR (`--drafts 0`) and context-recall drafting.
- **Long context, flexible KV & instant VRAM release** — Selectable `--kv 16|8|4|2|nv4`, shared paged KV pool with RAM/disk prefix-cache reuse (`77K` NIAH warm in `251 ms`; `262K` on H100), and instant VRAM sleep/unload.
- **Multimodal vision & video, drop-in agent APIs, `/monitor`, zero telemetry** — On-demand image and multi-frame video inputs, OpenAI / Anthropic (Claude Code) / MCP endpoints, `/v1/models` capability reporting, localhost `/monitor`, one-command zero-Python install, and offline-verifiable execution.

### Formats (branches)

| Branch | What it holds | Command |
| --- | --- | --- |
| `fp4` (`main`) | `34.15 GB`: FP4 (E2M1 + E4M3 block scales) experts and linears + Q4_0 n-grams, for 16–32 GB+ GPUs | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4` |
| `cb3` | `20.3 GB`: 3-bit codebook experts + FP4 backbone + F8 head + Q2_0 n-grams (6.4 GB), for 12–16 GB GPUs & 16–24 GB RAM | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4:cb3` |
| `fp8` | `49.79 GB`: FP8 E4M3 linears and head, for 48–96 GB GPUs (RTX PRO 6000, H100/H200, L40S, multi-GPU) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4:fp8` |

Both branches share the same `drafter/` (DFlash 2), `mtp/`, `ngrams.safetensors` (Q4_0) and `visual.safetensors`; only `model.safetensors` and `mtp/model.safetensors` differ.

---

## ⚡ Quick Start (Linux, macOS & Windows)

### 1. Install `vok`

**Linux (x86-64 & ARM64 / DGX Spark) & macOS (Apple Silicon & Intel) — Native (Recommended):**

```sh
curl -fsSL https://vok.sh/install | sh -s -- --profile ai
```

**Windows x64 (PowerShell) — Native:**

```powershell
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
```

Prefer offline verification without shell scripts? Download SHA-256-verified release archives directly from [GitHub Releases](https://github.com/vok-sh/vok/releases/latest) or [vok.sh/packages](https://vok.sh/packages).

### 2. Pick Your GPU Preset

Run with automatic defaults (`--port 8000 --slots 4`, auto KV, resumable Hugging Face downloads), or pick the tuned preset for your hardware:

| Hardware | Command |
| --- | --- |
| Default (auto KV, 4 slots) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4` |
| 32 GB NVIDIA (RTX 5090) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --slots 64 --kv 8` |
| 24 GB NVIDIA (RTX 4090) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --slots 4 --kv 8` |
| 16 GB NVIDIA (RTX 4070 Ti SUPER, 5080) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --slots 32 --kv 4` |
| 8 GB Laptop (RTX 4060 Laptop) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --slots 2 --context 8192 --kv 4 --rows 512` (19–23 tok/s: v0.3.24, DFlash 2, one chat, 28 GB of RAM free) |
| AMD Strix Halo (ROCm UMA) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --slots 8 --context 8192 --kv 8` |
| Apple Silicon (M4 Pro 48 GB, Metal) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --slots 4 --kv 8` |
| Multi-GPU (e.g. 2× 16 GB cards) | `vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --device gpu:0,1 --slots 16 --reserve 1G` |

*Why does 24 GB use `--slots 4 --kv 8` while 16 GB uses `--slots 32 --kv 4`?* On 24 GB, 4 slots at 8-bit KV keep the model 100% VRAM-resident; on 16 GB, automatic VRAM/RAM memory management pairs 4-bit KV with higher concurrency. Add `--no-vision` to skip the vision tower when serving text only. Less than 32 GB of system RAM? Start with [`vok-sh/Qwen3.5-9B-Vok-Q4`](https://huggingface.co/vok-sh/Qwen3.5-9B-Vok-Q4) (`7.43 GB`).

### 3. Local Web Console (`/monitor`) & CLI Chat

```sh
# Built-in localhost Web Console (chat playground, live prefill/decode/VRAM/expert stats, 1-click VokBench)
#   http://127.0.0.1:8000/monitor         (multi-session view)
#   http://127.0.0.1:8000/monitor?mode=1  (single-stream focus)

# Interactive local terminal chat (add --think=medium for reasoning)
vok ai chat vok-sh/Qwen4-35B-A3B-Vok-NV4
```

*Command surface:* `vok serve`, `vok ai chat`, and `vok llm convert` are subcommands of the single `vok` binary.

---

## 🔧 Capabilities & APIs

### Cross-Script Leakage Guard (`--script-guard`, On by Default)

Eliminates Qwen4's Chinese-character slips in non-Chinese replies with no speed penalty and speculative drafting intact (disable with `--script-guard off` or `"script_guard": false`). Measured on **AMD Radeon 8060S (Strix Halo), Qwen4-35B-A3B NVFP4, default sampling** (`run.vok exam --areas=scripts`, 2026-12-13):
- **Cross-script slips:** **`6/11 → 0/11`** across Korean, Japanese, Russian, and Hungarian (**`50.6 tok/s`** guard off vs **`51.2 tok/s`** guard on).
- **Intentional-script preservation:** **`4/4`** passed (**`15/15`** total) — thinking stays unconstrained, while Japanese kanji, hanja in parentheses (`경제(經濟)`), code in backticks, and explicit Chinese translations pass through cleanly. Language is inferred from the last user message (does not catch same-script slips).

### Lossless Speculative Drafters: DFlash 2 vs Updated Qwen4 MTP vs Pure AR

Both `drafter/model.safetensors` (**DFlash 2**, default) and `mtp/model.safetensors` (**updated Qwen4 native MTP**, NV4) ship in this repo; only the selected drafter loads into VRAM, alongside automatic context-recall drafting:

```sh
vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --draft block  # Default: DFlash 2 parallel block drafter
vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --draft mtp    # Updated Qwen4 native MTP (1-layer MoE + hyper-connection)
vok serve vok-sh/Qwen4-35B-A3B-Vok-NV4 --drafts 0     # Pure autoregressive (no drafter loaded)
```

Drafts help most where the text repeats itself, as in code and JSON:

| Mode | Flag | Notes |
| --- | --- | --- |
| **Pure AR** | `--drafts 0` | Zero drafter overhead |
| **Updated Qwen4 MTP** | `--draft mtp` | Native 1-layer MoE + hyper-connection MTP (`503 MB`) |
| **DFlash 2** *(default)* | `--draft block` | 5-layer parallel block drafter (`396 MB`) |

*Draft verification preserves the target model's output distribution (rare greedy tie-breaks can differ due to floating-point summation order across batch widths).*

### Drop-In APIs: OpenAI, Anthropic (Claude Code), MCP & VRAM Control

Exposes **OpenAI** (`/v1/chat/completions`, `/v1/responses`, `/v1/completions`), **native Anthropic** (`/v1/messages`), and **MCP** (`/mcp`), with on-demand **image and multi-frame video inputs**, tool calling, JSON-schema grammar (`response_format`), reasoning effort, LoRA adapters (`--lora`), **`/v1/models` capability reporting** (`vision`, `video`, `tool_calling`, `reasoning` for Open WebUI/Chatbox/Claude Code), snappy HTTP during long prefills, and instant disconnect cancellation:

```sh
# OpenAI Chat Completions
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Qwen4-35B-A3B-Vok-NV4","messages":[{"role":"user","content":"Hello"}],"max_tokens":256}'

# Native Anthropic Messages API — point Claude Code directly at your local GPU
ANTHROPIC_BASE_URL=http://127.0.0.1:8000 ANTHROPIC_API_KEY=local claude --model vok-sh/Qwen4-35B-A3B-Vok-NV4
# Or auto-configure & verify Claude Code / Codex / OpenCode / Cursor / Cline:
vok connect claude --url http://127.0.0.1:8000 --write --verify

# Built-in MCP endpoint (JSON-RPC 2.0: initialize, tools/list, tools/call -> list_models, vram_status)
curl http://127.0.0.1:8000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# Free VRAM on demand: Linux NVIDIA CUDA VMM sleep/wake (preserves CUDA graphs), or unload on any OS
curl -X POST http://127.0.0.1:8000/v1/sleep
curl -X POST http://127.0.0.1:8000/v1/wake
curl -X POST http://127.0.0.1:8000/api/models/unload
```

Pass `--api-key KEY` (or `VOK_AI_API_KEY`) when binding `--host 0.0.0.0` on a LAN.

> **Optional Hosted API (no local GPU):** `POST https://api.giz.ai/v1/chat/completions` with `Authorization: Bearer $VOK_API_KEY` and `"model":"giz/qwen4-35b-a3b"`.

### Custom Qwen4 Finetunes & GGUF Conversion

Convert custom Qwen4 Hugging Face safetensors checkpoints or GGUF finetunes and optionally reuse this repository's lossless DFlash 2 drafter:

```sh
vok llm convert /path/to/Qwen4-Finetune ./Qwen4-Finetune-NV4 --weights nv4 --head f8 --ngrams 4
vok llm convert /path/to/Qwen4-Finetune.gguf ./Qwen4-GGUF-NV4
cp -r ~/.local/share/vok/models/vok-sh/Qwen4-35B-A3B-Vok-NV4/drafter ./Qwen4-Finetune-NV4/drafter
vok serve ./Qwen4-Finetune-NV4
```

---

## 📊 Benchmarks & Reproduction

### Speed by GPU

[![Vok speed on each GPU, from verified VokBench runs](https://vok.sh/vokbench/qwen4-35b-a3b.svg)](https://bench.vok.sh/models/qwen4-35b-a3b)

Click the table for every run's command, version, machine, and other engines on [VokBench](https://bench.vok.sh/models/qwen4-35b-a3b). Add your card with [`vokbench run`](https://github.com/vok-sh/vokbench), click **Submit to VokBench** in `/monitor`, or [post in Discussions](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4/discussions).

**Glossary:** *tok/s* is tokens per second. *No draft* (`--drafts 0`, autoregressive) generates one token per step; the default *DFlash 2* drafter predicts multiple tokens and verifies them against the target model. *Prompt reading* is prefill speed. *NVFP4* is the 4-bit weight format.

### Long-Context Retrieval & VMM Sleep

- **77,777-token Needle-in-a-Haystack (RTX 5090 32 GB, `--slots 64 --kv 8`, needle `ALPHA-QUARTZ-88`):** Exact retrieval in **2,553 ms** cold (**30,465 tok/s**, matching the VokBench table above) and **251 ms** warm with `73,728 / 77,777` tokens (`94.8%`) served from prefix cache; `262K` context verified on H100 NVL (94 GB).
- **VMM Sleep/Wake (RTX 5090 32 GB, Linux NVIDIA CUDA):** `POST /v1/sleep` drops VRAM from `29,012 MiB` → `1,010 MiB` (**`28,002 MiB` / `27.35 GiB` / `29.36 GB`** released immediately with CUDA graphs preserved); `POST /v1/wake` resumes on demand.

### Reproduce on Your Hardware

Recommended cross-engine CLI ([`github.com/vok-sh/vokbench`](https://github.com/vok-sh/vokbench), works against `vok`, `vLLM`, `SGLang`, `llama.cpp`, `Basalt`, `Strata`, and `MLX`):

```sh
vokbench run --url http://127.0.0.1:8000
```

Or run the standalone zero-Python bash script (`bench/benchmark.sh`, Linux/macOS):

```sh
curl -fsSLO https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4/raw/main/bench/benchmark.sh
chmod +x benchmark.sh
BASE_URL=http://127.0.0.1:8000 RUNS=3 CONCS="4 8 16 32" LONG_CHUNKS="350 1050" ./benchmark.sh
```

---

## 💻 Supported Hardware & OS Matrix

Legend: **✓ Verified** (tested end-to-end on physical hardware) · **△ Active Preview / Partial** (code path shipped; not yet verified by Vok on all physical hardware) · **— Not supported yet**.

Hitting an issue on any **△** combination? Open an issue at [github.com/vok-sh/vok/issues](https://github.com/vok-sh/vok/issues) with your `vok doctor` output.

### Operating Systems

| OS / Platform | Status | Notes |
| --- | :---: | --- |
| **Linux x86-64** (Ubuntu 18.04+ / Debian 10+ / RHEL 8+, `glibc 2.27+`) | **✓** | Primary verified platform (CUDA, ROCm/HIP, CPU). |
| **macOS Apple Silicon (`arm64`)** | **✓** | Verified on M4 Pro (48 GB) with `Qwen4-35B-A3B` via Metal. |
| **Windows x64** (Preview) | **△** | Native binary (`install.ps1`), active preview with WDDM VRAM limit, iGPU selection, and VRAM unload fixes; AMD HIP loader awaits physical GPU verification. |
| **Linux x86-64 (Alpine / `musl`)** | **△** | Static toolchain and CPU inference run; vendor GPU drivers require `glibc`, so `musl` runs CPU-only. |
| **macOS Intel (`x86_64`)** | **△** | CLI & CPU fallback (Metal compute targets Apple Silicon); unbenchmarked. |
| **Linux ARM64 (`aarch64`)** (DGX Spark GB10 `sm_121`, Grace Hopper, Jetson) | **△** | Native `aarch64-unknown-linux-gnu` binary published via `vok.sh/install` with CUDA `sm_121` support; active preview. |
| **Windows ARM64** | **—** | No published release binaries yet. |

### GPU & CPU Backends

| Vendor / Backend | Architecture (`ISA`) | Status | Notes |
| --- | --- | :---: | --- |
| **NVIDIA CUDA** (Linux) | **Blackwell** (`sm_100`–`sm_121`: RTX 5090, PRO 6000, B200) | **✓ / △** | **✓** RTX 5090. Community runs on RTX PRO 6000 & 2×/4× 5060 Ti on VokBench; **△** B200 / B300 untested. |
| **NVIDIA CUDA** (Linux) | **Ada** (`sm_89`: RTX 4090, 4080S, 4070 TiS, 4060M) | **✓** | **✓** 4070 TiS (16 GB, single & 2-GPU pipelined), 4060M (8 GB), 4090. |
| **NVIDIA CUDA** (Linux) | **Hopper / Ampere** (`sm_90`/`80`/`86`: H100, A100, RTX 3090) | **✓ / △** | **✓** H100 NVL (94 GB, `262K` context). Community runs on RTX 3090 & 4× A10 ([report](https://github.com/vok-sh/vok/issues/9#issuecomment-7638649328)); **△** A100 untested. |
| **NVIDIA CUDA** (Linux) | **Turing / older** (`sm_75` and below) | **△** | Scalar fallback without Tensor Cores (community GTX 1080 Ti run on VokBench). |
| **AMD ROCm/HIP** (Linux) | **RDNA 3 / 3.5** (`gfx11xx`: Strix Halo, RX 7900) | **✓ / △** | **✓** Strix Halo (`gfx1151`, including 512 MB BIOS carveout UMA). **△** Discrete RX 7900 in preview. |
| **AMD ROCm/HIP** (Linux) | **RDNA 4 (`gfx12xx`) / CDNA (`gfx90a`+) / RDNA 2** | **△** | Kernels shipped; community RX 6800 & 9070 XT runs on VokBench. |
| **Apple Metal** (macOS) | **Apple Silicon (`arm64`)** | **✓** | **✓** M4 Pro (48 GB) verified; Windows NVIDIA/AMD in active preview above. |
| **Multi-GPU (single node) & CPU** | Pipeline (`--device gpu:0,1`) / Replica (`--gpus`) / CPU | **✓ / △** | **✓** 2-GPU pipelining verified on 2× RTX 4070 Ti SUPER; multi-replica & CPU fallback shipped. |
| **Intel Arc / Vulkan / SYCL / WebGPU** | — | **—** | Not supported. |

---

## 🎯 Quantization & Technical Notes

- **Precision & KV cache:** NVFP4 linears, FP8 LM head, 8-bit router/indexer, BF16/FP32 norms/embeddings, and Q4_0 hashed n-grams (`11.52 GB` in host RAM vs `41 GB` BF16). Supports `--kv 16|8|4|2|nv4` (`--kv nv4` is NVIDIA Blackwell only; on RTX 4090 with NVFP4 weights, `--kv 2` measures perplexity `5.942` vs `5.733` at `--kv 16`). Pass `--exact` for strict FP32 accumulation (independent BF16-vs-NVFP4 MMLU/PPL suite not yet published).
- **Hardware & API notes:** `POST /v1/sleep` (CUDA VMM) is Linux NVIDIA CUDA only (use `/api/models/unload` on other OSes/GPUs); video inputs require `ffmpeg` on `PATH` and `data:...;base64` URLs (`2 fps`, max `32` frames).
- **Drafting & storage:** Logit-shaping options (`response_format`, penalties, `logit_bias`, `logprobs`) run without speculative drafts. Models cache in `~/.local/share/vok/models` (`VOK_MODELS`, supports `HF_TOKEN` / `HF_ENDPOINT`).

---

## 🔒 Privacy, Open Source & Offline Verification

- **Open-source toolchain (`Apache-2.0`)**: The Vok compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [github.com/vok-sh/vok](https://github.com/vok-sh/vok); the benchmark CLI lives at [github.com/vok-sh/vokbench](https://github.com/vok-sh/vokbench).
- **Open source inference plugins**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0). Security policy: [vok.sh/security](https://vok.sh/security).
- **Production provenance**: The same engine serves live LLM and multimodal workloads on [giz.ai](https://giz.ai) (full supported model catalog at [vok.sh/inference](https://vok.sh/inference)).
- **Offline verification & signed releases**: In an interactive terminal, `vok` performs an anonymous once-per-24h version check against `vok.sh/api/releases`; set `VOK_NO_UPDATE_CHECK=1` to disable it completely. Once weights are cached, verify **0 external `connect()` syscalls** with `docker run --network=none` or `VOK_NO_UPDATE_CHECK=1 strace -f -e trace=connect vok serve /path/to/local/model`. All releases are Ed25519 + SHA-256 signed at [vok.sh/api/releases](https://vok.sh/api/releases) and [vok.sh/packages](https://vok.sh/packages).

---

## 📦 Weights, Provenance & License

Total repository download: **`34.15 GB`** (`31.8 GiB`; checksums in [`SHA256SUMS.txt`](SHA256SUMS.txt)). Both drafters are downloaded together; only the selected drafter loads into VRAM.

| File | Size | Role / Precision | License & Source |
| --- | ---: | --- | --- |
| `model.safetensors` | 20.83 GB | NVFP4 linears, FP8 head, Q8 router/indexer | Apache-2.0, quantized from [`Qwen/Qwen4-35B-A3B`](https://huggingface.co/Qwen/Qwen4-35B-A3B) |
| `ngrams.safetensors` | 11.52 GB | Hashed n-gram embeddings (`Q4_0`, host RAM) | Apache-2.0, quantized from [`Qwen/Qwen4-35B-A3B`](https://huggingface.co/Qwen/Qwen4-35B-A3B) |
| `visual.safetensors` | 893 MB | Native Qwen4 vision encoder (loaded on demand) | Apache-2.0, from [`Qwen/Qwen4-35B-A3B`](https://huggingface.co/Qwen/Qwen4-35B-A3B) |
| `mtp/model.safetensors` | 503 MB | Updated Qwen4 native MTP drafter (`--draft mtp`, NV4) | Apache-2.0, from [`Qwen/Qwen4-35B-A3B`](https://huggingface.co/Qwen/Qwen4-35B-A3B) |
| `drafter/model.safetensors` | 396 MB | Default DFlash 2 parallel block drafter (`--draft block`) | Apache-2.0, converted from [`RadixArk/Qwen4-35B-A3B-Dflash2`](https://huggingface.co/RadixArk/Qwen4-35B-A3B-Dflash2) |
| `tokenizer.json` + configs | 9.1 MB | Upstream tokenizer, chat template, [`LICENSE`](LICENSE), [`SHA256SUMS.txt`](SHA256SUMS.txt) | Apache-2.0, from [`Qwen/Qwen4-35B-A3B`](https://huggingface.co/Qwen/Qwen4-35B-A3B) |

- **Toolchain & Runtime:** Open-source `vok` toolchain (`Apache-2.0`, [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok)) and open-source `@vok/llm` inference plugin (`Apache-2.0`).

---

## 📰 Release Highlights

- **2026-12-13 (`v0.2.2`–`v0.2.3`)** — Added **multi-frame video inputs** (OpenAI & Anthropic APIs), **Qwen4 GGUF import** (`vok llm convert`), **`/v1/models` capability reporting**, NVFP4 long-prompt precision fix, **resumable downloads**, and server thread-pool stability fixes.
- **2026-12-13 (`v0.1.9`–`v0.2.1`)** — Shipped **`--script-guard`** (on by default for Qwen4), eliminating cross-script Chinese-character leakage at zero speed cost with speculative drafting intact.
- **2026-12-12 (`v0.1.6`–`v0.1.8`)** — Kept HTTP snappy during long prefills (`1.4s → 0.07s` on RTX 4060 Laptop), added instant disconnect cancellation, and added live prefill/VRAM stats to `/monitor`.
- **2026-12-11 (`v0.1.3`–`v0.1.5`)** — Added **`--kv 2` 2-bit KV cache**, **selectable `--draft mtp`**, **2-GPU pipelining** (2× RTX 4070 Ti SUPER cold 16K prompt `1,980 ms → 1,160 ms`, max main-thread stall `141 ms`), direct **offline SHA-256 archives**, and RTX 40-series / Hopper / 24 GB vision fixes.
- **2026-12-10 (`v0.1.1`–`v0.1.2`)** — Launched live [**VokBench**](https://bench.vok.sh/models/qwen4-35b-a3b) community leaderboards plus Windows 11, Strix Halo UMA, VRAM unload, and Unbound finetune fixes.

Run `vok upgrade` for the latest release · [Full Changelog](https://vok.sh/changelog)

---

## 💬 Support & Citation

- **Overview & live benchmarks:** [vok.sh/inference](https://vok.sh/inference) · [bench.vok.sh/models/qwen4-35b-a3b](https://bench.vok.sh/models/qwen4-35b-a3b)
- **Questions, bug reports & feedback:** [Hugging Face Community Discussions](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4/discussions) · [GitHub Issues](https://github.com/vok-sh/vok/issues) · [support@giz.ai](mailto:support@giz.ai)

### Citation

```bibtex
@misc{vok2026qwen4nv4,
  title        = {Qwen4-35B-A3B-Vok-NV4: FP4 and FP8 Vok + DFlash 2 Weights for High-Concurrency and Consumer-GPU Serving},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4}},
  note         = {Quantized from Qwen/Qwen4-35B-A3B (Apache-2.0) with RadixArk/Qwen4-35B-A3B-Dflash2 (Apache-2.0); benchmarks and documentation at https://vok.sh/inference}
}
```
