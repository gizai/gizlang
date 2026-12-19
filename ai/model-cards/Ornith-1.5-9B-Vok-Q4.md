---
language:
- en
- zh
- ko
- ja
- multilingual
license: mit
license_link: LICENSE
base_model: ornith-ai/Ornith-1.5-9B
base_model_relation: quantized
pipeline_tag: image-text-to-text
tags:
- ornith
- qwen3_5
- coding-agent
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

# ⚡ Ornith-1.5-9B-Vok-Q4 — 193 tok/s Coding Agents in 8 GB VRAM

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`cb4`](https://huggingface.co/vok-sh/Ornith-1.5-9B-Vok-Q4/tree/cb4) (`main`) · `vok serve vok-sh/Ornith-1.5-9B-Vok-Q4` runs `main`; `vok serve vok-sh/Ornith-1.5-9B-Vok-Q4:FORMAT` runs a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engine `@vok/llm` is open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **`7.43 GB`** **MIT-licensed** Vok package of [`ornith-ai/Ornith-1.5-9B`](https://huggingface.co/ornith-ai/Ornith-1.5-9B) (4-bit codebook linears, 6-bit LM head, native MTP speculative decoding, and native vision tower — **zero conversion on download**). Designed as Vok's default local coding-agent model for **8 GB consumer GPUs**.

---

## 📰 News

- **2026-12-13 (`v0.2.2`)** — **`/v1/models` capability reporting** (`tool_calling`, `vision`, `video`, `reasoning`) so coding clients auto-detect tools & vision, plus **video inputs**, **faster CPU fallback**, and **resumable HF downloads**.
- **2026-12-13 (`v0.1.9`–`v0.2.1`)** — Added **`--script-guard`** to stop cross-script leakage while keeping code in backticks, thinking, and MTP drafting untouched.
- **2026-12-11–12 (`v0.1.3`–`v0.1.8`)** — Built for coding agents on 8 GB GPUs: RTX 4060 Laptop `/monitor` prefill latency `1.4s → 0.07s`, instant cancel when clients drop, **`--kv 2`**, **offline SHA-256 downloads**, and Windows 11 / Ada / Strix Halo fixes.

Run `vok upgrade` for the latest release · [Changelog](https://vok.sh/changelog) · Need a larger MoE? See [`vok-sh/Qwen4-35B-A3B-Vok-NV4`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4) · [VokBench](https://bench.vok.sh)

---

## 🔥 Headline: Single 8 GB Laptop GPU Performance (RTX 4060 Laptop 8 GB)

[`ornith-ai/Ornith-1.5-9B`](https://huggingface.co/ornith-ai/Ornith-1.5-9B) scores **70.6% on SWE-bench Verified** and **47.0% on Terminal-Bench 2.1 (Claude Code)** at only 9B parameters. In the Vok format (`6.51 GB` weights + `912 MB` on-demand vision tower), the entire model plus **122,500 tokens of 4-bit KV cache** fits inside a **single 8 GB laptop GPU** while decoding at **193–409 tok/s** with native MTP speculative decoding.

| Hardware / Workload | Setup | Decode Throughput | Prefill Throughput | KV Capacity in VRAM |
| --- | --- | ---: | ---: | ---: |
| **NVIDIA RTX 4060 Laptop (8 GB, `sm_89`)** | Single stream (`--kv 4`, native MTP 56% accept) | **193 tok/s** *(3.8× vs. `51 tok/s` no-draft)* | **1,532 tok/s** *(1K)* | **122.5K positions** *(with `1.47 GB` VRAM free)* |
| **NVIDIA RTX 4060 Laptop (8 GB, `sm_89`)** | 2 concurrent streams (`--slots 4`) | **359 tok/s** total | **1,530 tok/s** | **118.1K positions** (`--context 65536 --kv 4`) |
| **NVIDIA RTX 4060 Laptop (8 GB, `sm_89`)** | 6-turn coding agent (`1,500`-word tool outputs/turn, `65K` ctx) | **409 tok/s** per answer *(1 agent)* · **314 tok/s** *(2 agents)* | `3.3–3.6 s` later-turn TTFT (`3.7K` new tok) | Zero OOM / zero failure |
| **AMD Radeon 8060S (Strix Halo, `gfx1151`)** | ROCm / HIP  | **48.0 tok/s** *(greedy decode)* | **886–895 tok/s** *(1K)* | Full UMA context |

*Methodology: Direct empirical measurements on Vok with identical Hadamard Q4/Q6 weights (`temperature=0`), with a desktop compositor holding `0.8 GB` of the RTX 4060 Laptop's `8 GB` VRAM. Upstream quality benchmarks (`70.6%` SWE-bench Verified, `47.0%` Terminal-Bench 2.1) cite [`ornith-ai/Ornith-1.5-9B`](https://huggingface.co/ornith-ai/Ornith-1.5-9B).*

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
vok serve vok-sh/Ornith-1.5-9B-Vok-Q4 --port 8000 --slots 4 --context 65536 --kv 4

# 12–24 GB+ GPUs (higher concurrency & 8-bit KV cache)
vok serve vok-sh/Ornith-1.5-9B-Vok-Q4 --port 8000 --slots 16 --context 131072 --kv 8

# AMD ROCm / HIP & Apple Silicon (Metal)
vok serve vok-sh/Ornith-1.5-9B-Vok-Q4 --port 8000 --slots 4 --context 32768 --kv 4

# Point Claude Code straight at your 8 GB GPU
ANTHROPIC_BASE_URL=http://127.0.0.1:8000 ANTHROPIC_API_KEY=local claude --model vok-sh/Ornith-1.5-9B-Vok-Q4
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
# OpenAI Chat Completions
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Ornith-1.5-9B-Vok-Q4","messages":[{"role":"user","content":"Write a lock-free ring buffer in C with memory_order annotations."}],"max_tokens":512,"temperature":0}'

# OpenAI Responses API
curl http://127.0.0.1:8000/v1/responses \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Ornith-1.5-9B-Vok-Q4","input":"Explain how DeltaNet recurrent layers reduce KV memory.","max_output_tokens":256}'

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
- **✓ Verified**: **NVIDIA Ada RTX 4060 Laptop (8 GB, `sm_89`)** (`193 tok/s` single, `359 tok/s` 2×, `122.5K` KV) and **AMD RDNA 3.5 Strix Halo** (`gfx1151`: `48.0 tok/s`, `886–895 tok/s` prefill).
- **△ Shipped, untested or partial on Ornith-1.5-9B hardware**: Blackwell (`sm_100`–`sm_121`), Ada 16–24 GB cards, Hopper/Ampere (`sm_90`/`80`/`86`), Turing (`sm_75`), AMD RDNA 4 (`gfx12xx`), CDNA (`gfx90a`+), RDNA 2, Windows CUDA/HIP, Apple Metal (`9B` unbenchmarked), multi-GPU, CPU fallback.
- **— Not supported**: Intel Arc, Vulkan, SYCL, WebGPU.

---

## 📊 Full Benchmark Suite & Reproduction

### RTX 4060 Laptop (`8 GB`, `sm_89`, desktop compositor holding `0.8 GB`)

| Measurement | Result |
| --- | ---: |
| Single-stream decode (`speed`, native MTP, 56% acceptance) | **193 tok/s** *(vs. `51 tok/s` without drafts)* |
| 2 concurrent streams (`speed`) | **359 tok/s** total |
| Prefill (`1,024` tokens; step rows `2048 / 1024 / 512 / 256`) | **1,532 / 1,532 / 1,530 / 1,492 tok/s** |
| Free VRAM remaining (`--rows 2048 / 512 / 256`) | `856 / 1,398 / 1,470 MiB` free |
| KV cache capacity (`--slots 4 --kv 4` default / `--context 65536 --kv 4`) | **122.5K** / **118.1K positions** |
| 6-turn coding agent (`1,500`-word tool outputs/turn, 1 agent / 2 agents) | **409 tok/s** / **314 tok/s** per answer (`3.3–3.6 s` later-turn TTFT) |

### Reproduce in 3 Commands

```sh
curl -fsSLO https://huggingface.co/vok-sh/Ornith-1.5-9B-Vok-Q4/raw/main/bench/benchmark.sh
chmod +x benchmark.sh
BASE_URL=http://127.0.0.1:8000 RUNS=3 CONCS="1 2 4" LONG_CHUNKS="150" ./benchmark.sh
```

---

## 🎯 Quantization Fidelity & Honest Limitations

- **MTP vs. external DFlash**: We benchmarked an external DFlash drafter against Ornith-1.5-9B's built-in MTP head on the RTX 4060 Laptop (`122 tok/s` MTP vs `90 tok/s` DFlash at batch 1; `357` vs `162 tok/s` at batch 4), so native MTP is enabled by default with no extra drafter VRAM overhead.
- **8 GB VRAM tuning**: For `65K+` long-context multi-agent runs on 8 GB GPUs, use `--kv 4 --rows 512` to leave `~1.4 GB` VRAM headroom for the desktop compositor.

---

## 💬 Community, Security & Feedback

We welcome independent benchmarks, interoperability implementations, technical feedback, and security reports.

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Ornith-1.5-9B-Vok-Q4/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Total model footprint: **7.43 GB** (`7,431,330,946` bytes; full digests in [`SHA256SUMS.txt`](SHA256SUMS.txt)).

| File | Size | Format / Purpose | SHA-256 (prefix) |
| --- | ---: | --- | --- |
| `model.safetensors` | 6.51 GB | Hadamard 4-bit codebook + 6-bit LM head + MTP (Vok) | `73166d4d3c1cf4e0` |
| `visual.safetensors` | 912.1 MB | Native vision encoder (loaded on demand) | `292376abb7e1f6cb` |
| `tokenizer.json` + configs | 9.11 MB | Upstream tokenizer, Jinja chat template, config | see `SHA256SUMS.txt` |
| `LICENSE` | 1.1 KB | MIT License (matching `ornith-ai/Ornith-1.5-9B`) | `dd679eda58300347` |
| `bench/benchmark.sh` | 6.6 KB | Reproducible zero-Python OpenAI benchmark script | `956e670762246992` |

**Live Release Manifest:** Platform binaries, `.so`/`.dll`/`.dylib` plugins, and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages) (and verified automatically before execution). Compiler/runtime/CLI source: [`https://github.com/vok-sh/vok`](https://github.com/vok-sh/vok).

---

## Licensing, Attribution & Independence

- **Model weights (`MIT`)**: Freely downloadable derivative weights with no additional Vok runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under the MIT License.
  - **Base model**: [`ornith-ai/Ornith-1.5-9B`](https://huggingface.co/ornith-ai/Ornith-1.5-9B), Copyright 2026 Ornith AI.
  - **Modifications by Giz Inc.**: 4-bit codebook / 6-bit head quantization, and packaging.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); `@vok/llm` is open source too, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with Ornith AI, NVIDIA, AMD, OpenAI, or Anthropic.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{ornith-1.5-9b-vok-q4,
  title        = {Ornith-1.5-9B-Vok-Q4: Hadamard 4-Bit Codebook Weights for 8 GB Consumer GPUs},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Ornith-1.5-9B-Vok-Q4}},
  note         = {Quantized from ornith-ai/Ornith-1.5-9B (MIT)}
}
```
