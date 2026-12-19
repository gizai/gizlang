---
language:
- en
- zh
- ko
- ja
- multilingual
license: apache-2.0
license_link: LICENSE
base_model: thinkingmachines/Inkling-2-Mini
base_model_relation: quantized
pipeline_tag: image-text-to-text
tags:
- inkling2
- moe
- looped-transformer
- q4
- codebook
- dflash2
- speculative-decoding
- vision-language
- openai-compatible
- anthropic-compatible
- mcp
- vok
---

# ⚡ Inkling-2-Mini-Vok-Q4 — 200 tok/s Looped MoE with Bundled DFlash 2 & Vision

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`cb4`](https://huggingface.co/vok-sh/Inkling-2-Mini-Vok-Q4/tree/cb4) (`main`) · `vok serve vok-sh/Inkling-2-Mini-Vok-Q4` runs `main`; `vok serve vok-sh/Inkling-2-Mini-Vok-Q4:FORMAT` runs a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engine `@vok/llm` is open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **`15.54 GB`** **Apache-2.0** Vok 4-bit codebook package of [`thinkingmachines/Inkling-2-Mini`](https://huggingface.co/thinkingmachines/Inkling-2-Mini) (26.4B total / 3.4B active looped MoE, 48 layer visits, native ViT vision encoder) bundled with the [`incoai/Inkling-2-Mini-DFlash2`](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2) block speculative drafter (**zero conversion on download**).

---

## 📰 News

- **2026-12-13 (`v0.2.2`)** — Added **video inputs** across OpenAI & Anthropic APIs, **`/v1/models` capability reporting** (`vision`, `video`, `tool_calling`, `reasoning`), **FP8 Tensor Core MoE**, and **resumable HF downloads**.
- **2026-12-13 (`v0.1.9`–`v0.2.1`)** — Added **`--script-guard`** to block cross-script leakage while keeping DFlash 2 drafting speed, thinking, and code intact.
- **2026-12-11–12 (`v0.1.3`–`v0.1.8`)** — Added **`--kv 2` 2-bit KV cache**, responsive `/monitor` with live prefill & VRAM expert stats, instant disconnect cancel, **offline SHA-256 downloads**, and Ada / Hopper / Windows 11 / Strix Halo fixes.

Run `vok upgrade` for the latest release · [Changelog](https://vok.sh/changelog) · Also see flagship [`vok-sh/Qwen4-35B-A3B-Vok-NV4`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4) · [VokBench](https://bench.vok.sh)

---

## 🔥 Headline: Why Vok Q4 + DFlash 2 for Inkling-2-Mini?

Upstream `thinkingmachines/Inkling-2-Mini` ships as a `~20.2 GB` mixed NVFP4/MXFP8/BF16 checkpoint that cannot fit comfortably in 16 GB VRAM and pays heavy software dequantization overhead on non-Blackwell GPUs. Converting once to Vok's 4-bit codebook shrinks the package by **23%** (`20.2 GB → 15.54 GB`), boosts non-Blackwell decode speed by **+60%** with DFlash 2, and preserves **100% upstream reasoning accuracy** (`6/6` AIME, `62/67` internal multi-domain exam — identical to upstream NVFP4).

| Hardware / Runtime | Setup | Single-Stream Decode (Code / Math) | Single-Stream Decode (Mixed Median) | Prefill Throughput | Footprint |
| --- | --- | ---: | ---: | ---: | ---: |
| **NVIDIA RTX 4090 (24 GB, `sm_89`)** | Vok Q4 + DFlash 2 (`--slots 8`) | **~200–237 tok/s** *(up to `6.11` tok/step on Python)* | **174 tok/s** *(vs. `150 tok/s` no-draft)* | **2,250–3,088 tok/s** *(8K–16K)* · **2,843 tok/s** *(32K)* | `15.54 GB` (fits 16–24 GB GPU) |
| **AMD Radeon 8060S (Strix Halo, `gfx1151`)** | Vok Q4 + DFlash 2 (ROCm / HIP) | **47.7 tok/s** *(+60% vs. `29.8 tok/s` raw upstream NVFP4)* | **40.7 tok/s** *(no-draft Q4)* | **862–882 tok/s** *(1K)* · `196 ms` cached multi-turn TTFT | `15.54 GB` UMA |
| **H200 (141 GB, external DFlash 2 card)** | SGLang BF16 + DFlash 2 *(external reference)* | 2.0–2.8× draft speedup *(GSM8K `4.96` / HumanEval `4.80` tok/step)* | — | — | Python + PyTorch + CUDA |

*Methodology: RTX 4090 and AMD Radeon 8060S results are direct empirical measurements on Vok (`temperature=0`, `effort=medium`, 8-prompt suite and 4-prompt math/code/prose/Korean suite). External H200 numbers cite [`incoai/Inkling-2-Mini-DFlash2`](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2) for acceptance-rate context.*

---

## ⚡ Quick Start (Linux, macOS & Windows)

### Install

**Linux x86-64 & macOS (Apple Silicon & Intel):**

```sh
curl -fsSL https://vok.sh/install | sh -s -- --profile ai
```

**Windows x64 (PowerShell):**

```powershell
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
```

### Start Serving (Zero Conversion)

```sh
# NVIDIA RTX 4090 / 5090 / 24 GB+ GPUs (with bundled DFlash 2 auto-enabled)
vok serve vok-sh/Inkling-2-Mini-Vok-Q4 --port 8000 --slots 8 --context 65536

# 16 GB NVIDIA GPUs (RTX 4070 Ti SUPER / 4080 / 5070 Ti)
vok serve vok-sh/Inkling-2-Mini-Vok-Q4 --port 8000 --slots 2 --context 16384 --kv 4 --reserve 0

# AMD ROCm / HIP (e.g. Strix Halo Radeon 8060S, 32+ GiB UMA)
vok serve vok-sh/Inkling-2-Mini-Vok-Q4 --port 8000 --slots 4 --context 32768 --kv 4

# Interactive local terminal chat (disable drafter with --drafts 0 if desired)
vok ai chat vok-sh/Inkling-2-Mini-Vok-Q4
```

---

## 🔒 Open Source, `giz.ai` & Privacy

- **Open-source toolchain (`Apache-2.0`)**: Language, compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok).
- **Open source**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0) and power [`giz.ai`](https://giz.ai) in production alongside image, video, audio, 3D, and OCR models ([`vok.sh/inference`](https://vok.sh/inference)).
- **Zero Telemetry & Zero Phone-Home**: `vok serve` and `vok ai` transmit **nothing** to `giz.ai`, `vok.sh`, or any third party.
- **Zero Login Required**: No account or API key needed for local inference.
- **100% Offline-Capable**: Network access occurs only to install components and fetch weights from `huggingface.co`. Verify zero outbound connections yourself on Linux via `strace -f -e trace=connect vok serve /path/to/local/model` (**0 external `connect()` syscalls**).
- **Signed & Content-Addressed**: Live release manifests and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages).

