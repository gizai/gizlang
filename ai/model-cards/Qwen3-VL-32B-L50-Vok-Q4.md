---
language:
- en
- zh
- ko
- ja
- multilingual
license: apache-2.0
license_link: LICENSE
base_model: Qwen/Qwen3-VL-32B-Instruct
base_model_relation: quantized
pipeline_tag: feature-extraction
tags:
- qwen3-vl
- text-encoder
- multimodal
- video-generation
- image-generation
- q4
- k4
- vok
---

# ⚡ Qwen3-VL-32B-L50-Vok-Q4 — Pre-Converted Multimodal Text Encoder for Video & Image Generation

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`q4_k`](https://huggingface.co/vok-sh/Qwen3-VL-32B-L50-Vok-Q4/tree/q4_k) (`main`) · `hf download vok-sh/Qwen3-VL-32B-L50-Vok-Q4` downloads `main`; `--revision FORMAT` a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engines `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero ComfyUI, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **`14.96 GB`** **Apache-2.0** Vok package of [`Qwen/Qwen3-VL-32B-Instruct`](https://huggingface.co/Qwen/Qwen3-VL-32B-Instruct) (first 50 transformer layers in `q4_k`/`q6_k` (GGUF Q4_K/Q6_K blocks, kept) + `356 MB` vision tower — **4.4× smaller** than the `~66 GB` upstream BF16 checkpoint). Designed to run as a shared multimodal text/image conditioning server for high-throughput video and image generation pipelines (**MiniMax-H3** video and **MiniMax-H3-Image** multi-reference image editing) without duplicating a 66 GB encoder across GPUs.

---

## 🔥 Headline: Vok Native Image & Video Benchmarks (No Python / No PyTorch)

Vok compiles diffusion transformers, VAEs, optical flow, and multimodal text encoders into the same native engine (Vok `@vok/llm`) with automatic memory management (zero `--lowvram` flags).

| Model | Workload | Hardware | **⚡ Vok (`@vok/llm`)** | Baseline (Same GPU) | Speedup / Notes |
| --- | --- | --- | ---: | ---: | --- |
| **MiniMax-H3 (Video + Audio)** | `832×480`, 124 frames, 6 steps (W4A8 + Turbo LoRA) | RTX 4070 Ti SUPER (16 GB) | **31.5 s** *(4.29 s/pass, 5.73 s VAE)* | WanGP: `85 s` *(10.8 s/pass, ~13 s VAE)* | **2.70× faster** (`40.5 s` cold/full gate median) |
| **MiniMax-H3 (Video + Audio)** | `832×480`, 124 frames, 6 steps | RTX 4060 Laptop (8 GB) | **113.7 s** warm *(125.2 s cold)* | OOM / failed consecutive jobs before streaming | Runs cleanly in **8 GB VRAM** |
| **FastH3 Omni (Ref2VA)** | `832×480`, 107 frames, 1 ref image (8 passes) | RTX 4090 / RTX 4070 Ti SUPER | **18.9 s** / **29.3 s** | — | Native 8-pass distilled audio+video |
| **LTX-2.5 Distilled (Video + Audio)** | `832×480`, 97 frames | RTX 4070 Ti SUPER (16 GB) / RTX 4060 (8 GB) | **16.9–17.3 s** / **43–47 s** | — | Zero Python, automatic 8 GB streaming |
| **FLUX.3 [klein] (Image)** | `1024×1024`, 16 steps (text enc / step cache 0.3 / INT4) | RTX 4080 SUPER (16 GB) | **0.04 s** TE · **1.95 s** (cache) · **2.33 s** (INT4) | ComfyUI: `0.19 s` TE · `3.31 s` (16-step) | **4.75× faster TE** · **1.70× faster gen** |
| **FLUX.3 [klein] (Multi-Ref Edit)** | `1248×832`, 1 ref / 2 refs (INT8) | RTX 4080 SUPER (16 GB) | **4.25 s** / **6.86 s** *(3.97 / 5.68 s w/ refresh 4)* | ComfyUI: `6.63 s` / `11.77 s` | **1.56× / 1.72× faster** |
| **Z-Image Turbo (Image)** | `1024×1024`, 8 steps | RTX 4060 Laptop (8 GB) | **9.0–9.5 s** warm | — | `10.8 s` warm start on 16 GB |
| **Krea 2 Turbo (Image)** | `1024×1024`, 8 steps (SVDQuant W4A4) | RTX 4060 Laptop (8 GB) | **15–17 s** warm | — | Shares `Qwen3-VL-4B` TE with FLUX.3 |
| **Ming-Image 0.2 Design** | `1024×1024`, 12 steps, exact text + alpha | 8 GB+ NVIDIA GPU | **3 s** TE cold start (INT4/INT8 layer streaming) | — | See [`Ming-Image-0.2-Design-Text-Vok`](https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok) |

---

## ⚡ Quick Start: Serve This Text Encoder & Run Image/Video Models

### 1. Install `vok` (Linux, macOS & Windows)

```sh
# Linux x64 & macOS
curl -fsSL https://vok.sh/install | sh -s -- --profile ai

# Windows (PowerShell)
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
```

### 2. Download This Pre-Converted Encoder & Serve It Shared

One shared encoder serves both **`h3`** (video) and **`h3-image`** (image/editing) over OpenAI-compatible `POST /v1/embeddings`, with SHA-256 reference-image vision embedding caching in host RAM:

```sh
# Download the 14.96 GB pre-converted Apache-2.0 encoder (skips 66 GB BF16 download & conversion)
hf download vok-sh/Qwen3-VL-32B-L50-Vok-Q4 --local-dir ./qwen3-vl-32b-l50

# Serve as a shared multimodal conditioning server on port 8091
vok serve --text h3=./qwen3-vl-32b-l50 --text h3-image=./qwen3-vl-32b-l50 --port 8091
```

### 3. Run Image & Video Models with Vok

*(Downstream diffusion model weights are fetched separately from their official upstream repositories under their respective upstream licenses and territorial terms.)*

```sh
# Video generation (H3, using the shared encoder above — eligible territories per upstream H3 license)
vok video --model h3 --encoder 127.0.0.1:8091 --size 832x480 "A cinematic drone shot over misty coastal cliffs at sunrise"

# Multi-reference image generation & editing (H3-Image, up to 16 reference pictures)
vok image --model h3-image --encoder 127.0.0.1:8091 --ref subject.png "Studio portrait in warm rim lighting"

# Other native Vok image & video pipelines (one command, zero Python):
vok image --model z-image-turbo --size 1024x1024 "Minimalist architectural concrete house at dusk"
vok image --model ming-image-0.2-design --size 1024x1024 "A Swiss typography poster saying VOK 2026"
vok video --model ltx2-5-distilled --size 832x480 "Ocean waves crashing in slow motion with ambient sound"
```

---

## 🔒 Open Source, `giz.ai` & Privacy

- **Open-source toolchain (`Apache-2.0`)**: Language, compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok).
- **Open source**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0) and power [`giz.ai`](https://giz.ai) in production across LLMs, image, video, audio, 3D, and OCR ([`vok.sh/inference`](https://vok.sh/inference)).
- **Zero Telemetry & Zero Phone-Home**: `vok serve`, `vok image`, and `vok video` transmit nothing to `giz.ai`, `vok.sh`, or any third party.
- **Zero Login Required**: Local inference works completely offline once weights are downloaded. Verify via `strace -f -e trace=connect vok serve --text h3=./qwen3-vl-32b-l50` (**0 external `connect()` syscalls**).
- **Signed & Content-Addressed**: Live manifests and SHA-256 digests are published at [`https://vok.sh/api/releases`](https://vok.sh/api/releases) and [`https://vok.sh/packages`](https://vok.sh/packages).

---

## 💻 Supported OS, CPU & GPU Matrix

Legend: **✓ Verified** (benchmarked on real hardware) · **△ Implemented / Untested or Partial** (code path shipped, untested on physical hardware or small-model smoke-tested only) · **— Not supported yet**. Hit an issue on **△**? Report your `vok doctor` output at [`github.com/vok-sh/vok/issues`](https://github.com/vok-sh/vok/issues) and we'll fix it fast.

| OS / Platform | Status | Notes |
| --- | :---: | --- |
| **Linux x86-64** (Ubuntu 18.04+ / Debian 10+ / RHEL 8+, `glibc 2.27+`) | **✓** | Primary tested platform (CUDA, ROCm/HIP, CPU). Zero Python or CUDA toolkit needed. |
| **Linux x86-64 (Alpine / `musl`)** | **✓ / —** | Static `vok` toolchain, compiler, and CPU inference run natively. Vendor GPU drivers (`libcuda` / `libamdhip64`) require glibc, so musl falls back to CPU. |
| **Windows x64** (Preview) | **△** | CLI/CPU verified in Windows 11 VM; `nvcuda.dll`/`nvml.dll` and `amdhip64.dll` (requires AMD HIP SDK) loaders shipped, **untested on physical Windows GPUs**. |
| **macOS Apple Silicon (`arm64`)** | **△** | Metal smoke-tested on small LLMs; **multimodal diffusion/encoder pipelines not yet benchmarked**. |
| **macOS Intel (`x86_64`)** | **△** | CLI & CPU fallback (`Metal` compute kernels target Apple Silicon); **inference unbenchmarked**. |
| **Linux ARM64 / Windows ARM64** | **—** | No published release binaries yet. |

**GPU Backends (`✓` / `△` / `—`):**
- **✓ Verified**: NVIDIA Blackwell (`RTX 5090`, serving in production on [`giz.ai`](https://giz.ai)) and NVIDIA Ada (`RTX 4090`, `RTX 4080 SUPER`, `RTX 4070 Ti SUPER`, `RTX 4060 Laptop`).
- **△ Shipped, untested / partial for image & video encoders**: Hopper/Ampere (`sm_90`/`80`/`86`), Turing (`sm_75`), AMD RDNA 3/3.5 (`gfx11xx`), RDNA 4 (`gfx12xx`), CDNA (`gfx90a`+), RDNA 2, Windows CUDA/HIP, Apple Metal, multi-GPU, CPU fallback.
- **— Not supported**: Intel Arc, Vulkan, SYCL, WebGPU.

---

## 💬 Community, Security & Feedback

We welcome independent benchmarks, interoperability implementations, technical feedback, and security reports.

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Qwen3-VL-32B-L50-Vok-Q4/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Total footprint: **14.96 GB** (`14,962,978,463` bytes; full digests in [`SHA256SUMS.txt`](SHA256SUMS.txt)).

| File | Size | Purpose | SHA-256 (prefix) |
| --- | ---: | --- | --- |
| `model.safetensors` | 14.60 GB | Layers 0–49 of Qwen3-VL-32B (`k4`/`k6` Vok) | `9131e28d5f5d2181` |
| `visual.safetensors` | 356.3 MB | Native Qwen3-VL vision encoder | `a76f051b2aa60a03` |
| `tokenizer.json` + configs | 7.04 MB | Upstream Qwen3-VL tokenizer & config | see `SHA256SUMS.txt` |
| `LICENSE` | 11.4 KB | Apache License 2.0 | `cfc7749b96f63bd3` |

---

## Licensing, Attribution & Independence

- **Model weights (`Apache-2.0`)**: Freely downloadable derivative weights of `Qwen/Qwen3-VL-32B-Instruct` with no additional Vok runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under Apache-2.0. This repository contains **only** the Apache-2.0 Qwen3-VL-32B text/vision encoder weights and includes no third-party video/image diffusion model weights.
  - **Base model**: [`Qwen/Qwen3-VL-32B-Instruct`](https://huggingface.co/Qwen/Qwen3-VL-32B-Instruct), Copyright 2026 Alibaba Cloud.
  - **Modifications by Giz Inc.**: 50-layer conditioning truncation, `k4`/`k6` quantization, and packaging.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` / `@vok/ai-media` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); inference plugins are open source, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with Alibaba Cloud, Qwen, MiniMax, Lightricks, Black Forest Labs, inclusionAI, or NVIDIA.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{qwen3-vl-32b-l50-vok-q4,
  title        = {Qwen3-VL-32B-L50-Vok-Q4: Pre-Converted Multimodal Conditioning Encoder},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Qwen3-VL-32B-L50-Vok-Q4}},
  note         = {Converted from Qwen/Qwen3-VL-32B-Instruct (Apache-2.0)}
}
```
