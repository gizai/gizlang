---
language:
- en
- zh
- ko
- ja
- multilingual
license: apache-2.0
license_link: LICENSE
base_model: Qwen/Qwen3-VL-4B-Instruct
base_model_relation: quantized
pipeline_tag: feature-extraction
tags:
- qwen3-vl
- text-encoder
- multimodal
- image-generation
- image-editing
- flux3
- krea2
- q8
- hadamard
- vok
---

# ⚡ Qwen3-VL-4B-L35-Vok-Q8 — Shared Multimodal Text Encoder for FLUX.3 [klein] & Krea 2 Turbo

> **[Vok](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format) package** · formats as branches: [`cb8`](https://huggingface.co/vok-sh/Qwen3-VL-4B-L35-Vok-Q8/tree/cb8) (`main`) · `hf download vok-sh/Qwen3-VL-4B-L35-Vok-Q8` downloads `main`; `--revision FORMAT` a branch. Not a standard NVFP4/FP8/GGUF checkpoint: vLLM, Transformers and llama.cpp do not load it.

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engines `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero ComfyUI, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **`5.20 GB`** **Apache-2.0** Vok package of [`Qwen/Qwen3-VL-4B-Instruct`](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) (first 35 transformer layers in 8-bit codebook format + `831 MB` vision tower — **zero conversion on download**). One single loaded folder powers **both `FLUX.3 [klein]`** (32 layers, **4.75× faster text encoding than ComfyUI**: `0.04 s` vs. `0.19 s`) and **`Krea 2 Turbo`** (35 layers + reference-image vision tower).

---

## 🔥 Headline: Vok Native Image & Video Benchmarks (No Python / No PyTorch)

Direct matched comparison on the same **NVIDIA RTX 4080 SUPER (16 GB)** using the same upstream checkpoints (`FLUX.3 [klein]`, `bench/results/ai/diffusion.json`), plus 8 GB / 16 GB consumer GPU measurements across Vok's full multimodal stack:

| Model | Workload | Hardware | **⚡ Vok (`@vok/llm`)** | Baseline (Same GPU) | Speedup / Notes |
| --- | --- | --- | ---: | ---: | --- |
| **FLUX.3 [klein] — Text Encoding** | `Qwen3-VL-4B` Q8 (Vok) | RTX 4080 SUPER (16 GB) | **0.04 s** | ComfyUI: `0.19 s` | **4.75× faster** |
| **FLUX.3 [klein] — Image Gen** | `1024×1024`, 16 steps (step cache 0.3 / INT4 / full) | RTX 4080 SUPER (16 GB) | **1.95 s** (cache) · **2.33 s** (INT4) · **3.29 s** (full) | ComfyUI: `3.31 s` (16-step) | **1.70× faster** (`0.226 s` vs `0.30 s` VAE) |
| **FLUX.3 [klein] — Multi-Ref Edit** | `1248×832`, 1 ref / 2 refs (INT8) | RTX 4080 SUPER (16 GB) | **4.25 s** / **6.86 s** *(3.97 / 5.68 s w/ refresh 4)* | ComfyUI: `6.63 s` / `11.77 s` | **1.56× / 1.72× faster** |
| **FLUX.3 [klein] (8 GB GPU)** | `1024×1024` automatic VRAM/RAM streaming | RTX 4060 Laptop (8 GB) | **8.2–10.2 s** warm | — | Zero OOM, no `--lowvram` flag |
| **Krea 2 Turbo (Image & Edit)** | `1024×1024`, 8 steps (SVDQuant W4A4 + Qwen3-VL-4B) | RTX 4060 Laptop (8 GB) | **15–17 s** warm | — | Shares this exact 5.20 GB encoder folder with FLUX.3 |
| **Z-Image Turbo (Image)** | `1024×1024`, 8 steps | RTX 4060 Laptop (8 GB) | **9.0–9.5 s** warm | — | `10.8 s` warm start on 16 GB |
| **Ming-Image 0.2 Design** | `1024×1024`, 12 steps, exact text + alpha | 8 GB+ NVIDIA GPU | **3 s** TE cold start (INT4/INT8 streaming) | — | See [`Ming-Image-0.2-Design-Text-Vok`](https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok) |
| **MiniMax-H3 (Video + Audio)** | `832×480`, 124 frames, 6 steps (W4A8 + LoRA) | RTX 4070 Ti SUPER (16 GB) | **31.5 s** *(4.29 s/pass, 5.73 s VAE)* | WanGP: `85 s` *(10.8 s/pass, ~13 s VAE)* | **2.70× faster** (`113.7 s` on 8 GB RTX 4060) |
| **FastH3 Omni (Ref2VA)** | `832×480`, 107 frames, 1 ref image (8 passes) | RTX 4090 / RTX 4070 Ti SUPER | **18.9 s** / **29.3 s** | — | Native 8-pass distilled audio+video |
| **LTX-2.5 Distilled (Video)** | `832×480`, 97 frames | RTX 4070 Ti SUPER (16 GB) / RTX 4060 (8 GB) | **16.9–17.3 s** / **43–47 s** | — | Automatic 8 GB VRAM block streaming |

---

## ⚡ Quick Start: Serve One Encoder for Both FLUX.3 & Krea 2

### 1. Install `vok` (Linux, macOS & Windows)

```sh
# Linux x64 & macOS
curl -fsSL https://vok.sh/install | sh -s -- --profile ai

# Windows (PowerShell)
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
```

### 2. Download This Pre-Converted Encoder & Serve It Shared

One `vok serve` instance loads `Qwen3-VL-4B-L35-Vok-Q8` **once in memory** and serves both `flux3-klein` and `krea2-turbo` over OpenAI-compatible `POST /v1/embeddings` (with SHA-256 reference-image vision embedding caching):

```sh
# Download the 5.20 GB pre-converted Apache-2.0 encoder
hf download vok-sh/Qwen3-VL-4B-L35-Vok-Q8 --local-dir ./qwen3-vl-4b-l35

# Serve one shared encoder for both FLUX.3 [klein] and Krea 2 Turbo
vok serve --text flux3-klein=./qwen3-vl-4b-l35 --text krea2-turbo=./qwen3-vl-4b-l35 --port 8091
```

### 3. Run Image & Video Models with Vok

*(Downstream diffusion model weights are fetched separately from their official upstream repositories under their respective licenses; gated models such as FLUX.3 require accepting upstream terms and setting `HF_TOKEN`.)*

```sh
# Krea 2 Turbo (text-to-image, edit, character-sheet, inpaint, outpaint)
vok image --model krea2-turbo --encoder 127.0.0.1:8091 --size 1024x1024 "Editorial studio portrait in soft window light"

# FLUX.3 [klein] (text-to-image & multi-reference editing)
vok image --model flux3-klein --encoder 127.0.0.1:8091 --size 1024x1024 "Brutalist library interior at golden hour"
vok image --model flux3-klein --encoder 127.0.0.1:8091 --ref subject.png "Change background to snowy Tokyo street at night"

# Other native Vok image & video pipelines (one command, zero Python):
vok image --model z-image-turbo --size 1024x1024 "Minimalist ceramic vase on raw oak table"
vok image --model ming-image-0.2-design --size 1024x1024 "Typography poster reading 'VOK' on transparent background"
vok video --model ltx2-5-distilled --size 832x480 "Slow aerial glide over volcanic black sand beach"
```

---

## 🔒 Open Source, `giz.ai` & Privacy

- **Open-source toolchain (`Apache-2.0`)**: Language, compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok).
- **Open source**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0) and power [`giz.ai`](https://giz.ai) in production across LLMs, image, video, audio, 3D, and OCR ([`vok.sh/inference`](https://vok.sh/inference)).
- **Zero Telemetry & Zero Phone-Home**: `vok serve`, `vok image`, and `vok video` transmit nothing to `giz.ai`, `vok.sh`, or any third party.
- **Zero Login Required**: Local inference runs completely offline once weights are fetched. Verify via `strace -f -e trace=connect vok serve --text krea2-turbo=./qwen3-vl-4b-l35` (**0 external `connect()` syscalls**).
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

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Qwen3-VL-4B-L35-Vok-Q8/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Total footprint: **5.20 GB** (`5,201,958,595` bytes; full digests in [`SHA256SUMS.txt`](SHA256SUMS.txt)).

| File | Size | Purpose | SHA-256 (prefix) |
| --- | ---: | --- | --- |
| `model.safetensors` | 4.37 GB | Layers 0–34 of Qwen3-VL-4B (`q8`, Vok) | `632f724bdded12d8` |
| `visual.safetensors` | 830.7 MB | Native Qwen3-VL vision encoder | `768b0ea943406adc` |
| `tokenizer.json` + configs | 4.77 MB | Upstream Qwen3-VL tokenizer & configs | see `SHA256SUMS.txt` |
| `LICENSE` | 11.4 KB | Apache License 2.0 | `cfc7749b96f63bd3` |

---

## Licensing, Attribution & Independence

- **Model weights (`Apache-2.0`)**: Freely downloadable derivative weights of `Qwen/Qwen3-VL-4B-Instruct` with no additional Vok runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under Apache-2.0. This repository contains **only** the Apache-2.0 Qwen3-VL-4B text/vision encoder weights and includes no third-party image/video diffusion model weights.
  - **Base model**: [`Qwen/Qwen3-VL-4B-Instruct`](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct), Copyright 2026 Alibaba Cloud.
  - **Modifications by Giz Inc.**: 35-layer conditioning truncation, 8-bit codebook quantization, and packaging.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` / `@vok/ai-media` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); inference plugins are open source, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with Alibaba Cloud, Qwen, Black Forest Labs, Krea, inclusionAI, MiniMax, Lightricks, or NVIDIA.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{qwen3-vl-4b-l35-vok-q8,
  title        = {Qwen3-VL-4B-L35-Vok-Q8: Shared Multimodal Conditioning Encoder for FLUX.3 and Krea 2},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Qwen3-VL-4B-L35-Vok-Q8}},
  note         = {Converted from Qwen/Qwen3-VL-4B-Instruct (Apache-2.0)}
}
```
