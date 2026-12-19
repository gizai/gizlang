---
language:
- en
- zh
- ko
- ja
- multilingual
license: other
license_name: nvidia-open-model-license
license_link: LICENSE
base_model:
- nvidia/Qwen3.8-Flash-Next-NVFP4
- Qwen/Qwen3.8-Flash-Next
base_model_relation: quantized
pipeline_tag: image-text-to-text
tags:
- qwen3.8
- qwen4
- moe
- fp4
- mtp
- speculative-decoding
- vision-language
- openai-compatible
- anthropic-compatible
- mcp
- vok
---

# Qwen3.8-Flash-Next-Vok

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`fp4`](https://huggingface.co/vok-sh/Qwen3.8-Flash-Next-Vok/tree/fp4) (`main`) · `vok serve vok-sh/Qwen3.8-Flash-Next-Vok` runs `main`; `vok serve vok-sh/Qwen3.8-Flash-Next-Vok:FORMAT` runs a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

Qwen3.8-Flash-Next (`125B` total parameters, `6B` active per token across 512 experts per layer, plus a `51B` hashed n-gram embedding table and `4B` native MTP drafter) packaged for `vok serve` from [Vok](https://github.com/vok-sh/vok). No Python, no account, nothing sent out. Runs 100% VRAM-resident on a single **96 GB RTX PRO 6000** with native MTP speculative decoding (`255 tok/s` solo, `1,253 tok/s` 32× parallel / `2,608 tok/s` peak, `8,317 tok/s` prefill), and scales down to a single **32 GB RTX 5090** via automatic GPU + pinned host RAM expert tiering instead of requiring an 8× B200 cluster.

**Needs:** **96 GB+ of system RAM** (128 GB recommended) and a `103.3 GB` (`96.2 GiB`) download. Weights are converted from [`nvidia/Qwen3.8-Flash-Next-NVFP4`](https://huggingface.co/nvidia/Qwen3.8-Flash-Next-NVFP4) (based on [`Qwen/Qwen3.8-Flash-Next`](https://huggingface.co/Qwen/Qwen3.8-Flash-Next)) and remain governed by the **NVIDIA Open Model License** and **Qwen Community License 1.0** (see [`LICENSE`](LICENSE)). The `vok` toolchain and the inference engine it downloads (`@vok/llm`) are open source (`Apache-2.0`).

### Pick your card

Install once (Quick Start below), then run:

| Your GPU & Host RAM | Command |
| --- | --- |
| 1× 96 GB RTX PRO 6000 *(verified, 100% VRAM + MTP)* | `vok serve vok-sh/Qwen3.8-Flash-Next-Vok --slots 32 --context 65536 --kv 8 --no-vision --draft mtp` |
| 1× 32 GB RTX 5090 + 128 GB RAM *(verified, tiered)* | `vok serve vok-sh/Qwen3.8-Flash-Next-Vok --slots 16 --context 32768 --kv 4 --no-vision --drafts 0` |
| 1× 32 GB RTX 5090 (64K context) | `vok serve vok-sh/Qwen3.8-Flash-Next-Vok --slots 16 --context 65536 --kv 4 --no-vision --drafts 0` |

### Speed on verified hardware

[![Vok speed on each GPU, from verified VokBench runs](https://vok.sh/vokbench/qwen3.8-flash-next.svg)](https://bench.vok.sh/models/qwen3.8-flash-next)

Live benchmark records live on [VokBench](https://bench.vok.sh/models/qwen3.8-flash-next). All runs below passed all 3 dynamic correctness gates (`exact_pass=1`: exact arithmetic, strict JSON schema, and 15K-token needle-in-a-haystack).

#### 1× NVIDIA RTX PRO 6000 Blackwell Server Edition (96 GB GDDR7, 100% VRAM Resident + Native MTP)

Measured on Ubuntu 24.04, CUDA (`sm_120`, driver `610.57.04`), Intel Xeon 6530P, `--slots 32 --context 65536 --kv 8 --no-vision --draft mtp` (`1.30M` Q8 KV pool, `28.8 GB` Q4_0 n-gram table mapped for GPU access):

| Workload | Concurrency | Solo tok/s | Aggregate tok/s | Peak tok/s | Prefill tok/s | TTFT (p50) | Power |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **1× Code** | 1 | **255.2** | **255.2** | 255.2 | — | 74 ms | 296 W |
| **1× JSON** | 1 | **247.6** | **247.6** | 247.6 | — | 70 ms | 284 W |
| **1× Prose** | 1 | **237.4** | **237.4** | 237.4 | — | 138 ms | 299 W |
| **1× Chat** | 1 | **229.6** | **229.6** | 229.6 | — | 64 ms | 304 W |
| **Prefill 2K** | 1 | **163.6** | **163.6** | 163.6 | **6,753** | 408 ms (86 ms warm) | 255 W |
| **Prefill 16K** | 1 | **141.6** | **141.6** | 141.6 | **8,317** | 2,692 ms (137 ms warm) | 297 W |
| **4× Parallel** | 4 | **102.5** | **409.9** | **462** | — | 99 ms | 365 W |
| **8× Parallel** | 8 | **74.7** | **597.8** | **818** | — | 93 ms | 329 W |
| **16× Parallel** | 16 | **32.6** | **522.1** | **1,238** | — | 123 ms | 327 W |
| **32× Parallel** *(warm swarm)* | 32 | **39.2** | **1,253** | **2,608** | — | 208 ms | 374 W |
| **32× Agents** | 32 | **11.1** | **356.0** | **1,852** | — | 434 ms | 298 W |

#### 1× NVIDIA GeForce RTX 5090 (32 GB GDDR7 + 108 GB RAM, Automatic Tiered VRAM + Host RAM)

Measured on Ubuntu 24.04, CUDA (`sm_120`, driver `610.57.04`), AMD EPYC 9655, `--slots 16 --context 32768 --kv 4 --no-vision --drafts 0` (automatic GPU + pinned host RAM expert tiering, `28.8 GB` Q4_0 n-gram table mapped for GPU access):

| Workload | Concurrency | Solo tok/s | Aggregate tok/s | Peak tok/s | TTFT (p50) | Power |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **1× Prose** | 1 | **66.9** | **66.9** | 66.9 | 390 ms | 174 W |
| **1× Code** | 1 | **54.4** | **54.4** | 54.4 | 385 ms | 146 W |
| **1× JSON** | 1 | **52.8** | **52.8** | 52.8 | 406 ms | 176 W |
| **1× Chat** | 1 | **44.1** | **44.1** | 44.1 | 531 ms | 163 W |
| **4× Parallel** | 4 | **22.8** | **91.1** | **112** | 658 ms | 170 W |
| **16× Parallel** | 16 | **5.2** | **83.5** | **115** | 747 ms | 153 W |
| **16× Agents** | 16 | **4.5** | **71.9** | **115** | 2,995 ms | 146 W |

Cold prompt prefill on 1× RTX 5090 (tiered): **804 tok/s** on 2.7K prompts (`3,425 ms` cold → `112 ms` warm) and **792 tok/s** on 22.4K prompts (`28,256 ms` cold → `120 ms` warm).

---

## Quick Start (Linux, macOS & Windows)

### Install

**Linux x86-64 & macOS:**

```sh
curl -fsSL https://vok.sh/install | sh -s -- --profile ai
vok serve vok-sh/Qwen3.8-Flash-Next-Vok --port 8000 --slots 32 --context 65536 --kv 8 --no-vision --draft mtp
```

**Windows x64 (PowerShell):**

```powershell
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
vok serve vok-sh/Qwen3.8-Flash-Next-Vok --port 8000 --slots 16 --context 32768 --kv 4 --no-vision --drafts 0
```

Once serving, open `http://127.0.0.1:8000/monitor` for live telemetry or call the OpenAI / Anthropic endpoints:

```sh
# Local OpenAI Chat Completions
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"vok-sh/Qwen3.8-Flash-Next-Vok","messages":[{"role":"user","content":"Hello"}],"max_tokens":256}'

# Native Anthropic /v1/messages (Claude Code)
ANTHROPIC_BASE_URL=http://127.0.0.1:8000 ANTHROPIC_API_KEY=local claude --model vok-sh/Qwen3.8-Flash-Next-Vok
```

---

## Open Source & Privacy

- **Open-source toolchain (`Apache-2.0`)**: The Vok compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [github.com/vok-sh/vok](https://github.com/vok-sh/vok).
- **Open source inference plugins**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0).
- **Zero Telemetry & 100% Offline-Capable**: `vok serve` sends **nothing** to `giz.ai`, `vok.sh`, or any third party, requires no account for local serving, and makes **0 external `connect()` syscalls** once weights are cached locally.
- **Signed & Content-Addressed**: Release artifacts are verifiable against [vok.sh/api/releases](https://vok.sh/api/releases) and [vok.sh/packages](https://vok.sh/packages).

---

## Supported OS, CPU & GPU Matrix

Legend: **✓ Verified** (benchmarked end-to-end on real hardware with VokBench `exact_pass=1`) · **△ Implemented / Untested or Partial** · **— Not supported yet**.

| OS / Platform | Status | Notes |
| --- | :---: | --- |
| **Linux x86-64** (Ubuntu 18.04+ / Debian 10+ / RHEL 8+, `glibc 2.27+`) | **✓** | Verified end-to-end on RTX PRO 6000 (96 GB) and RTX 5090 (32 GB). |
| **Linux x86-64 (Alpine / `musl`)** | **△ / —** | Static `vok` CLI runs natively; vendor GPU drivers (`libcuda` / `libamdhip64`) require glibc. |
| **Windows x64** / **macOS Apple Silicon (`arm64`)** | **△** | Shipped; untested with this 103 GB model. |
| **Linux ARM64 / Windows ARM64** | **—** | No published release binaries yet. |

| Vendor / Backend | Architecture (`ISA`) | Status | Notes |
| --- | --- | :---: | --- |
| **NVIDIA CUDA** (Linux) | **Blackwell** (`sm_100`–`sm_121`: RTX PRO 6000, RTX 5090, B200) | **✓ / △** | **✓** 1× RTX PRO 6000 (96 GB, 100% VRAM + MTP) and 1× RTX 5090 (32 GB tiered). **△** B200 untested. |
| **NVIDIA CUDA** (Linux) | **Ada / Hopper / Ampere** (`sm_89`/`90`/`80`/`86`) | **△** | Shipped; untested on this checkpoint. |
| **AMD ROCm/HIP** (Linux) | **RDNA 3.5 / RDNA 4 / CDNA** (128 GB UMA Strix Halo, MI300X) | **△** | Needs 128 GB+ unified memory; untested on this checkpoint. |
| **Intel Arc / Vulkan / SYCL / WebGPU** | — | **—** | Not supported. |

---

## Weights, Provenance & License

- **Package contents (`103.3 GB` / `96.2 GiB`)**:
  - `model.safetensors` (`72.09 GB`, NVFP4 routed experts + quantized linear weights)
  - `ngrams.safetensors` (`28.80 GB`, Q4_0 hashed n-gram embedding table)
  - `mtp/model.safetensors` (`1.51 GB`, native 1-layer MoE + hyper-connection MTP drafter)
  - `visual.safetensors` (`898 MB`, multimodal vision tower)
  - Upstream `config.json`, `tokenizer.json`, `tokenizer_config.json`, `chat_template.jinja`, `generation_config.json`, [`SHA256SUMS.txt`](SHA256SUMS.txt), and [`LICENSE`](LICENSE).
- **Provenance**: Converted directly from [`nvidia/Qwen3.8-Flash-Next-NVFP4`](https://huggingface.co/nvidia/Qwen3.8-Flash-Next-NVFP4) (which is quantized from [`Qwen/Qwen3.8-Flash-Next`](https://huggingface.co/Qwen/Qwen3.8-Flash-Next)) via `vok llm convert --weights fp4 --head fp4 --ngrams 4`. No fine-tuning was performed.
- **License**: Governed by the [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/) and [Qwen Community License 1.0](https://huggingface.co/Qwen/Qwen3.8-Flash-Next/blob/main/LICENSE) (included verbatim in [`LICENSE`](LICENSE)).
- **Questions & bug reports**: [Hugging Face Community Discussions](https://huggingface.co/vok-sh/Qwen3.8-Flash-Next-Vok/discussions) · [github.com/vok-sh/vok/issues](https://github.com/vok-sh/vok/issues)

```bibtex
@misc{vok2026qwen38flashnextnv4,
  title        = {Qwen3.8-Flash-Next-Vok: FP4 Vok + MTP + Q4 N-Gram Weights for Single-GPU Serving},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Qwen3.8-Flash-Next-Vok}},
  note         = {Converted from nvidia/Qwen3.8-Flash-Next-NVFP4 (based on Qwen/Qwen3.8-Flash-Next); verified benchmarks at https://bench.vok.sh/models/qwen3.8-flash-next}
}
```