---

## 🔌 Drop-In APIs: OpenAI, Anthropic (Claude Code), MCP & VMM Sleep

```sh
# OpenAI Chat Completions (supports vision images, tool calls, and reasoning_effort)
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Inkling-2-Mini-Vok-Q4","messages":[{"role":"user","content":"Solve: if 3x + 7 = 28, what is x^2 + 1?"}],"max_tokens":512,"temperature":0}'

# OpenAI Responses API
curl http://127.0.0.1:8000/v1/responses \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Inkling-2-Mini-Vok-Q4","input":"Write a Python binary search with type hints.","max_output_tokens":256}'

# Anthropic Messages API (point Claude Code straight at your local GPU)
ANTHROPIC_BASE_URL=http://127.0.0.1:8000 ANTHROPIC_API_KEY=local claude --model vok-sh/Inkling-2-Mini-Vok-Q4

# Free VRAM instantly via CUDA VMM while keeping CUDA graphs intact
curl -X POST http://127.0.0.1:8000/v1/sleep
curl -X POST http://127.0.0.1:8000/v1/wake
```

---

## 💻 Supported OS, CPU & GPU Matrix

Legend: **✓ Verified** (benchmarked end-to-end on real hardware) · **△ Implemented / Untested or Partial** (code path shipped, untested on physical hardware or small-model smoke-tested only) · **— Not supported yet**. Hit an issue on **△**? Report your `vok doctor` output at [`github.com/vok-sh/vok/issues`](https://github.com/vok-sh/vok/issues) and we'll fix it fast.

| OS / Platform | Status | Notes |
| --- | :---: | --- |
| **Linux x86-64** (Ubuntu 18.04+ / Debian 10+ / RHEL 8+, `glibc 2.27+`) | **✓** | Primary tested platform (CUDA, ROCm/HIP, CPU). Zero Python or CUDA toolkit needed. |
| **Linux x86-64 (Alpine / `musl`)** | **✓ / —** | Static `vok` toolchain, compiler, and CPU inference run natively. Vendor GPU drivers (`libcuda` / `libamdhip64`) require glibc, so musl falls back to CPU. |
| **Windows x64** (Preview) | **△** | CLI/CPU verified in Windows 11 VM; `nvcuda.dll`/`nvml.dll` and `amdhip64.dll` (requires AMD HIP SDK) loaders shipped, **untested on physical Windows GPUs**. |
| **macOS Apple Silicon (`arm64`)** | **△** | Metal smoke-tested on small models (`qwen3.5-0.8b`); **Inkling-2-Mini Metal throughput not yet benchmarked**. |
| **macOS Intel (`x86_64`)** | **△** | CLI & CPU fallback (`Metal` compute kernels target Apple Silicon); **inference unbenchmarked**. |
| **Linux ARM64 / Windows ARM64** | **—** | No published release binaries yet. |

**GPU Backends (`✓` / `△` / `—`):**
- **✓ Verified**: **NVIDIA Ada RTX 4090** (`sm_89`: `174 tok/s` median / `200–237` code & math), **AMD RDNA 3.5 Strix Halo** (`gfx1151`: `47.7 tok/s` decode, `862–882 tok/s` prefill).
- **△ Shipped, untested or partial on Inkling-2-Mini hardware**: Blackwell (`sm_100`–`sm_121`), Ada 16 GB cards (`4070 TiS`/`4080`), Hopper/Ampere (`sm_90`/`80`/`86`), Turing (`sm_75`), AMD RDNA 4 (`gfx12xx`), CDNA (`gfx90a`+), RDNA 2, Windows CUDA/HIP, Apple Metal (large models), multi-GPU, CPU fallback.
- **— Not supported**: Intel Arc, Vulkan, SYCL, WebGPU.

---

## 📊 Full Benchmark Suite & Reproduction

### A. RTX 4090 (`24 GB`, `sm_89`) Empirical Results

| Measurement | Result | Notes |
| --- | ---: | --- |
| 1-row decode step (graph replay) | **6.63 ms** (`150 tok/s` no-draft) | Earlier measurement: `8.91 ms` |
| Single-stream decode with DFlash 2 (8-prompt median) | **174 tok/s** | Code & math prompts reach **190–237 tok/s** |
| DFlash 2 tokens accepted per 8-token block (greedy, medium) | Math **4.54** · Python **6.11** · English prose **2.50** · Korean **1.96** | Matches upstream H200 acceptance on math/code |
| Prefill throughput (needle @50% depth) | `4K` **1,235** · `8K` **2,250** · `16K` **3,088** · `32K` **2,843** · `64K` **2,342 tok/s** | Verified exact needle recall at 8K, 16K, 32K |
| Concurrent 8 streams (`--slots 8`, no-draft / DFlash 2) | **62 tok/s/req** (348–496 agg) / **53 tok/s/req** | MoE 8-row verification reads ~39/128 experts; use `--drafts 0` for heavy multi-user batches |

### B. AMD Radeon 8060S (`gfx1151`, ROCm 7.2.1) Empirical Results

| Measurement | Raw Upstream NVFP4 | Vok Q4 (no-draft) | Vok Q4 + DFlash 2 |
| --- | ---: | ---: | ---: |
| Single-stream decode (4-prompt avg) | 29.8 tok/s | 37.6–40.7 tok/s | **47.7 tok/s** *(+60% vs. raw NVFP4)* |
| Prefill (`1,024` tokens) | — | **862–882 tok/s** | **862–882 tok/s** |
| Multi-turn cached TTFT (`249/262` cached) | — | — | **196 ms** |

### C. Quality Verification (Greedy `temperature=0`, `effort=medium`)

| Eval Suite | Upstream NVFP4 (Raw) | Vok Q4 (`model.safetensors`) |
| --- | ---: | ---: |
| Multi-domain text exam (67 tasks: reasoning, code, tools, format, multilingual, knowledge) | 62 / 67 | **62 / 67** *(exact match)* |
| AIME math subset (6 hard problems) | 6 / 6 | **6 / 6** *(100%)* |
| Multimodal Vision exam (17 tasks: COCO photos, OCR, receipts, charts) | — | **16 / 17** *(~3 s/image)* |

### Reproduce in 3 Commands

```sh
curl -fsSLO https://huggingface.co/vok-sh/Inkling-2-Mini-Vok-Q4/raw/main/bench/benchmark.sh
chmod +x benchmark.sh
BASE_URL=http://127.0.0.1:8000 RUNS=3 CONCS="1 4" LONG_CHUNKS="150" ./benchmark.sh
```

---

## 🎯 Quantization Fidelity & Honest Limitations

- **Zero measurable quality loss**: 4-bit codebook conversion matches upstream NVFP4 on both our 67-task text exam (`62/67`) and hard AIME math (`6/6`).
- **Recommended reasoning effort**: Use `effort=medium` for agent/tool workloads (the upstream template defaults to `high`, which tends to over-think before tool calls).
- **MoE speculative batching trade-off**: Because each token activates 8 of 128 experts, drafting 8 tokens simultaneously activates ~39–52 unique experts on batch 1 (net +16% to +71% speedup depending on domain), whereas at concurrency `>= 8` the extra expert reads make `--drafts 0` faster than DFlash 2.
- **Vision ordering**: Place images before the text prompt in multimodal messages (handled automatically by Vok's OpenAI handler).

---

## 💬 Community, Security & Feedback

We welcome independent benchmarks, interoperability implementations, technical feedback, and security reports.

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Inkling-2-Mini-Vok-Q4/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Total model footprint: **15.54 GB** (`15,544,497,034` bytes; full digests in [`SHA256SUMS.txt`](SHA256SUMS.txt)).

| File | Size | Format / Purpose | SHA-256 (prefix) |
| --- | ---: | --- | --- |
| `model.safetensors` | 14.48 GB | 4-bit codebook (`q4`, group 128, Vok) | `ea8d65ab8353d509` |
| `visual.safetensors` | 636.6 MB | Native 23-layer ViT vision encoder | `adbace3af44c5a29` |
| `drafter/model.safetensors` | 420.6 MB | Bundled DFlash 2 block drafter (`incoai/Inkling-2-Mini-DFlash2`) | `3fd4b15b26133ba7` |
| `tokenizer.json` + configs | 11.01 MB | Upstream tokenizer, Jinja chat template, generation config | see `SHA256SUMS.txt` |
| `LICENSE` | 11.4 KB | Apache License 2.0 (matching upstream base & drafter) | `cfc7749b96f63bd3` |
| `bench/benchmark.sh` | 6.6 KB | Reproducible zero-Python OpenAI benchmark script | `956e670762246992` |

**Live Release Manifest:** Platform binaries, `.so`/`.dll`/`.dylib` plugins, and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages) (and verified automatically before execution). Compiler/runtime/CLI source: [`https://github.com/vok-sh/vok`](https://github.com/vok-sh/vok).

---

## Licensing, Attribution & Independence

- **Model weights (`Apache-2.0`)**: Freely downloadable derivative weights with no additional Vok runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under Apache-2.0.
  - **Base model**: [`thinkingmachines/Inkling-2-Mini`](https://huggingface.co/thinkingmachines/Inkling-2-Mini), Copyright 2026 Thinking Machines Lab (Apache-2.0).
  - **Speculative drafter**: [`incoai/Inkling-2-Mini-DFlash2`](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2), Copyright 2026 IncoAI (Apache-2.0).
  - **Modifications by Giz Inc.**: 4-bit codebook quantization, and packaging.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); `@vok/llm` is open source too, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with Thinking Machines Lab, IncoAI, NVIDIA, AMD, OpenAI, or Anthropic.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{inkling-2-mini-vok-q4,
  title        = {Inkling-2-Mini-Vok-Q4: 4-Bit Codebook Weights and Bundled DFlash 2 Drafter},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Inkling-2-Mini-Vok-Q4}},
  note         = {Quantized from thinkingmachines/Inkling-2-Mini with incoai/Inkling-2-Mini-DFlash2 (Apache-2.0)}
}
```
