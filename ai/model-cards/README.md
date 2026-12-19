# Hugging Face Model Cards (`huggingface.co/vok-sh`)

Canonical `README.md` sources for every published repository under [`huggingface.co/vok-sh`](https://huggingface.co/vok-sh), kept in sync with [vok.sh/inference](https://vok.sh/inference).

## Names: Vok packages

A model's weights in the [Vok weights format](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format)
live in one repository (no duplicate repos per format): new models use `vok-sh/MODEL-Vok`, while
existing repositories keep their current Hugging Face names (`vok-sh/MODEL-Vok-*`) with `quant_method: gizstack`
and format branches so `vok 0.2.4` and earlier keep working until a later rename.

- **One branch a format.** A branch is named for the format of its linears: `fp4`, `fp8`, `cb4`, `cb8`, `q4_k`
  ([Weight formats](https://vok.sh/docs/platform/llm-formats#weight-formats)). `main` holds the format to start
  with; its branch of the same name holds it too. `vok serve vok-sh/REPO:FORMAT` runs a branch.
- **Named for Vok, never for NVFP4 or FP8.** A package keeps those formats' values in Vok's own layout. Other runtimes
  do not read it, and its `config.json` says so (`quantization_config.quant_method: gizstack`).
- **One card a repository**, its branches in one table. The card here is the `README.md` of `main` and of every branch.
- **Not in this format:** the Ming-Image text encoder packages keep their family's own layout and names.

## Qwen4 branch checksums

Package each branch from the private checkout before publishing. The release command reads one public Hub revision,
reviews the card and requires its payload to match the checked-in manifest. If the payload has changed, review the
printed digests, update the branch manifest and repeat. The `main` branch must match `fp4`. Use a new output
directory each time. Only the staged `README.md` and `SHA256SUMS.txt` go to that branch. These commands upload nothing.

```sh
name=Qwen4-35B-A3B-Vok-NV4
./vok tools/stack/release.vok model-card "$name" main build/qwen4/main
./vok tools/stack/release.vok model-card "$name" fp4 build/qwen4/fp4
./vok tools/stack/release.vok model-card "$name" fp8 build/qwen4/fp8
```

The Hub supplies SHA-256 for LFS objects. The tool hashes the other files at the same commit. A full independent
check requires `sha256sum -c SHA256SUMS.txt` in a materialized checkout of that revision.

## Shared Policy & Hardware Support Contract

All cards follow the same disclosure and support rules.

- **Open-source toolchain (`Apache-2.0`)**: Language, compiler, runtime, GPU kernel IR (`VokHW`), and `vok` CLI live at [github.com/vok-sh/vok](https://github.com/vok-sh/vok).
- **Open source inference plugins**: `@vok/llm` and `@vok/ai-media` are open source (Apache-2.0), zero telemetry, zero login, verifiable 100% offline (`--network=none` / `strace -f -e trace=connect`).
- **Production provenance**: Powers [`giz.ai`](https://giz.ai) in production across LLMs, image, video, audio/music/speech, 3D/motion, and OCR (`https://vok.sh/inference`).
- **Platform & GPU Matrix**: Uses `✓` (verified on physical hardware), `△` (shipped/implemented, untested on physical hardware or partial — never `X` for untested), and `—` (unsupported), noting Alpine/musl static toolchain support vs glibc-dependent GPU vendor drivers, with `github.com/vok-sh/vok/issues` (`vok doctor`) reporting for `△` targets.

## Repositories

| Model Card | Repository | Focus |
| --- | --- | --- |
| [Muse-Glimmer-1.5-30B-Vok.md](Muse-Glimmer-1.5-30B-Vok.md) | [`vok-sh/Muse-Glimmer-1.5-30B-Vok`](https://huggingface.co/vok-sh/Muse-Glimmer-1.5-30B-Vok) | Text decoder with FP4 linears, FP8 output head and DFlash-2 assistant. Tested on one RTX 5090. |
| [Qwen4-35B-A3B-Vok-NV4.md](Qwen4-35B-A3B-Vok-NV4.md) | [`vok-sh/Qwen4-35B-A3B-Vok-NV4`](https://huggingface.co/vok-sh/Qwen4-35B-A3B-Vok-NV4) | Flagship MoE LLM: `fp4` (`main`, 8–32 GB GPUs and up) and `fp8` (48–96 GB GPUs) |
| [Qwen3.8-Flash-Next-Vok.md](Qwen3.8-Flash-Next-Vok.md) | [`vok-sh/Qwen3.8-Flash-Next-Vok`](https://huggingface.co/vok-sh/Qwen3.8-Flash-Next-Vok) | 125B-A6B + 51B N-Gram MoE (single 32 GB RTX 5090 tiered VRAM + RAM) |
| [Qwen3.8-27B-Vok-NV4.md](Qwen3.8-27B-Vok-NV4.md) | [`vok-sh/Qwen3.8-27B-Vok-NV4`](https://huggingface.co/vok-sh/Qwen3.8-27B-Vok-NV4) | Dense 27B W4A4 + NVFP4 KV (`742K` ctx) + DFlash 2 |
| [Inkling-2-Mini-Vok-Q4.md](Inkling-2-Mini-Vok-Q4.md) | [`vok-sh/Inkling-2-Mini-Vok-Q4`](https://huggingface.co/vok-sh/Inkling-2-Mini-Vok-Q4) | Looped MoE (26.4B/3.4B active) + DFlash 2 |
| [Qwen3.5-9B-Vok-Q4.md](Qwen3.5-9B-Vok-Q4.md) | [`vok-sh/Qwen3.5-9B-Vok-Q4`](https://huggingface.co/vok-sh/Qwen3.5-9B-Vok-Q4) | 9B Hybrid DeltaNet + Vision + MTP (`8 GB+` GPU) |
| [Ornith-1.5-9B-Vok-Q4.md](Ornith-1.5-9B-Vok-Q4.md) | [`vok-sh/Ornith-1.5-9B-Vok-Q4`](https://huggingface.co/vok-sh/Ornith-1.5-9B-Vok-Q4) | 9B Coding-Agent Model for `8 GB` GPUs |
| [Qwen3-VL-32B-L50-Vok-Q4.md](Qwen3-VL-32B-L50-Vok-Q4.md) | [`vok-sh/Qwen3-VL-32B-L50-Vok-Q4`](https://huggingface.co/vok-sh/Qwen3-VL-32B-L50-Vok-Q4) | Shared 50-layer Encoder for MiniMax H3 & H3-Image |
| [Qwen3-VL-4B-L35-Vok-Q8.md](Qwen3-VL-4B-L35-Vok-Q8.md) | [`vok-sh/Qwen3-VL-4B-L35-Vok-Q8`](https://huggingface.co/vok-sh/Qwen3-VL-4B-L35-Vok-Q8) | Shared 35-layer Encoder for FLUX.3 [klein] & Krea 2 |
| [Ming-Image-0.2-Design-Text-Vok.md](Ming-Image-0.2-Design-Text-Vok.md) | [`vok-sh/Ming-Image-0.2-Design-Text-Vok`](https://huggingface.co/vok-sh/Ming-Image-0.2-Design-Text-Vok) | Streaming Encoder for Ming-Image 0.2 Design (`int4` on `main`, `int8` branch) |
