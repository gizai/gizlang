---
license: mit
base_model: deepseek-ai/DeepSeek-V4.1-Flash-1214
base_model_relation: quantized
pipeline_tag: text-generation
tags:
- vok
- deepseek
- mixture-of-experts
- quantized
- text-generation
---

# DeepSeek-V4.1-Flash-1214 for Vok

This is a **text-only, mixed-precision** conversion of [DeepSeek-V4.1-Flash-1214](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214) for the Vok inference engine. It keeps all 384 routed experts per layer. The routed expert weights use 2 bits, selected other weights use FP4, and the output head uses FP8. The vision encoder is omitted.

On one RTX 5090 with 32 GB of VRAM **and 249 GiB of system RAM**, a warm server returned the first chat token in **753 ms** and generated the rest at **46.5 tokens/s**. [View the chat run](https://bench.vok.sh/runs/run-01a275195e36d61c80fd).

## Before you download

| Requirement | Details |
|---|---|
| Runtime | **Vok CLI 0.3.6 or later** with the matching Vok inference engine. The standard Transformers, vLLM and llama.cpp loaders cannot read these weights directly. |
| Memory | The engine uses both GPU and system memory. The minimum system RAM requirement has not been measured. |
| Storage | Allow 356.9 GB for the full package, plus temporary space. Use a fast SSD. |

The `main` and [`fp4`](https://huggingface.co/vok-sh/DeepSeek-V4.1-Flash-1214-Vok/tree/fp4) branches contain the same weights. Download only one. The branch name refers to the [Vok format](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format). Precision varies by tensor.

Both top-level `.safetensors` files are required. They total **352.9 GB** (150.1 GB and 202.8 GB). The optional draft weights add 4.0 GB for speculative decoding. See the [file list](https://huggingface.co/vok-sh/DeepSeek-V4.1-Flash-1214-Vok/tree/main) for individual sizes.

The repository also includes the tokenizer, chat template and configuration files. To verify a complete download, run `sha256sum -c SHA256SUMS.txt` in the model directory.

## Install or upgrade Vok

### New installation

On Linux or macOS, install the CLI and AI components in a terminal.

```sh
curl -fsSL https://vok.sh/install | sh -s -- --profile ai
```

On Windows, use PowerShell.

```powershell
$env:VOK_INSTALL_PROFILE = 'ai'
$env:VOK_INSTALL_PROFILE='ai'; irm https://vok.sh/install.ps1 | iex
```

Open a new terminal and skip to the version check below. See the [installation guide](https://vok.sh/download) for other installation methods.

### Existing installation

Stop the running model server with `Ctrl+C`. Update the CLI and installed components.

```sh
vok upgrade
vok component upgrade --yes
```

### Check the version and start the server

```sh
vok --version
```

Confirm that the version is **0.3.6 or later** before downloading the model. Releases roll out separately by platform. If the [release catalog](https://vok.sh/api/releases) still lists an earlier version for your system, wait for the update before continuing.

For one interactive session, run the following command.

```sh
vok serve vok-sh/DeepSeek-V4.1-Flash-1214-Vok --context 16384 --slots 1 --rows 1024 --kv 8 --no-vision --drafts 0
```

Connect your OpenAI-compatible client to the address printed at startup. Leave speculative decoding off for the tested configuration. With up to four draft tokens, [chat throughput fell to 32.5 tokens/s](https://bench.vok.sh/runs/run-01a275149e1faba9788d).

## Performance on one RTX 5090

The following [VokBench results](https://bench.vok.sh/models/deepseek-v4.1-flash-1214) are self-reported. We used a source build of the engine and a local copy of the weights. Each row represents one run on a warm server. Startup time is excluded.

### Single request

Time to first token (TTFT) starts when the client sends the request. Decode speed counts only tokens generated after the first token.

| Workload | Input tokens | Output tokens | TTFT | Decode tokens/s | Total time |
|---|---:|---:|---:|---:|---:|
| [Chat](https://bench.vok.sh/runs/run-01a275195e36d61c80fd) | 53 | 392 | 753 ms | 46.5 | 9.16 s |
| [Prose](https://bench.vok.sh/runs/run-01a275195e38d84024cc) | 47 | 512 | 596 ms | 51.1 | 10.60 s |
| [Code](https://bench.vok.sh/runs/run-01a275195e39cc66738a) | 42 | 512 | 686 ms | 53.5 | 10.23 s |
| [JSON](https://bench.vok.sh/runs/run-01a275195e3a4ffee220) | 57 | 512 | 948 ms | 60.8 | 9.36 s |

For a [longer prompt](https://bench.vok.sh/runs/run-01a275195e3be0e7758d), the first token arrived in **4.05 s** for 2,407 input tokens. That corresponds to **594 input tokens/s** including request overhead. The server reported zero cached input tokens across these five runs.

### Concurrent coding requests

The server used `--slots 32 --rows 2048`. Each request had a distinct prompt and a 256-token output limit. Batch throughput includes prompt processing and measures all output tokens from the first dispatch to the last completion. The final column divides that rate by the number of requests.

| Requests | Output tokens | Wall time | Median TTFT | Batch tokens/s | Batch rate ÷ requests |
|---:|---:|---:|---:|---:|---:|
| [2](https://bench.vok.sh/runs/run-01a27526086f8489816d) | 512 | 11.60 s | 938 ms | 44.1 | 22.1 |
| [4](https://bench.vok.sh/runs/run-01a2752608700fa0459f) | 1,024 | 17.41 s | 989 ms | 58.8 | 14.7 |
| [8](https://bench.vok.sh/runs/run-01a275260872a0ca98d9) | 2,048 | 31.45 s | 1,314 ms | 65.1 | 8.1 |
| [32](https://bench.vok.sh/runs/run-01a2751f351339d91317) | 8,064 | 96.00 s | 2,146 ms | 84.0 | 2.6 |

All requests completed without transport errors. The smaller batches reused prompts across runs during an upload. A local checksum operation overlapped part of the 32-request run.

### Test conditions and limitations

- **Hardware** — One RTX 5090 (32 GB, 400 W limit), PCIe 5.0 ×16, Ryzen 9 9950X and 249 GiB of usable system RAM. Other hardware configurations remain unverified for this package.
- **Software** — Ubuntu 22.04 container, Linux 6.8, CUDA, NVIDIA driver 615.71.09 and VokBench suite-v1 over an SSH tunnel. The engine binary had SHA-256 `fcb0a90176709a41d6b63623fa9cfe09a74232f5bdbc4e832a6be85219ab843d`.
- **Generation** — Temperature 0, thinking disabled, 16,384-token context, 8-bit KV settings and speculative decoding off for both tables.
- **Quality** — The model passed arithmetic, JSON schema and retrieval spot checks. Generated code was not executed. No accuracy or perplexity comparison with the original checkpoint is available.

## Source and license

The conversion used [DeepSeek revision `8108c1f4`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/tree/8108c1f477ea07125394e8be834696f6f9b13cfe). The [checksums](https://huggingface.co/vok-sh/DeepSeek-V4.1-Flash-1214-Vok/blob/main/SHA256SUMS.txt) cover the distributed files. The original shard hashes were only partially recorded.

The weights retain DeepSeek’s [MIT license](https://huggingface.co/vok-sh/DeepSeek-V4.1-Flash-1214-Vok/blob/main/LICENSE). The [Vok toolchain](https://github.com/vok-sh/vok) uses Apache-2.0. The engine (`@vok/llm`) is open source under Apache-2.0.
