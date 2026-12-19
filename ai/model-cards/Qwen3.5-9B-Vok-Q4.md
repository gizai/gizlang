---
language:
- en
- zh
- ko
- ja
- multilingual
license: apache-2.0
license_link: LICENSE
base_model: Qwen/Qwen3.5-9B
base_model_relation: quantized
pipeline_tag: image-text-to-text
tags:
- qwen3_5
- deltanet
- q4
- codebook
- hadamard
- mtp
- speculative-decoding
- vision-language
- openai-compatible
- anthropic-compatible
- mcp
- vok
---

# ⚡ Qwen3.5-9B-Vok-Q4 — Hybrid DeltaNet + Vision + MTP in 8 GB VRAM

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`cb4`](https://huggingface.co/vok-sh/Qwen3.5-9B-Vok-Q4/tree/cb4) (`main`) · `vok serve vok-sh/Qwen3.5-9B-Vok-Q4` runs `main`; `vok serve vok-sh/Qwen3.5-9B-Vok-Q4:FORMAT` runs a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engine `@vok/llm` is open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **`7.43 GB`** **Apache-2.0** Vok package of [`Qwen/Qwen3.5-9B`](https://huggingface.co/Qwen/Qwen3.5-9B) (4-bit codebook linears, 6-bit LM head, built-in MTP speculative decoding, and native vision tower — **zero conversion on download**). Shrinks the `~19 GB` upstream BF16 checkpoint by **2.6×** so weights + **120K+ 4-bit KV cache positions** fit inside a single **8 GB consumer GPU**.

---

## 📰 News

- **2026-12-13 (`v0.2.2`)** — Added **video inputs** across OpenAI & Anthropic APIs, **`/v1/models` capability reporting** (`vision`, `video`, `tool_calling`, `reasoning`), **faster & responsive CPU inference**, and **resumable HF downloads**.
- **2026-12-13 (`v0.1.9`–`v0.2.1`)** — Added **`--script-guard`** to block cross-script leakage without slowing MTP drafting, keeping thinking and code untouched.
- **2026-12-11–12 (`v0.1.3`–`v0.1.8`)** — Cut RTX 4060 Laptop `/monitor` latency during prefill (`1.4s → 0.07s`), added **`--kv 2` 2-bit KV cache**, live prefill stats, instant disconnect cancel, **offline SHA-256 downloads**, and Windows 11 / Ada / Strix Halo fixes.

Run `vok upgrade` for the latest release · [Changelog](https://vok.sh/changelog) · Need a larger MoE? See [`vok-sh/Qwen4-35B-A3B-Vok-NV4`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4) · [VokBench](https://bench.vok.sh)

---

## 🔥 Headline: Why Vok Q4 for Qwen3.5-9B?

[`Qwen/Qwen3.5-9B`](https://huggingface.co/Qwen/Qwen3.5-9B) combines **24 Gated DeltaNet linear-attention layers**, **8 full-attention layers**, a **native Multi-Token Prediction (MTP) speculative head**, and a **multimodal vision tower**. the Vok format packs all 32 layers into `6.51 GB` (`4.4 GB` GPU-resident linears with embeddings/vision tiered cleanly), unlocking **122.5K 4-bit KV positions** and **3.8× speculative decode acceleration** on an **8 GB laptop GPU**.

| Hardware / Architecture Class | Setup (Vok Q4 / Q6-head + native MTP) | Single-Stream Decode | Multi-Stream / Prefill | KV Capacity in VRAM |
| --- | --- | ---: | ---: | ---: |
| **8 GB NVIDIA GPU** *(RTX 4060 Laptop `sm_89`, same Qwen3.5-9B 32L+MTP architecture)* | `--slots 4 --context 65536 --kv 4` | **~193 tok/s** *(MTP 56% accept vs. `51 tok/s` no-draft)* | **359 tok/s** *(c2)* · **1,532 tok/s** *(1K prefill)* | **118K–122.5K positions** *(with `1.47 GB` VRAM free)* |
| **AMD Radeon 8060S** *(Strix Halo `gfx1151`, ROCm packed-word GEMM, same 9B shape)* | `--slots 4 --context 32768 --kv 4` | **~48 tok/s** *(greedy)* | **886–895 tok/s** *(1K prefill)* | Full UMA context |
| **Runtime Footprint** | Single compiled binary + signed plugins (`@vok/llm`) | Zero Python / PyTorch / CUDA toolkit | Native OpenAI + Anthropic + MCP + VMM Sleep | **0 Python / 0 telemetry** |

*Methodology note: `Qwen3.5-9B-Vok-Q4` has the exact same `Qwen3_5ForConditionalGeneration` tensor shapes (`6,510,158,272` B `model.safetensors`, `912,053,704` B `visual.safetensors`, 24 DeltaNet + 8 Attention + 1 MTP layer) as `Ornith-1.5-9B-Vok-Q4`. Compute-bound prefill and memory-bandwidth-bound step times are identical; effective MTP tok/s varies with token acceptance rate by prompt domain.*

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
# 8 GB GPUs (RTX 4060 / 3060 Ti / 4070 Laptop — fits ~118K 4-bit KV in 8 GB)
vok serve vok-sh/Qwen3.5-9B-Vok-Q4 --port 8000 --slots 4 --context 65536 --kv 4

# 12–24 GB+ GPUs (higher concurrency & 8-bit KV cache)
vok serve vok-sh/Qwen3.5-9B-Vok-Q4 --port 8000 --slots 16 --context 131072 --kv 8

# AMD ROCm / HIP & Apple Silicon (Metal)
vok serve vok-sh/Qwen3.5-9B-Vok-Q4 --port 8000 --slots 4 --context 32768 --kv 4

# Interactive local terminal chat
vok ai chat vok-sh/Qwen3.5-9B-Vok-Q4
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
# OpenAI Chat Completions (supports vision images, tool calls, and reasoning)
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Qwen3.5-9B-Vok-Q4","messages":[{"role":"user","content":"Explain Gated DeltaNet vs standard softmax attention in 3 bullets."}],"max_tokens":256,"temperature":0}'

# OpenAI Responses API
curl http://127.0.0.1:8000/v1/responses \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Qwen3.5-9B-Vok-Q4","input":"Write a fast binary search in Go.","max_output_tokens":256}'

# Anthropic Messages API (point Claude Code straight at your local GPU)
ANTHROPIC_BASE_URL=http://127.0.0.1:8000 ANTHROPIC_API_KEY=local claude --model vok-sh/Qwen3.5-9B-Vok-Q4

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
| **macOS Apple Silicon (`arm64`)** | **△** | Metal smoke-tested on small models (`qwen3.5-0.8b`); **9B Metal throughput not yet benchmarked**. |
| **macOS Intel (`x86_64`)** | **△** | CLI & CPU fallback (`Metal` compute kernels target Apple Silicon); **inference unbenchmarked**. |
| **Linux ARM64 / Windows ARM64** | **—** | No published release binaries yet. |

**GPU Backends (`✓` / `△` / `—`):**
- **✓ Verified**: **NVIDIA Ada RTX 4060 Laptop (8 GB, `sm_89`)** (`~193 tok/s` single, `359 tok/s` 2×, `122.5K` KV) and **AMD RDNA 3.5 Strix Halo** (`gfx1151`: `~48 tok/s`, `886–895 tok/s` prefill).
- **△ Shipped, untested or partial on Qwen3.5-9B hardware**: Blackwell (`sm_100`–`sm_121`), Ada 16–24 GB cards, Hopper/Ampere (`sm_90`/`80`/`86`), Turing (`sm_75`), AMD RDNA 4 (`gfx12xx`), CDNA (`gfx90a`+), RDNA 2, Windows CUDA/HIP, Apple Metal (`9B` unbenchmarked), multi-GPU, CPU fallback.
- **— Not supported**: Intel Arc, Vulkan, SYCL, WebGPU.

---

## 📊 Reproduce Benchmarks in 3 Commands

Run the zero-Python OpenAI benchmark suite (`bash`, `curl`, `jq`) on your GPU against `vok`, `vLLM`, `SGLang`, or `llama.cpp`:

```sh
curl -fsSLO https://huggingface.co/vok-sh/Qwen3.5-9B-Vok-Q4/raw/main/bench/benchmark.sh
chmod +x benchmark.sh
BASE_URL=http://127.0.0.1:8000 RUNS=3 CONCS="1 2 4" LONG_CHUNKS="150" ./benchmark.sh
```

---

## 🎯 Quantization Fidelity & Honest Limitations

- **Precision trade-off**: 4-bit Hadamard codebook linears + 6-bit LM head preserve strong reasoning and multilingual quality while cutting memory by ~2.6× vs. BF16; pass `--exact` whenever strict FP32 accumulation is needed.
- **8 GB VRAM headroom**: When sharing an 8 GB GPU with a desktop display compositor, use `--kv 4 --rows 512` to keep `~1.4 GB` free VRAM for the OS.

---

## 💬 Community, Security & Feedback

We welcome independent benchmarks, interoperability implementations, technical feedback, and security reports.

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Qwen3.5-9B-Vok-Q4/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Total model footprint: **7.43 GB** (`7,431,341,384` bytes; full digests in [`SHA256SUMS.txt`](SHA256SUMS.txt)).

| File | Size | Format / Purpose | SHA-256 (prefix) |
| --- | ---: | --- | --- |
| `model.safetensors` | 6.51 GB | Hadamard 4-bit codebook + 6-bit LM head + MTP (Vok) | `c75b6f7a8d0f4206` |
| `visual.safetensors` | 912.1 MB | Native Qwen3.5 vision encoder (loaded on demand) | `292376abb7e1f6cb` |
| `tokenizer.json` + configs | 9.11 MB | Upstream Qwen3.5 tokenizer, Jinja chat template, config | see `SHA256SUMS.txt` |
| `LICENSE` | 11.5 KB | Exact upstream Apache-2.0 license from `Qwen/Qwen3.5-9B` | `bbedc3fda3305820` |
| `bench/benchmark.sh` | 6.6 KB | Reproducible zero-Python OpenAI benchmark script | `956e670762246992` |

**Live Release Manifest:** Platform binaries, `.so`/`.dll`/`.dylib` plugins, and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages) (and verified automatically before execution). Compiler/runtime/CLI source: [`https://github.com/vok-sh/vok`](https://github.com/vok-sh/vok).

---

## Licensing, Attribution & Independence

- **Model weights (`Apache-2.0`)**: Freely downloadable derivative weights with no additional Vok runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under Apache-2.0.
  - **Base model**: [`Qwen/Qwen3.5-9B`](https://huggingface.co/Qwen/Qwen3.5-9B), Copyright 2026 Alibaba Cloud.
  - **Modifications by Giz Inc.**: 4-bit codebook / 6-bit head quantization, and packaging.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); `@vok/llm` is open source too, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with Alibaba Cloud, Qwen, NVIDIA, AMD, OpenAI, or Anthropic.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{qwen3.5-9b-vok-q4,
  title        = {Qwen3.5-9B-Vok-Q4: Hadamard 4-Bit Codebook Weights for 8 GB Consumer GPUs},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Qwen3.5-9B-Vok-Q4}},
  note         = {Quantized from Qwen/Qwen3.5-9B (Apache-2.0)}
}
```
