---
language:
- en
- zh
- ko
- ja
- multilingual
license: mit
license_link: LICENSE
base_model: inclusionAI/Ming-Image-0.2-Design
base_model_relation: quantized
pipeline_tag: feature-extraction
tags:
- ming-image
- text-encoder
- multimodal
- image-generation
- image-editing
- int4
- int8
- mit
- vok
---

# ⚡ Ming-Image-0.2-Design-Text-Vok — Pre-Converted Streaming Text & Vision Encoder

> **Branches:** [`int4`](https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok/tree/int4) (`main`, **11.58 GB**, streams cleanly on 8 GB+ GPUs) · [`int8`](https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok/tree/int8) (**19.23 GB**, higher-precision INT8 routed experts for 16–24 GB+ hosts).

**Runs on Vok, the same production stack behind [`giz.ai`](https://giz.ai). Its inference engines `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0); the compiler, runtime, GPU kernel IR and CLI are open source at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok). Zero Python, zero PyTorch, zero ComfyUI, zero CUDA toolkit, zero telemetry, zero login.**

> Pre-converted **MIT-licensed** per-layer streaming multimodal encoder for [`inclusionAI/Ming-Image-0.2-Design`](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design) (BailingMoE routed-expert quantized layers + connector + `1.4 GB` Qwen2.5-VL vision tower — **up to 3.4× smaller** than the `~39 GB` upstream encoder folders). Skips the `33 GB` raw MLLM/connector/MLP download and GPU conversion step completely, starts in **`~3 s`**, and streams layer-by-layer so **Ming-Image 0.2 Design runs even on an 8 GB consumer GPU**.

---

## 🔥 Headline: Branches & Sizes

[`inclusionAI/Ming-Image-0.2-Design`](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design) generates posters, layouts, and up to 4-reference image edits with exact typography and native alpha transparency in 12 steps — but its upstream multimodal text encoder (`mllm/`, `connector/`, `mlp/`) weighs `~33–39 GB` in BF16.

| Package / Branch | License | Size on Disk | Startup / Memory Advantage |
| --- | --- | ---: | --- |
| **Upstream `inclusionAI/Ming-Image-0.2-Design` (`mllm`+`connector`+`mlp`)** | MIT | ~33–39 GB | Requires full raw download + GPU conversion on first run |
| **⚡ `int4` (`main`, default)** | **MIT** | **11.58 GB** *(50 pre-split layer files + `vision.safetensors`)* | **Zero conversion**, `~3 s` cold encoder startup via page-locked read-ahead, streams cleanly on **8 GB VRAM** |
| **⚡ `int8` (`--revision int8`)** | **MIT** | **19.23 GB** *(50 pre-split layer files + `vision.safetensors`)* | **Zero conversion**, `~3 s` cold encoder startup, near-lossless INT8 routed experts for **16–24 GB+ hosts** |

### Vok Native Image & Video Benchmarks (No Python / No PyTorch)

| Model | Workload | Hardware | **⚡ Vok (`@vok/ai-media`)** | Baseline (Same GPU) | Speedup / Notes |
| --- | --- | --- | ---: | ---: | --- |
| **Ming-Image 0.2 Design** | `1024×1024`, 12 steps, exact text + alpha + up to 4 ref edits | 8 GB+ NVIDIA GPU | **3 s** TE cold start (INT4/INT8 layer streaming) | — | Vision embeddings cached by SHA-256 across edits |
| **FLUX.3 [klein] (Image)** | `1024×1024`, 16 steps (TE / step cache 0.3 / INT4) | RTX 4080 SUPER (16 GB) | **0.04 s** TE · **1.95 s** (cache) · **2.33 s** (INT4) | ComfyUI: `0.19 s` TE · `3.31 s` | **4.75× faster TE** · **1.70× faster gen** |
| **FLUX.3 [klein] (Edit)** | `1248×832`, 1 ref / 2 refs (INT8) | RTX 4080 SUPER (16 GB) | **4.25 s** / **6.86 s** *(3.97 / 5.68 s w/ refresh 4)* | ComfyUI: `6.63 s` / `11.77 s` | **1.56× / 1.72× faster** |
| **Z-Image Turbo (Image)** | `1024×1024`, 8 steps | RTX 4060 Laptop (8 GB) | **9.0–9.5 s** warm | — | `10.8 s` warm start on 16 GB |
| **Krea 2 Turbo (Image)** | `1024×1024`, 8 steps (SVDQuant W4A4) | RTX 4060 Laptop (8 GB) | **15–17 s** warm | — | Multi-workflow edit/inpaint/outpaint |
| **MiniMax-H3 (Video + Audio)** | `832×480`, 124 frames, 6 steps (W4A8 + LoRA) | RTX 4070 Ti SUPER (16 GB) | **31.5 s** *(4.29 s/pass, 5.73 s VAE)* | WanGP: `85 s` *(10.8 s/pass, ~13 s VAE)* | **2.70× faster** (`113.7 s` on 8 GB RTX 4060) |
| **FastH3 Omni (Ref2VA)** | `832×480`, 107 frames, 1 ref image (8 passes) | RTX 4090 / RTX 4070 Ti SUPER | **18.9 s** / **29.3 s** | — | Native 8-pass distilled audio+video |
| **LTX-2.5 Distilled (Video)** | `832×480`, 97 frames | RTX 4070 Ti SUPER (16 GB) / RTX 4060 (8 GB) | **16.9–17.3 s** / **43–47 s** | — | Automatic 8 GB VRAM block streaming |

---

## ⚡ Quick Start: Serve This Encoder & Run Ming-Image 0.2 Design

### 1. Install `vok` (Linux, macOS & Windows)

```sh
# Linux x64 & macOS
curl -fsSL https://vok.sh/install | sh -s -- --profile ai

# Windows (PowerShell)
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
```

### 2. Download This Pre-Converted Encoder & Serve It Shared

```sh
# INT4 (default main branch, 11.58 GB — 8 GB+ GPUs)
hf download vok-sh/Ming-Image-0.2-Design-Text-Vok --local-dir ./ming-te-int4
vok serve --text ming-image-0.2-design=./ming-te-int4 --port 8091

# Or INT8 (int8 branch, 19.23 GB — higher precision on 16–24 GB+ hosts)
hf download vok-sh/Ming-Image-0.2-Design-Text-Vok --revision int8 --local-dir ./ming-te-int8
vok serve --text ming-image-0.2-design=./ming-te-int8 --port 8091
```

### 3. Generate & Edit Images with Vok (Zero Python / Zero ComfyUI)

```sh
# Text-to-image poster with exact typography & native transparent alpha background
vok image --model ming-image-0.2-design --encoder 127.0.0.1:8091 --size 1024x1024 \
  "A clean Swiss poster with bold black text 'VOK 2026' on transparent background"

# Multi-reference image editing (up to 4 --ref images, preserves 1st reference aspect ratio)
vok image --model ming-image-0.2-design --encoder 127.0.0.1:8091 --ref product.png --ref palette.png \
  "Place the product on a minimalist stone podium matching the color palette, add label 'EDITION 01'"

# Other native Vok image & video pipelines:
vok image --model z-image-turbo --size 1024x1024 "Sunlit Kyoto wooden tea house in autumn"
vok video --model ltx2-5-distilled --size 832x480 "Slow tracking shot through a neon-lit rainy alley"
```

---

## 🔒 Open Source, `giz.ai` & Privacy

- **Open-source toolchain (`Apache-2.0`)**: Language, compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok).
- **Open source**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0) and power [`giz.ai`](https://giz.ai) in production across LLMs, image, video, audio, 3D, and OCR ([`vok.sh/inference`](https://vok.sh/inference)).
- **Zero Telemetry & Zero Phone-Home**: `vok serve`, `vok image`, and `vok video` transmit nothing to `giz.ai`, `vok.sh`, or any third party.
- **Zero Login Required**: Local inference runs completely offline once weights are fetched. Verify via `strace -f -e trace=connect vok serve --text ming-image-0.2-design=./ming-te-int4` (**0 external `connect()` syscalls**).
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

- **Benchmarks, questions, and bug reports**: Open a thread in the **[Hugging Face Community tab](https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok/discussions)**.
- **Security reports & private inquiries**: Contact **[support@giz.ai](mailto:support@giz.ai)**.

---

## Appendix: Package Contents, Checksums & Integrity

Full per-file SHA-256 digests live in [`SHA256SUMS.txt`](SHA256SUMS.txt) on each branch (`int4` / `main`: **11.58 GB** across 52 verified files; `int8`: **19.23 GB**).

| Component | Files | Purpose |
| --- | --- | --- |
| `model-00.safetensors` .. `model-19.safetensors` | 20 files | INT4 (`main`/`int4`) or INT8 (`int8`) routed-expert BailingMoE layers |
| `connector-00.safetensors` .. `connector-27.safetensors` | 28 files | Pre-converted multimodal connector blocks |
| `vision.safetensors` | 1.4 GB | Native Qwen2.5-VL vision encoder (`e4b97cc36cafb91b`) |
| `ends.safetensors` + `tokenizer.json` | 2 files | Embeddings, final heads, and tokenizer |
| `LICENSE` | 1.1 KB | Exact upstream MIT License (`b772c54f1f150a68`) |

---

## Licensing, Attribution & Independence

- **Model weights (`MIT`)**: Freely downloadable derivative weights of `inclusionAI/Ming-Image-0.2-Design` with no additional runtime restrictions (see [`LICENSE`](LICENSE)); users remain free to use, modify, and redistribute under the MIT License.
  - **Base model**: [`inclusionAI/Ming-Image-0.2-Design`](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design), Copyright 2026 inclusionAI (Ant Group).
  - **Modifications by Giz Inc.**: Per-layer INT4/INT8 routed-expert quantization, connector/vision packaging for streaming execution, and checksum manifest.
- **Toolchain (`Apache-2.0`) & Inference Engine (`@vok/llm` / `@vok/ai-media` open source)**: Language, compiler, runtime, kernel IR (`VokHW`), and CLI live at [`github.com/vok-sh/vok`](https://github.com/vok-sh/vok); inference plugins are open source, with no account required.
- **Independence**: Independent derivative release; does not imply endorsement, certification, or affiliation with inclusionAI, Ant Group, Alibaba Cloud, MiniMax, Lightricks, Black Forest Labs, or NVIDIA.
- **Benchmark transparency**: Unless stated otherwise, benchmarks are measured by Giz Inc., not independently certified, and apply only to the specified hardware, software versions, quantization, prompts, and workloads.

```bibtex
@misc{ming-image-0.2-design-text-vok,
  title        = {Ming-Image-0.2-Design-Text-Vok: Pre-Converted Streaming Multimodal Encoder (INT4 and INT8)},
  author       = {Giz Inc.},
  year         = {2026},
  howpublished = {\url{https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok}},
  note         = {Converted from inclusionAI/Ming-Image-0.2-Design (MIT)}
}
```
