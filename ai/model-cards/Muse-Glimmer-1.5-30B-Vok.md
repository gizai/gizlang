---
base_model:
- meta-models/Muse-Glimmer-1.5-30B
- meta-models/Muse-Glimmer-1.5-30B-assistant
base_model_relation: quantized
license: apache-2.0
license_link: LICENSE
pipeline_tag: text-generation
tags:
- vok
- muse-glimmer
- quantized
- fp4
- safetensors
- dflash2
- speculative-decoding
- tool-calling
- openai-compatible
---

# Muse Glimmer 1.5 30B for Vok

Run Meta’s 30B text decoder and its DFlash-2 assistant on a single 32 GB RTX 5090. The **19.99 GB** download includes both models. Both `main` and [`fp4`](https://huggingface.co/vok-sh/Muse-Glimmer-1.5-30B-Vok/tree/fp4) contain the same weights.

| Choose a workload | Result on one RTX 5090 |
|---|---:|
| New code, one KV8 slot, three additional HTTP prompts | 224–253 tokens/s |
| 32 simultaneous requests, default suite prompts | 1,398.7 tokens/s aggregate |
| 512 simultaneous coding requests, 512-token cap | 4,584.6 tokens/s aggregate |
| Prefill, 19,215 fresh tokens | 11,624.3 input tokens/s |

The last three figures are medians of three trials each. The profiles use different settings. See the tables below for client latency and the commands to reproduce each test.

This is a **text-only** [Vok package](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format).
It includes the chat template, tokenizer and tool-call format. It omits the vision tower and projector.
The files use the Vok layout in safetensors. Transformers, llama.cpp and vLLM cannot load this layout directly.

## Why use this package?

The main benefit is a **ready-to-load text package**. You get the target and assistant in one download, avoid an on-device conversion and can check the files against a single manifest. You give up native image input and the option to load the weights in a different runtime.

| Source for the target and assistant | Target | Assistant | Total transfer¹ | First pull² |
|---|---:|---:|---:|---:|
| [Meta BF16](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B) + original assistant | 59.55 GB | 5.54 GB | 65.10 GB | 236.7 s |
| [Meta NVFP4](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-NVFP4) + original assistant | 17.40 GB | 5.54 GB | 22.95 GB | 115.8 s |
| **Vok FP4** + converted assistant | 18.23 GB | 1.75 GB | **19.98 GB** | **77.5 s** |

¹ Decimal sizes of safetensors files only, rounded after summing. All Vok files together take about **19.99 GB**. The package cuts combined weight transfer by **69.3% versus BF16** and **12.9% versus the NVFP4 pair**. Omitting the vision tower contributes to the savings. Meta's NVFP4 target alone is smaller than ours. The smaller bundled assistant accounts for the net saving versus that pair.

² One cold `vok llm pull` per source, using separate empty model caches on the same host. Includes download, verification and any local conversion. Excludes server startup. Network and CPU conditions vary. The package took **67.3% less time** to prepare than downloading BF16 and converting locally, and **33.1% less time** than importing the official NVFP4 pair. Downloads included 12 parallel shards for the BF16 target and five for NVFP4. Server warm-up for other work overlapped part of the NVFP4 pull. Treat these times as observations from one host.

We repeated the conversion from the pinned BF16 target and assistant on this machine. Both converted weight files matched the published SHA-256 digests byte for byte. The package avoids repeating that conversion. We did not run a resident BF16 model on 32 GB or measure a decode speedup against it.

**Weight comparison in Vok.** On the same RTX 5090, the median single-stream code result was **218.6 vs 200.7 tokens/s** (+8.9%) compared with importing Meta NVFP4 into Vok. The ranges overlap. At 32 concurrent requests the rates were effectively tied. The Meta NVFP4 import led on JSON and 16-way throughput. Choose by workload and precision needs.

## Start a local server

[Install Vok](https://vok.sh/docs/quickstart). Use [Vok 82df42c55](https://github.com/vok-sh/vok/commit/82df42c554deefc0b4d5be2989e33c5be7817139) or a later build for tool calls and package files.
Use `vok llm serve --help` to check the options in your build.

```sh
vok llm serve glimmer=vok-sh/Muse-Glimmer-1.5-30B-Vok --device gpu:0 --port 8000 --slots 1 --context 32768 --kv 8 --draft block --drafts 127
```

The first start downloads the weights, compiles kernels and tunes the GPU. Later starts reuse local files.
Allow room for the model, reusable cache and runtime on local disk. Keep the server on loopback. In a second terminal, send a request to the alias `glimmer`.

```sh
curl -sS http://127.0.0.1:8000/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"glimmer","messages":[{"role":"user","content":"In Rust, merge overlapping half-open intervals. Include edge cases."}],"temperature":0,"reasoning_effort":"none","max_tokens":512}'
```

For tools, send OpenAI function definitions in `tools`. Read `message.tool_calls`, validate the arguments and permissions in your application, and return each result with the original `tool_call_id`. The model proposes calls. Your application controls execution.

## Tune for your traffic

| Workload | Options to try | What to measure |
|---|---|---|
| Interactive coding | `--slots 1 --kv 8 --draft block --drafts 127` | Time per generated token and how often the target accepts drafts |
| Multiple users | `--slots 16 --rows 1024 --kv 8 --drafts 0` | Aggregate output rate and p95 time to first token |
| Long conversations | `--context 262144 --kv 8` | The KV pool size in the startup log and the peak number of active tokens |
| Precision checks | `--exact --kv 16 --drafts 0` with a shorter context | Agreement with the same converted weights at higher activation and cache precision |

Slots share a KV pool. A context setting is a limit per request. It does not reserve that many positions for each slot.
If you see frequent restores, reduce concurrent long prompts or shorten the context.
Keep the same prompt, sampler and output length when you compare settings.

## Inference engines on one RTX 5090 with DFlash-2

We ran the [official VokBench 0.2.0 client](https://github.com/vok-sh/vokbench/commit/a68fde95145e7fdd8ef939df53d52966563c7d29) on the GPU host, over loopback HTTP. One full suite per configuration on 19 December 2026 UTC. We used the same 600 W RTX 5090, systems prompts, output limits, 32 slots and a 32,768-token per-request limit. Prefix reuse was off. Each server passed arithmetic, JSON schema and long-context retrieval. All 33 measurements reported zero request errors. These checks cover basic functionality only.

Each cell shows **tokens/s / time to first token in ms**. The two prefill rows report input tokens/s. All other rows report output tokens/s. Concurrent rows use aggregate throughput and median time to first token. Follow a rate to the submitted run. The site marked these submissions unverified.

| VokBench workload | Vok | llama.cpp | vLLM |
|---|---:|---:|---:|
| solo-conv | [72.2](https://bench.vok.sh/runs/run-01a28f6fe92f9ce41c5f) / 22 | [201.4](https://bench.vok.sh/runs/run-01a28f6cb2f7698cab89) / 80 | [123.4](https://bench.vok.sh/runs/run-01a28f83e1bed6731cc1) / 54 |
| solo-prose | [125.2](https://bench.vok.sh/runs/run-01a28f6fe9307a13e409) / 22 | [125.3](https://bench.vok.sh/runs/run-01a28f6cb2f9703f796c) / 76 | [135.7](https://bench.vok.sh/runs/run-01a28f83e1c008cf3336) / 54 |
| solo-code | [220.4](https://bench.vok.sh/runs/run-01a28f6fe931ce4f77d1) / 22 | [373.7](https://bench.vok.sh/runs/run-01a28f6cb2faa88e1829) / 76 | [463.7](https://bench.vok.sh/runs/run-01a28f83e1c1fcabd236) / 54 |
| solo-json | [330.2](https://bench.vok.sh/runs/run-01a28f6fe9320763e948) / 22 | [478.8](https://bench.vok.sh/runs/run-01a28f6cb2fc9ea91fe2) / 82 | [515.5](https://bench.vok.sh/runs/run-01a28f83e1c2af69ef70) / 55 |
| prefill-2k | [14,162.9](https://bench.vok.sh/runs/run-01a28f6fe93206b0d9fe) / 178 | [3,756.7](https://bench.vok.sh/runs/run-01a28f6cb2fd254531c1) / 674 | [9,274.7](https://bench.vok.sh/runs/run-01a28f83e1c32cf7becf) / 273 |
| prefill-16k | [11,986.9](https://bench.vok.sh/runs/run-01a28f6fe933f4d47690) / 1,603 | [4,136.4](https://bench.vok.sh/runs/run-01a28f6cb2febc508721) / 4,648 | [9,030.5](https://bench.vok.sh/runs/run-01a28f83e1c4351037f6) / 2,129 |
| parallel-4x | [361.1](https://bench.vok.sh/runs/run-01a28f6fe934310df8ad) / 55 | [299.2](https://bench.vok.sh/runs/run-01a28f6cb2fef594226c) / 250 | [428.2](https://bench.vok.sh/runs/run-01a28f83e1c56274d596) / 134 |
| parallel-8x | [566.2](https://bench.vok.sh/runs/run-01a28f6fe945fd8877c3) / 66 | [372](https://bench.vok.sh/runs/run-01a28f6cb2ffea8d6ead) / 381 | [704.3](https://bench.vok.sh/runs/run-01a28f83e1c719f2cea8) / 208 |
| parallel-16x | [837.8](https://bench.vok.sh/runs/run-01a28f6fe948d71d735b) / 143 | [406.2](https://bench.vok.sh/runs/run-01a28f6cb30000b6361d) / 753 | [872](https://bench.vok.sh/runs/run-01a28f83e1c8d3706b1d) / 347 |
| parallel-32x | [1,343.6](https://bench.vok.sh/runs/run-01a28f6fe949252ad747) / 225 | [424.8](https://bench.vok.sh/runs/run-01a28f6cb301119a9dc4) / 1,551 | [1,020.8](https://bench.vok.sh/runs/run-01a28f83e1c80ae8c9af) / 673 |
| agents-32x | [260.7](https://bench.vok.sh/runs/run-01a28f6fe94a89b4c453) / 232 | [381.7](https://bench.vok.sh/runs/run-01a28f6cb302153afc10) / 651 | [739.2](https://bench.vok.sh/runs/run-01a28f83e1ca3ed7b342) / 109 |

**Where each configuration led.** Vok had the highest prefill rates and the shortest first-token latency on the single-stream tests. On 32 simultaneous requests, Vok delivered 31.6% more aggregate output tokens/s than vLLM and 3.16× the rate of llama.cpp. With staggered agent requests, vLLM led at 739.2 tokens/s. Peak active requests were 31 for Vok and 32 for the other two. vLLM also led on single-stream code at 463.7 tokens/s. Each server generated 384 code tokens. llama.cpp led on single-stream chat.

These results compare serving configurations. Precision, chat templates, token counts, draft acceptance and generated answers can differ. A faster result on one prompt does not establish a quality advantage or a general ranking.

- **Vok** `82df42c55` ran the package on this page with KV8, `--rows 1024 --prefix off --draft block --drafts 127`. The server uses the DFlash-2 assistant and can reuse longer matching spans.
- **llama.cpp** [b13522](https://github.com/ggml-org/llama.cpp/releases/tag/b13522) ran Meta’s [Q4_K target and draft GGUF](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-GGUF/tree/916bf4e6737f6e99751310a7d4c569f21da516aa) with full GPU offload, Flash Attention, Q8_0 K and V, 131,072 shared positions, `--spec-type draft-dflash2 --spec-draft-n-max 15` and `--skip-chat-parsing`.
- **vLLM** 0.35.0 used the [model implementation from PR 75696](https://github.com/vllm-project/vllm/pull/75696/commits/9a768a06047ee64ea7c9b8598d4f3c67e3174162) linked in [Meta’s setup guide](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B/blob/main/GETTING_STARTED.md). The stock wheel could not load the packed embeddings. We used Meta’s NVFP4 target, FP8 KV and [NVFP4 assistant](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-NVFP4-assistant/tree/29586efd3008f8df8f0c6fd573ec283e3cd85e43) with 15 speculative tokens. We set `--language-model-only --gpu-memory-utilization 0.94 --no-enable-prefix-caching --max-num-seqs 32 --max-model-len 32768`. The engine reported 559,124 KV positions. The Vok pool held 455,200. These are allocator estimates. The tests used shorter requests.

For direct answers on llama.cpp and vLLM we used the [Meta template](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-NVFP4/blob/10be8b0abc62ea899ac715f7d9ad29517b203604/chat_template.jinja) with the generation suffix `<|start|>assistant to=user<|message|>`. The client used `vokbench run --url http://127.0.0.1:8000 --suite full --concs 4,8,16,32 --no-thinking` for each server.

The timings exclude server startup. On this host vLLM reported 1,139.8 seconds for profiling, cache creation and warmup. FlashInfer built kernels locally on first use. Cached or precompiled installations can start faster.

## RTX 5090 · weight sources in Vok

**Tested at the card’s maximum factory limit.** NVIDIA reported **600 W** for the default, configured, enforced and maximum limits. No lower rental cap was applied. We used the same physical GPU for both columns. The telemetry table shows when the card reached the firmware limit.

| Setup | Value |
|---|---|
| GPU | 1 × NVIDIA GeForce RTX 5090, 32,607 MiB, SM 12.0 |
| Host | AMD EPYC 7R13, Ubuntu 24.04.1, NVIDIA 620.85.02, CUDA |
| Server | Vok `82df42c55`, 32 slots, 32,768 tokens per request, 1,024 rows, 8-bit keys and values |
| Decoding | Same DFlash-2 assistant, FP4 linears and FP8 output head. Thinking and prompt prefix reuse disabled. |
| Client | [VokBench 0.2.0](https://github.com/vok-sh/vokbench/commit/a68fde95145e7fdd8ef939df53d52966563c7d29), `suite-v1`, full suite, systems prompts, loopback HTTP streaming |

**A** is the [published Vok package](https://huggingface.co/vok-sh/Muse-Glimmer-1.5-30B-Vok/tree/c1cc898ad64f557ef240d21a2088a77f253ab174), converted from Meta BF16.
**B** is [Meta's official NVFP4 checkpoint](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-NVFP4/tree/10be8b0abc62ea899ac715f7d9ad29517b203604), imported through Vok. The source weights differ. The runtime, tokenizer, chat template, assistant, device and request settings are matched. This comparison measures two weight sources in Vok. It does not compare inference engines.

### Throughput and time to first token

Three consecutive suites per configuration, A then B, on 19 December 2026 UTC. All six runs passed arithmetic, JSON schema and needle retrieval. They completed 66 workload measurements and 145,876 output tokens with zero reported request errors. Each throughput cell shows the **median (minimum–maximum)** in tokens/s. Δ compares the medians, relative to B. Time to first token (TTFT) is in milliseconds, **A / B**. For parallel requests the timing columns show the medians of the three trial p50 and p95 values.

| Workload | A · Vok package | B · Vok with Meta NVFP4 | Δ | TTFT p50 (ms) | p95 (ms) |
|---|---:|---:|---:|---:|---:|
| Chat | 96.8 (73.9–97.3) | 93.9 (93.9–107.9) | +3.1% | 23 / 24 | — |
| Prose | 95.5 (94.5–112.0) | 96.3 (88.5–128.1) | -0.8% | 23 / 22 | — |
| Code | 218.6 (207.9–221.0) | 200.7 (190.6–217.6) | +8.9% | 23 / 22 | — |
| JSON | 303.5 (274.6–325.1) | 323.8 (318.9–334.2) | -6.3% | 22 / 22 | — |
| Prefill · 2,521 | 14162.9 (14162.9–14323.9) | 14242.9 (14083.8–14242.9) | -0.6% | 178 / 177 | — |
| Prefill · 19,215 | 11624.3 (11617.3–11986.9) | 11631.4 (11617.3–11802.8) | -0.1% | 1653 / 1652 | — |
| Parallel · 4 | 351.8 (351.4–388.3) | 341.3 (339.4–408.0) | +3.1% | 55 / 55 | 55 / 55 |
| Parallel · 8 | 613.0 (592.9–651.8) | 615.8 (613.0–657.3) | -0.5% | 66 / 66 | 112 / 113 |
| Parallel · 16 | 949.7 (897.3–981.5) | 1033.0 (939.9–1076.8) | -8.1% | 141 / 140 | 205 / 207 |
| Parallel · 32 | 1398.7 (1386.6–1422.0) | 1399.6 (1260.7–1408.0) | -0.1% | 222 / 227 | 436 / 433 |
| Agents · 32 | 311.2 (246.2–349.0) | 328.1 (271.9–394.3) | -5.2% | 160 / 129 | 469 / 440 |

- **Solo** measures decode after the first token. The coding task is one benchmark prompt.
- **Prefill** uses fresh input tokens divided by time to first token. Counts above are the inputs reported by the server. Both columns had zero cached input tokens.
- **Parallel** divides all output tokens by wall time. Requests start together. **Agents** includes staggered starts, mixed prompt lengths and sampling. Neither row estimates one user's decode speed.
- Short runs vary with output content and tuning state. The ranges are observed repeats, not confidence intervals. These are local client measurements without leaderboard attestation.

### Three additional code prompts

We also ran one greedy HTTP request per prompt with a 640-token limit, the same 32-slot servers and prefix reuse off. The client measured decode after the first token. Output lengths varied. These are generation speed checks, not tests of program correctness.

| New implementation | Vok package tokens/s | Vok with Meta NVFP4 tokens/s | Output tokens (A / B) |
|---|---:|---:|---:|
| Rust · overlap sweep | 222 | 189 | 640 / 640 |
| TypeScript · worker pool | 197 | 176 | 597 / 640 |
| Go · UTF-8 stream | 203 | 187 | 640 / 640 |

<details>
<summary>Exact user prompts</summary>

1. Write a Rust function that takes a list of possibly overlapping half-open timestamp intervals, computes all maximal spans with exactly two active intervals, and returns them in order. Handle coincident events. Include unit tests. Output only code.
2. Implement a TypeScript async worker pool accepting an iterable of tasks, a concurrency limit, and an AbortSignal. Preserve result order and reject on first error while letting outstanding tasks settle. Return only code.
3. In Go implement a streaming UTF-8 decoder that finds the first nonrepeating rune using a linked list and counts. Include table-driven tests covering malformed input, unicode and empty streams. Output only code.

</details>

### Single-user profile · KV precision

One slot, with all other benchmark server settings unchanged. Each entry is the median of three full-suite solo passes (`--concs 1`). The first four rows are output tokens/s and the last two are input tokens/s.

| Workload | 8-bit KV | 16-bit KV |
|---|---:|---:|
| Chat | 107.1 | 100.3 |
| Prose | 112.3 | 106.7 |
| Code | 217.1 | 217.6 |
| JSON | 322.1 | 342.3 |
| Prefill · 2,521 | 14162.9 | 14323.9 |
| Prefill · 19,215 | 11702.2 | 11766.7 |

The separate Rust, TypeScript and Go prompts above reached **226, 224 and 253 tokens/s** with one KV8 slot. The corresponding KV16 results were 194, 216 and 241 tokens/s. One pass per prompt. The highest observed board memory use during the solo suites was 18,311 MiB for KV8 and 19,095 MiB for KV16. The benchmark client metadata labeled both profiles Q8. We verified the actual KV settings in the server startup logs.

### Short responses · up to 512 simultaneous requests

For 128-token responses, the highest median observed was **3325.4 tokens/s aggregate** at 256 requests. These are short, synchronized batches. The latency columns show what an individual client waits.

Server settings were `--slots 512 --rows 1024 --context 32768 --kv 8 --prefix off --drafts 0 --fuse nv`. Run VokBench with `--suite quick --concs 4,8,16,32,64,128,256,512 --max-tokens 128 --no-thinking`. Three runs, 0 request errors. This profile changes the output cap, batch size and draft policy. Compare its rows within this table.

| Clients | Aggregate tokens/s (range) | Mean share per stream | TTFT p50 / p95 (ms) | Completion p50 (ms) |
|---:|---:|---:|---:|---:|
| 4 | 268.5 (265.1–300.5) | 67.1 | 56 / 56 | 1906 |
| 8 | 468.9 (464.2–517.7) | 58.6 | 67 / 108 | 2169 |
| 16 | 871.9 (866.7–962) | 54.5 | 136 / 200 | 2333 |
| 32 | 1473.4 (1456.6–1560.4) | 46.0 | 217 / 416 | 2729 |
| 64 | 2186.9 (2090.3–2191) | 34.2 | 475 / 827 | 3642 |
| 128 | 2886.5 (2810.3–2940.4) | 22.6 | 912 / 1735 | 5392 |
| 256 | 3325.4 (3265–3389) | 13.0 | 1952 / 4069 | 9203 |
| 512 | 3268 (3222.5–3331.1) | 6.4 | 4692 / 12239 | 17658 |

### 512 simultaneous coding requests

The polyglot coding workload reached **4584.6 aggregate tokens/s** (range 4399.6–4638). With 512 clients, that is 9.0 tokens/s per client averaged over wall time. The median trial p50 / p95 first-token latencies were **4415 / 9553 ms**. The three runs produced 781,263 output tokens with 0 request errors.

This test used the same 512-slot server options as the short-response test with `--rows 2048`. Use `vokbench run --url http://127.0.0.1:8000 --suite swarm --prompt-set polyglot --concs 512 --max-tokens 512 --no-thinking`. The prompts, row count and generation limit differ from the short-response test, so the difference cannot be attributed to one setting.

### Engine microbenchmarks

[Direct engine measurements](https://github.com/vok-sh/vok/tree/4f0096d827f21b534cbc673e1840fb2b1ea385c9/bench) exclude the HTTP client. Each batch used 16-token synthetic inputs, greedy decoding and a 64-token cap. The engine warmed each shape before one timed pass with KV8, drafts disabled and prefix reuse off. The timing path uses the Vok engine benchmark at commit `4f0096d82`. The API tests above use the newer server. End-to-end includes reading these short prompts. The decode column sums per-sequence rates measured after each sequence’s first token. It is not the HTTP throughput.

| Batch | Tokens produced | End-to-end tokens/s | Decode tokens/s | Decode per sequence |
|---:|---:|---:|---:|---:|
| 1 | 64 | 88.2 | 90.2 | 90.2 |
| 8 | 512 | 588.9 | 601.4 | 75.2 |
| 16 | 1024 | 1216.3 | 1249.5 | 78.1 |
| 32 | 2048 | 2354.8 | 2452.6 | 76.6 |
| 64 | 4096 | 4273.4 | 4616.2 | 72.1 |
| 128 | 8192 | 7353.0 | 8239.8 | 64.4 |
| 256 | 16384 | 9756.0 | 10970.0 | 42.9 |
| 512 | 32768 | 9921.4 | 11472.6 | 22.4 |

Prefill used synthetic tokens. The engine checked that it read the full input each time.

| Input tokens | Time (ms) | Input tokens/s |
|---:|---:|---:|
| 2048 | 131.4 | 15588.1 |
| 8192 | 564.6 | 14509.4 |
| 32768 | 2655.1 | 12341.5 |
| 131072 | 17292.3 | 7579.8 |

The first length used the 512-slot batch run. The other lengths used one slot. Use the `llmrun` speed benchmark from that revision with `speed FOLDER 1 8 16 32 64 128 256 512 --prompt-tokens=2048 --tokens=64 --drafts=0 --kv=8 --prefix=off --fuse=nv`. For the longer inputs, keep only batch 1, use `--tokens=32` and change `--prompt-tokens`.

### Device measurements

Sampled with `nvidia-smi` every 250 ms during the three trials of each profile, after server startup. Power, clocks, memory and temperature use samples with nonzero GPU utilization. Power readings are board telemetry. They can briefly exceed the configured limit.

| Source | Samples | Active | Mean W | Peak W | Median GPU MHz | Max °C | Peak MiB | Power cap samples | Thermal cap samples |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A · Vok | 718 | 693 | 350.2 | 608.3 | 2,880 | 65.92 | 31625 | 141 | 0 |
| B · Meta NVFP4 | 685 | 679 | 354.2 | 610.46 | 2,880 | 64.78 | 31625 | 102 | 0 |
| stress | 706 | 684 | 427.9 | 600.94 | 2,850 | 64.96 | 31623 | 304 | 0 |
| solo8 | 197 | 193 | 485.4 | 605.69 | 2,887 | 65.42 | 18311 | 72 | 0 |
| solo16 | 212 | 204 | 467.9 | 602.06 | 2,880 | 66.04 | 19095 | 73 | 0 |
| poly | 698 | 693 | 365.2 | 601.58 | 2,812 | 65.3 | 31623 | 468 | 0 |

The power cap column counts active samples with NVIDIA's software power cap flag. The thermal column combines hardware and software thermal flags. At 32 slots, the KV8 pool had 455,200 positions for A and 476,688 for B. Both are shared across all slots.

### Reproduce the comparison

Use [Vok 82df42c55](https://github.com/vok-sh/vok/commit/82df42c554deefc0b4d5be2989e33c5be7817139) and [VokBench suite-v1 at a68fde9](https://github.com/vok-sh/vokbench/commit/a68fde95145e7fdd8ef939df53d52966563c7d29).
For the published package, run the following commands. For the other column, change the pull argument to `muse-glimmer-1.5-30b-nvfp4` and use its reported folder. This alias selects Meta's NVFP4 source with the same DFlash-2 assistant. Replace `/path/from/pull` with the absolute folder from the corresponding command.

```sh
vok llm pull vok-sh/Muse-Glimmer-1.5-30B-Vok@c1cc898ad64f557ef240d21a2088a77f253ab174
vok llm serve glimmer=/path/from/pull --device gpu:0 --port 8000 \
  --context 32768 --slots 32 --rows 1024 --kv 8 --prefix off \
  --draft block --drafts 127
```

Wait for the ready message. Run the client on the same host. Repeat three times per configuration, then shut down that server before starting the next one.

```sh
vokbench run --url http://127.0.0.1:8000 --suite full --concs 4,8,16,32 \
  --no-thinking --quant NVFP4 --kv Q8 --draft DFlash2 --engine-version 82df42c55
```

The assistant proposes blocks of 16 positions including the anchor. The larger `--drafts` setting also allows longer matches from prior text. Every proposal goes through the target. Prefix reuse was off for this comparison. Standard requests used temperature 0. Agent requests used temperature 0.7 and started 250 ms apart. The output limits were 384 tokens for solo generation, 64 for the two prefill tests and 256 per parallel or agent request. Use the same options for both columns.

Across the six HTTP profiles below we recorded **18 VokBench runs, 144 workload measurements, 5,235 measured requests and 1,330,323 output tokens**. All 54 gate checks passed and the workload reports recorded zero request errors. Counts exclude separate warm repeats and gate traffic. These brief tests do not establish long-term reliability.

The CSV below uses the server settings stated for each profile. `vok` and `meta` are A and B. `solo8` and `solo16` refer to the KV format confirmed at server startup. `stress` uses the short response profile and `poly` uses the coding workload. For single requests, the aggregate field holds the decode rate.

<details>
<summary>Per-run results (CSV)</summary>

```csv
profile,trial,workload,requests,mean_prompt_tokens,total_output_tokens,wall_ms,ttft_p50_ms,ttft_p95_ms,reported_aggregate_tps,fresh_prefill_tps,errors
vok,1,solo-conv,1,195,384,5206,22,22,73.9,0,0
vok,1,solo-prose,1,185,384,3443,22,22,112,0,0
vok,1,solo-code,1,182,384,1755,22,22,221,0,0
vok,1,solo-json,1,194,384,1200,22,22,325.1,0,0
vok,1,prefill-2k,1,2521,64,928,176,176,83.8,14323.9,0
vok,1,prefill-16k,1,19215,64,2166,1603,1603,111.9,11986.9,0
vok,1,parallel-4x,4,181,1024,2637,44,44,388.3,0,0
vok,1,parallel-8x,8,179,2048,3142,66,113,651.8,0,0
vok,1,parallel-16x,16,179,4096,4313,138,203,949.7,0,0
vok,1,parallel-32x,32,179,8192,5857,227,431,1398.7,0,0
vok,1,agents-32x,32,481,7427,30163,160,545,246.2,0,0
vok,2,solo-conv,1,195,354,3671,23,23,96.8,0,0
vok,2,solo-prose,1,185,384,4076,23,23,94.5,0,0
vok,2,solo-code,1,182,384,1775,23,23,218.6,0,0
vok,2,solo-json,1,194,384,1285,23,23,303.5,0,0
vok,2,prefill-2k,1,2521,64,655,178,178,132.1,14162.9,0
vok,2,prefill-16k,1,19215,64,2250,1654,1654,105.7,11617.3,0
vok,2,parallel-4x,4,181,1024,2914,55,55,351.4,0,0
vok,2,parallel-8x,8,179,2048,3454,66,112,592.9,0,0
vok,2,parallel-16x,16,179,4096,4565,142,206,897.3,0,0
vok,2,parallel-32x,32,179,8192,5908,222,449,1386.6,0,0
vok,2,agents-32x,32,481,7329,23553,163,469,311.2,0,0
vok,3,solo-conv,1,195,336,3467,23,23,97.3,0,0
vok,3,solo-prose,1,185,384,4034,23,23,95.5,0,0
vok,3,solo-code,1,182,384,1865,23,23,207.9,0,0
vok,3,solo-json,1,194,384,1417,22,22,274.6,0,0
vok,3,prefill-2k,1,2521,64,710,178,178,118.4,14162.9,0
vok,3,prefill-16k,1,19215,64,2130,1653,1653,132.1,11624.3,0
vok,3,parallel-4x,4,181,1024,2911,55,55,351.8,0,0
vok,3,parallel-8x,8,179,2048,3341,66,112,613,0,0
vok,3,parallel-16x,16,179,4096,4173,141,205,981.5,0,0
vok,3,parallel-32x,32,179,8192,5761,221,436,1422,0,0
vok,3,agents-32x,32,481,7119,20400,110,418,349,0,0
meta,1,solo-conv,1,195,384,3572,23,23,107.9,0,0
meta,1,solo-prose,1,185,384,3013,22,22,128.1,0,0
meta,1,solo-code,1,182,384,1782,22,22,217.6,0,0
meta,1,solo-json,1,194,384,1222,21,21,318.9,0,0
meta,1,prefill-2k,1,2521,64,661,177,177,130.2,14242.9,0
meta,1,prefill-16k,1,19215,64,2122,1628,1628,127.5,11802.8,0
meta,1,parallel-4x,4,181,1024,2510,55,55,408,0,0
meta,1,parallel-8x,8,179,2048,3341,66,111,613,0,0
meta,1,parallel-16x,16,179,4096,3965,140,204,1033,0,0
meta,1,parallel-32x,32,179,8192,6498,227,431,1260.7,0,0
meta,1,agents-32x,32,481,7232,26595,161,456,271.9,0,0
meta,2,solo-conv,1,195,384,4101,24,24,93.9,0,0
meta,2,solo-prose,1,185,384,4001,22,22,96.3,0,0
meta,2,solo-code,1,182,384,2031,22,22,190.6,0,0
meta,2,solo-json,1,194,384,1169,23,23,334.2,0,0
meta,2,prefill-2k,1,2521,64,691,179,179,123,14083.8,0
meta,2,prefill-16k,1,19215,64,2104,1654,1654,140,11617.3,0
meta,2,parallel-4x,4,181,1024,3000,55,55,341.3,0,0
meta,2,parallel-8x,8,179,2048,3116,66,113,657.3,0,0
meta,2,parallel-16x,16,179,4096,3804,139,211,1076.8,0,0
meta,2,parallel-32x,32,179,8192,5853,226,433,1399.6,0,0
meta,2,agents-32x,32,481,7417,22606,129,440,328.1,0,0
meta,3,solo-conv,1,195,384,4104,24,24,93.9,0,0
meta,3,solo-prose,1,185,384,4352,22,22,88.5,0,0
meta,3,solo-code,1,182,384,1930,22,22,200.7,0,0
meta,3,solo-json,1,194,384,1205,22,22,323.8,0,0
meta,3,prefill-2k,1,2521,64,710,177,177,118.2,14242.9,0
meta,3,prefill-16k,1,19215,64,2110,1652,1652,137.6,11631.4,0
meta,3,parallel-4x,4,181,1024,3017,56,56,339.4,0,0
meta,3,parallel-8x,8,179,2048,3326,67,114,615.8,0,0
meta,3,parallel-16x,16,179,4096,4358,141,207,939.9,0,0
meta,3,parallel-32x,32,179,8192,5818,228,445,1408,0,0
meta,3,agents-32x,32,481,7286,18478,82,273,394.3,0,0
solo8,1,solo-conv,1,195,250,2346,22,22,107.1,0,0
solo8,1,solo-prose,1,185,384,3431,22,22,112.3,0,0
solo8,1,solo-code,1,182,384,1785,21,21,217.1,0,0
solo8,1,solo-json,1,194,384,1246,22,22,312.9,0,0
solo8,1,prefill-2k,1,2521,64,630,179,179,139.7,14083.8,0
solo8,1,prefill-16k,1,19215,64,2099,1614,1614,129.9,11905.2,0
solo8,2,solo-conv,1,195,384,3445,22,22,111.9,0,0
solo8,2,solo-prose,1,185,384,3696,22,22,104.2,0,0
solo8,2,solo-code,1,182,384,1697,23,23,228.8,0,0
solo8,2,solo-json,1,194,384,1211,22,22,322.1,0,0
solo8,2,prefill-2k,1,2521,64,595,178,178,151.1,14162.9,0
solo8,2,prefill-16k,1,19215,64,2014,1646,1646,171.2,11673.8,0
solo8,3,solo-conv,1,195,384,3669,22,22,105,0,0
solo8,3,solo-prose,1,185,384,3279,23,23,117.6,0,0
solo8,3,solo-code,1,182,384,1933,22,22,200.4,0,0
solo8,3,solo-json,1,194,384,1049,24,24,373.7,0,0
solo8,3,prefill-2k,1,2521,64,595,178,178,151.1,14162.9,0
solo8,3,prefill-16k,1,19215,64,2159,1642,1642,121.9,11702.2,0
solo16,1,solo-conv,1,195,384,5121,22,22,75.1,0,0
solo16,1,solo-prose,1,185,384,3493,22,22,110.3,0,0
solo16,1,solo-code,1,182,384,1961,22,22,197.5,0,0
solo16,1,solo-json,1,194,384,1174,23,23,332.8,0,0
solo16,1,prefill-2k,1,2521,64,871,176,176,90.6,14323.9,0
solo16,1,prefill-16k,1,19215,64,2154,1633,1633,120.9,11766.7,0
solo16,2,solo-conv,1,195,384,3840,22,22,100.3,0,0
solo16,2,solo-prose,1,185,384,3736,23,23,103.2,0,0
solo16,2,solo-code,1,182,384,1713,22,22,226.5,0,0
solo16,2,solo-json,1,194,384,1141,22,22,342.3,0,0
solo16,2,prefill-2k,1,2521,64,623,176,176,140.9,14323.9,0
solo16,2,prefill-16k,1,19215,64,2041,1664,1664,167.1,11547.5,0
solo16,3,solo-conv,1,195,310,3096,22,22,100.5,0,0
solo16,3,solo-prose,1,185,384,3612,22,22,106.7,0,0
solo16,3,solo-code,1,182,384,1782,22,22,217.6,0,0
solo16,3,solo-json,1,194,384,1073,23,23,364.8,0,0
solo16,3,prefill-2k,1,2521,64,614,177,177,144.2,14242.9,0
solo16,3,prefill-16k,1,19215,64,2025,1627,1627,158.3,11810.1,0
stress,1,solo-conv,1,195,128,1511,22,22,85.3,0,0
stress,1,solo-prose,1,185,128,1496,22,22,86.2,0,0
stress,1,solo-code,1,182,128,1493,21,21,86.3,0,0
stress,1,solo-json,1,194,128,1502,22,22,85.8,0,0
stress,1,prefill-2k,1,2521,64,937,173,173,82.5,14572.3,0
stress,1,parallel-4x,4,181,512,1704,54,54,300.5,0,0
stress,1,parallel-8x,8,179,1024,1978,65,108,517.7,0,0
stress,1,parallel-16x,16,179,2048,2129,135,199,962,0,0
stress,1,parallel-32x,32,179,4096,2625,216,439,1560.4,0,0
stress,1,parallel-64x,64,179,8192,3919,475,827,2090.3,0,0
stress,1,parallel-128x,128,179,16384,5676,890,1707,2886.5,0,0
stress,1,parallel-256x,256,179,32768,9669,1952,4062,3389,0,0
stress,1,parallel-512x,512,179,65536,19674,4582,11918,3331.1,0,0
stress,2,solo-conv,1,195,128,1722,23,23,74.7,0,0
stress,2,solo-prose,1,185,128,1716,24,24,75.1,0,0
stress,2,solo-code,1,182,128,1714,23,23,75.1,0,0
stress,2,solo-json,1,194,128,1719,24,24,74.9,0,0
stress,2,prefill-2k,1,2521,64,1045,177,177,72.6,14242.9,0
stress,2,parallel-4x,4,181,512,1907,56,56,268.5,0,0
stress,2,parallel-8x,8,179,1024,2184,67,107,468.9,0,0
stress,2,parallel-16x,16,179,2048,2349,136,200,871.9,0,0
stress,2,parallel-32x,32,179,4096,2780,217,409,1473.4,0,0
stress,2,parallel-64x,64,179,8192,3746,476,838,2186.9,0,0
stress,2,parallel-128x,128,179,16384,5572,912,1735,2940.4,0,0
stress,2,parallel-256x,256,179,32768,9854,1945,4069,3325.4,0,0
stress,2,parallel-512x,512,179,65536,20337,4692,12314,3222.5,0,0
stress,3,solo-conv,1,195,128,1748,24,24,73.7,0,0
stress,3,solo-prose,1,185,128,1738,22,22,74,0,0
stress,3,solo-code,1,182,128,1737,23,23,74.1,0,0
stress,3,solo-json,1,194,128,1743,23,23,73.8,0,0
stress,3,prefill-2k,1,2521,64,1059,178,178,71.5,14162.9,0
stress,3,parallel-4x,4,181,512,1931,57,57,265.1,0,0
stress,3,parallel-8x,8,179,1024,2206,67,110,464.2,0,0
stress,3,parallel-16x,16,179,2048,2363,139,202,866.7,0,0
stress,3,parallel-32x,32,179,4096,2812,217,416,1456.6,0,0
stress,3,parallel-64x,64,179,8192,3739,459,820,2191,0,0
stress,3,parallel-128x,128,179,16384,5830,915,1749,2810.3,0,0
stress,3,parallel-256x,256,179,32768,10036,1965,4122,3265,0,0
stress,3,parallel-512x,512,179,65536,20054,4700,12239,3268,0,0
poly,1,parallel-512x,512,174,260421,56150,4458,9561,4638,0,0
poly,2,parallel-512x,512,174,260421,56804,4415,9487,4584.6,0,0
poly,3,parallel-512x,512,174,260421,59192,4404,9553,4399.6,0,0
```

</details>

## Precision and limitations

We compared next-token distributions at 31 positions in a 512-token code sample with the same converted target in exact mode. The reference used 16-bit keys and values.

| Key / value bits | Mean KL divergence | Top token agreement |
|---|---:|---:|
| 8 / 8 | 0.000102 | 100% |
| 8 / 4 | 0.001692 | 100% |
| 4 / 4 | 0.012513 | 93% |

This small sample measures KV precision only. It used a separate 450 W device with the same weights, outside the 600 W performance comparison. It cannot establish accuracy against the original BF16 checkpoint.
Fast low-precision verification can change greedy tokens. In a separate single-request check using the three prompts above with KV8, `--drafts 127 --fuse nv` and a 640-token cap, 41 of 1,774 tokens exceeded the benchmark's numerical tolerance (a logit gap above 1% of the row’s largest absolute logit) when checked against a single-row target replay on the same history.
With `--exact`, KV8 and 15 drafts, two 384-token runs on Rust and TypeScript had one top-token difference and none outside tolerance. These tests do not establish equivalence for sampling or long conversations.

## Files and provenance

| File | Decimal size | Source and changes |
|---|---:|---|
| `model.safetensors` | 18.23 GB | [Meta target at 4bc2b405](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B/tree/4bc2b4050e6e7ea0d989131dbe55d7eb5b1a72aa). Vok FP4 linear weights and FP8 output head. Text decoder only. |
| `drafter/model.safetensors` | 1.75 GB | [Meta assistant at f8417c12](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-assistant/tree/f8417c127ef82fd30337acd210ea2a89c9f9f65c). Converted block drafter for the target above. |
| Tokenizer, template and configurations | 12.4 MB | Text assets from the same revisions. The converted target configuration identifies the Vok weight layout with `quant_method: gizstack`. |

Vok converted the upstream weights and repacked the tokenizer without additional training. This is an independent conversion.
The weights retain the upstream [Apache 2.0 license](LICENSE). Read the [Muse Glimmer Usage Policy](USAGE_POLICY.md) and the [original model card](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B) before deployment.

To check a complete local checkout with Git LFS objects downloaded, run `sha256sum -c SHA256SUMS.txt` at its root. The [checksums](SHA256SUMS.txt) cover both models and the text assets.
Report issues to [Vok](https://github.com/vok-sh/vok/issues) with the revision, GPU, driver, flags and a minimal prompt that contains no private data.
