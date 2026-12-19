---
language:
- en
- zh
- ko
- ja
- multilingual
license: apache-2.0
license_link: LICENSE
base_model: Qwen/Qwen3.8-27B
base_model_relation: quantized
pipeline_tag: image-text-to-text
tags:
- qwen3_8
- qwen3_5
- deltanet
- fp4
- fp4-attention
- dflash2
- speculative-decoding
- vision-language
- openai-compatible
- anthropic-compatible
- mcp
- vok
---

# ⚡ Qwen3.8-27B-Vok-NV4 — ~350 tok/s & 742K NVFP4 KV Positions on a Single RTX 5090

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`fp4`](https://huggingface.co/vok-sh/Qwen3.8-27B-Vok-NV4/tree/fp4) (`main`) · `vok serve vok-sh/Qwen3.8-27B-Vok-NV4` runs `main`; `vok serve vok-sh/Qwen3.8-27B-Vok-NV4:FORMAT` runs a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engine `@vok/llm` is open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **`19.55 GB`** **Apache-2.0** Vok `fp4` + DFlash 2 + Vision package of [`Qwen/Qwen3.8-27B`](https://huggingface.co/Qwen/Qwen3.8-27B) (preserving NVIDIA ModelOpt-calibrated NVFP4 weights from [`nvidia/Qwen3.8-27B-NVFP4`](https://huggingface.co/nvidia/Qwen3.8-27B-NVFP4), bundled with [`incoai/Qwen3.8-27B-DFlash2`](https://huggingface.co/incoai/Qwen3.8-27B-DFlash2) — **zero conversion on download**).

---

## 📰 News

- **2026-12-13 (`v0.2.2`)** — Added **video inputs** across OpenAI & Anthropic APIs, **`/v1/models` capability reporting** (`vision`, `video`, `tool_calling`, `reasoning`), NVFP4 long-prompt precision fix, and **resumable HF downloads**.
- **2026-12-13 (`v0.1.9`–`v0.2.1`)** — Added **`--script-guard`** to stop cross-script leakage without slowing DFlash 2 drafting, leaving thinking, kanji, and code intact.
- **2026-12-11–12 (`v0.1.3`–`v0.1.8`)** — Added **`--kv 2` 2-bit KV cache**, responsive HTTP & live prefill stats on `/monitor`, instant disconnect cancel, **offline SHA-256 downloads**, and RTX 40-series / Hopper / Windows 11 / 24 GB vision fixes.

Run `vok upgrade` for the latest release · [Changelog](https://vok.sh/changelog) · Also see flagship [`vok-sh/Qwen4-35B-A3B-Vok-NV4`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4) · [VokBench](https://bench.vok.sh)

---

## 🔥 Headline: Single RTX 5090 (32 GB) Throughput & End-to-End NVFP4

Dense 27B models are normally bandwidth-bound at ~60 tok/s on a consumer GPU and run out of KV cache well before 256K context. Vok keeps weights, activations (**W4A4**), and KV cache (**NVFP4 QK·PV Tensor Core attention**) in NVFP4 end-to-end and pairs them with a bundled 5-layer **DFlash 2** block drafter — reaching **~350 tok/s** single-stream decode, **191–235 tok/s per chat at 8× concurrency**, **14,595 tok/s prefill**, and **742,176 shared KV positions** on **one 32 GB RTX 5090**.

| Setup | Single-Stream Decode (c1) | 8× Concurrency (c8) | Prefill (8K / 32K / 128K) | KV Capacity in 32 GB VRAM | Runtime Footprint |
| --- | ---: | ---: | ---: | ---: | --- |
| **⚡ Vok (`@vok/llm`) · 1× RTX 5090 (32 GB)** | **349–353 tok/s** *(reasoning/code; `17 ms` TTFT)* | **191–235 tok/s per chat** *(median of 8; `~1,768` sum)* | **14,595** / **13,097** *(2.5 s)* / **9,097 tok/s** *(14.4 s)* | **742,176 NVFP4 positions** *(8 slots × 262K ctx)* | **Single binary + plugins** (`@vok/llm`, 0 Python) |
| **SGLang · 1× H200 (141 GB, external DFlash 2 card)** | 184–236 tok/s *(BF16, same DFlash 2 drafter)* | 1,090–1,368 tok/s total | — | 141 GB HBM3e | Python + PyTorch + CUDA |

*Methodology: Vok numbers were measured on a single dedicated NVIDIA RTX 5090 (32 GB, `sm_120`, `--slots 8 --context 262144 --kv nv4`) using identical NVFP4 (`17.41 GB`) + `incoai/Qwen3.8-27B-DFlash2` architecture/shapes (`temperature=0`, `prompts8.json` 8-prompt reasoning/coding suite and 50%-depth needle-in-a-haystack). Prefill throughput depends strictly on weight shapes; decode throughput scales with draft acceptance (up to `1,279 tok/s` on repetitive edits, `135–157 tok/s` on high-entropy random prose, `~60 tok/s` with `--drafts 0`). External H200 row cites [`incoai/Qwen3.8-27B-DFlash2`](https://huggingface.co/incoai/Qwen3.8-27B-DFlash2) (BF16 vs. 4-bit NVFP4, different card/sampling — shown for ecosystem reference only).*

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
# NVIDIA RTX 5090 (32 GB, sm_120) / B200 / Blackwell — native FP4 Tensor Cores + NVFP4 KV
vok serve vok-sh/Qwen3.8-27B-Vok-NV4 --port 8000 --slots 8 --context 262144 --kv nv4

# NVIDIA RTX 4090 (24 GB, sm_89) — 4-bit KV
vok serve vok-sh/Qwen3.8-27B-Vok-NV4 --port 8000 --slots 4 --context 32768 --kv 4

# AMD ROCm / HIP (e.g. Strix Halo Radeon 8060S, 32+ GiB UMA)
vok serve vok-sh/Qwen3.8-27B-Vok-NV4 --port 8000 --slots 4 --context 32768 --kv 4 --drafts 3

# Interactive local terminal chat
vok ai chat vok-sh/Qwen3.8-27B-Vok-NV4
```

---

## 🔒 Open Source, `giz.ai` & Privacy

- **Open-source toolchain (`Apache-2.0`)**: Language, compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok).
- **Open source**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0) and serve [`giz.ai`](https://giz.ai) in production alongside image, video, audio, 3D, and OCR models ([`vok.sh/inference`](https://vok.sh/inference)).
- **Zero Telemetry & Zero Phone-Home**: `vok serve` and `vok ai` transmit **nothing** to `giz.ai`, `vok.sh`, or any third party.
- **Zero Login Required**: No account or API key needed for local inference.
- **100% Offline-Capable**: Network access occurs only to install components and fetch weights from `huggingface.co`. Verify zero outbound connections yourself on Linux via `strace -f -e trace=connect vok serve /path/to/local/model` (**0 external `connect()` syscalls**).
- **Signed & Content-Addressed**: Live release manifests and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages).

---

## 🔌 Drop-In APIs: OpenAI, Anthropic (Claude Code), MCP & VMM Sleep

```sh
# OpenAI Chat Completions (supports vision images, tool calls, JSON schema grammar, and reasoning)
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Qwen3.8-27B-Vok-NV4","messages":[{"role":"user","content":"Prove that the sum of the first n odd positive integers is n^2."}],"max_tokens":512,"temperature":0}'

# OpenAI Responses API
curl http://127.0.0.1:8000/v1/responses \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Qwen3.8-27B-Vok-NV4","input":"Explain how NVFP4 KV attention avoids dequantization overhead.","max_output_tokens":256}'

# Anthropic Messages API (point Claude Code straight at your local GPU)
ANTHROPIC_BASE_URL=http://127.0.0.1:8000 ANTHROPIC_API_KEY=local claude --model vok-sh/Qwen3.8-27B-Vok-NV4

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
| **macOS Apple Silicon (`arm64`)** | **△** | Metal smoke-tested on small models (`qwen3.5-0.8b`); **27B+ models and M1–M5 throughput not yet benchmarked**. |
| **macOS Intel (`x86_64`)** | **△** | CLI & CPU fallback (`Metal` compute kernels target Apple Silicon); **inference unbenchmarked**. |
| **Linux ARM64 / Windows ARM64** | **—** | No published release binaries yet. |

**GPU Backends (`✓` / `△` / `—`):**
- **✓ Verified**: **NVIDIA Blackwell** (`sm_120` RTX 5090 — native W4A4 NVFP4 + `--kv nv4` FP4 Flash Attention, `742K` KV; serving in production on [`giz.ai`](https://giz.ai)).
- **△ Shipped, untested or partial on Qwen3.8 hardware**: Blackwell B200/RTX PRO 6000; Ada (`sm_89`: 4090 / 4070 TiS / 4060M), Hopper/Ampere (`sm_90`/`80`/`86`, use `--kv 4`/`8`), Turing (`sm_75` scalar); AMD RDNA 3/3.5 (`gfx11xx`), RDNA 4 (`gfx12xx`), CDNA (`gfx90a`+), RDNA 2 (`gfx103x`); Windows CUDA/HIP; Apple Metal (27B unbenchmarked); Multi-GPU peer sharding; CPU fallback.
- **— Not supported**: Intel Arc, Vulkan, SYCL, WebGPU.

---

## 📊 Full Benchmark Suite & Reproduction

### A. Single RTX 5090 (`32 GB`, `sm_120`, `--slots 8 --context 262144 --kv nv4`)

| Measurement | Result | Details |
| --- | ---: | --- |
| Prefill `1K` | **14,184 tok/s** | `1,078` tokens in `75 ms` |
| Prefill `4K` / `8K` / `16K` | **14,460** / **14,595** / **14,146 tok/s** | 2,048-row step |
| Prefill `32K` | **13,097 tok/s** | First token in **`2.5 s`** |
| Prefill `128K` | **9,097 tok/s** | `131K` tokens in **`14.4 s`** |
| Decode `c1` (reasoning & code, 3 runs) | **349 / 352 / 353 tok/s** | First token **`17 ms`** |
| Decode `c8` (8 concurrent chats, 3 runs) | **191 / 221 / 235 tok/s per chat** | Median per chat across 8 simultaneous streams |
| Decode by workload regime (`c1`) | No drafts: `~60` · Random story: `135–157` · Code/math: `~350` · Context edit (recall): **`1,279 tok/s`** | Exact distribution preserved under speculative verification |
| Shared KV pool capacity | **742,176 positions** | 8 slots sharing one pool (689,856 positions at 12 slots) |

### B. Quantization & NVFP4 KV Fidelity (Measured vs. `--exact` FP32 Activations + FP16 KV)

| Configuration (same NVFP4 weights, English corpus) | Length | KL Divergence | Top-1 Agreement |
| --- | ---: | ---: | ---: |
| NVFP4 W4A4 linears, 16-bit KV | `4K` | `0.0319` | `92%` |
| NVFP4 W4A4 linears + **NVFP4 KV (`--kv nv4`)** | `4K` | `0.0393` | `90%` |
| NVFP4 W4A4 linears + **NVFP4 KV (`--kv nv4`)** | `16K` | `0.0406` | `91%` |
| Needle-in-a-Haystack (`--kv nv4`) | `32K` (10/50/90%), `100K` (50%), `200K` (5 depths) | — | **100% exact recall** (`12/12` + `5/5`) |

*Nearly all KL divergence comes from W4A4 activation rounding (standard across NVFP4 servers); switching KV from 16-bit to NVFP4 adds only **`~0.007` nats** of KL while quadrupling context capacity.*

### Reproduce in 3 Commands

```sh
curl -fsSLO https://huggingface.co/vok-sh/Qwen3.8-27B-Vok-NV4/raw/main/bench/benchmark.sh
chmod +x benchmark.sh
BASE_URL=http://127.0.0.1:8000 RUNS=3 CONCS="1 4 8" LONG_CHUNKS="350 1050" ./benchmark.sh
```

---

## 🎯 Quantization Fidelity & Honest Limitations

- **Hardware target for peak NVFP4 speed**: Native hardware FP4 Tensor Core GEMM and FP4 Flash Attention (`--kv nv4`) require NVIDIA Blackwell (`sm_120` / `sm_121`). On RTX 4090 / 3090 / AMD / Apple GPUs, the same weights run via in-register unpacking (pass `--kv 4` or `--kv 8`).
- **Context ceiling**: One 32 GB card holds up to `~742K` NVFP4 KV positions; a full 1M context does not fit in a single 32 GB GPU without multi-GPU (`--gpus 0,1`).
- **Strict FP32 reference mode**: Pass `--exact` whenever FP32 accumulation is preferred over W4A4 throughput.

---

## 💬 Community, Security & Feedback

We welcome independent benchmarks, interoperability implementations, technical feedback, and security reports.

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Qwen3.8-27B-Vok-NV4/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Total model footprint: **19.55 GB** (`19,553,517,231` bytes; full digests in [`SHA256SUMS.txt`](SHA256SUMS.txt)).

| File | Size | Format / Purpose | SHA-256 (prefix) |
| --- | ---: | --- | --- |
| `model.safetensors` | 17.41 GB | NVFP4 (E2M1 + E4M3 micro-scales, Vok) | `bc8a1e00ef34e2bd` |
| `drafter/model.safetensors` | 1.21 GB | Bundled DFlash 2 block drafter (`incoai/Qwen3.8-27B-DFlash2`, Q4) | `2a1f8dae215208ce` |
| `visual.safetensors` | 921.5 MB | Native Qwen3.8 vision encoder | `1372e7ae091e73be` |
| `tokenizer.json` + configs | 9.16 MB | Upstream tokenizer, Jinja chat template, generation config | see `SHA256SUMS.txt` |
| `LICENSE` | 11.5 KB | Exact upstream Apache-2.0 license from `Qwen/Qwen3.8-27B` | `bbedc3fda3305820` |
| `bench/benchmark.sh` | 6.6 KB | Reproducible zero-Python OpenAI benchmark script | `956e670762246992` |

**Live Release Manifest:** Platform binaries, `.so`/`.dll`/`.dylib` plugins, and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages) (and verified automatically before execution). Compiler/runtime/CLI source: [`https://github.com/vok-sh/vok`](https://github.com/vok-sh/vok).

---

## Licensing, Attribution & Independence

- **Model weights (`Apache-2.0`)**: Freely downloadable derivative weights with no additional Vok runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under Apache-2.0.
  - **Base model**: [`Qwen/Qwen3.8-27B`](https://huggingface.co/Qwen/Qwen3.8-27B), Copyright 2026 Alibaba Cloud (via ModelOpt NVFP4 checkpoint [`nvidia/Qwen3.8-27B-NVFP4`](https://huggingface.co/nvidia/Qwen3.8-27B-NVFP4), Apache-2.0).
  - **Speculative drafter**: [`incoai/Qwen3.8-27B-DFlash2`](https://huggingface.co/incoai/Qwen3.8-27B-DFlash2), Copyright 2026 IncoAI (Apache-2.0).
  - **Modifications by Giz Inc.**: End-to-end NVFP4 projection/head conversion, Q4 drafter conversion, and packaging.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); `@vok/llm` is open source too, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with Alibaba Cloud, Qwen, NVIDIA, IncoAI, OpenAI, or Anthropic.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{qwen3.8-27b-vok-nv4,
  title        = {Qwen3.8-27B-Vok-NV4: End-to-End NVFP4 Weights, NVFP4 KV Attention, and DFlash 2 Drafter},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Qwen3.8-27B-Vok-NV4}},
  note         = {Converted from nvidia/Qwen3.8-27B-NVFP4 (Qwen/Qwen3.8-27B) with incoai/Qwen3.8-27B-DFlash2 (Apache-2.0)}
}
```
