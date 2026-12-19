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

Run Meta's 30B text decoder and its DFlash-2 assistant on one 32 GB RTX 5090.
Download **19.99 GB** of converted files. Both `main` and [`fp4`](https://huggingface.co/vok-sh/Muse-Glimmer-1.5-30B-Vok/tree/fp4) contain the same weights.

This is a **text-only** [Vok package](https://vok.sh/docs/platform/llm-formats#the-vok-weights-format).
It includes the chat template, tokenizer and tool-call format. It omits the vision tower and projector.
The files use the Vok layout in safetensors. Transformers, llama.cpp and vLLM cannot load this layout directly.

## Start a local server

[Install Vok](https://vok.sh/docs/quickstart). For tool calls, use a build that includes
[recipient and tool result support](https://github.com/vok-sh/vok/commit/b3b130e0238e92a6f114ebc3d58c28c7915bd038).
Use `vok llm serve --help` to check the options in your build.

```sh
vok llm serve glimmer=vok-sh/Muse-Glimmer-1.5-30B-Vok --device gpu:0 --port 8000 --slots 1 --context 32768 --kv 8 --draft block --drafts 15
```

The first start downloads the weights, compiles kernels and tunes the GPU. Later starts reuse local files.
Keep the server on loopback. In a second terminal, send a request to the alias `glimmer`.

```sh
curl -sS http://127.0.0.1:8000/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"glimmer","messages":[{"role":"user","content":"In Rust, merge overlapping half-open intervals. Include edge cases."}],"temperature":0,"reasoning_effort":"none","max_tokens":512}'
```

For tools, send OpenAI function definitions in `tools`. Read `message.tool_calls`, validate the arguments and permissions in your application, and return each result with the original `tool_call_id`. The model proposes calls. Your application controls execution.

## Tune for your traffic

| Workload | Options to try | What to measure |
|---|---|---|
| Interactive coding | `--slots 1 --kv 8 --draft block --drafts 15` | Time per generated token and how often the target accepts drafts |
| Multiple users | `--slots 16 --rows 1024 --kv 8 --drafts 0` | Aggregate output rate and p95 time to first token |
| Long conversations | `--context 262144 --kv 8` | The KV pool size in the startup log and the peak number of active tokens |
| Precision checks | `--exact --kv 16 --drafts 0` with a shorter context | Agreement with the same converted weights at higher activation and cache precision |

Slots share a KV pool. A context setting is a limit per request. It does not reserve that many positions for each slot.
If you see frequent restores, reduce concurrent long prompts or shorten the context.
Keep the same prompt, sampler and output length when you compare settings.

## What we measured

One RTX 5090 with 32 GB VRAM on Linux, CUDA, 450 W power limit. The engine loaded the local files.
These are small experiments. Rates vary with prompt, hardware, concurrency and accepted drafts.

| Test | Result |
|---|---:|
| Single request, Rust interval sweep | 205.7 tokens/s |
| Single request, TypeScript worker pool | 226.1 tokens/s |
| Single request, Go streaming decoder | 181.6 tokens/s |

The three tasks used distinct new programming prompts, greedy decoding, a 640-token cap, KV8, block drafting with `--drafts 127 --fuse nv`, and prefix reuse disabled. Each run warmed up on the same prompt. Rates cover decode after the first token. We did not grade the programs. The median was **205.7 tokens/s**. Editing repetitive text can give much higher rates. Do not use edit throughput to predict new code generation.

For the 16-slot configuration without drafts, we measured a **581,008-position** shared KV8 pool at a 262,144-token context limit. With block drafting, 15 drafts and 512 rows, the pool held **501,904 positions**. These are allocation measurements. We also exercised the HTTP server with 16 slots, 1,024 rows, KV8 and `--draft block --drafts 127 --fuse nv`. On three short coding tasks distributed over 16 clients, 32 turns produced 10,240 tokens in 8.50 seconds (**1,204 tokens/s aggregate**). The second turn in each chat was a follow-up. Single HTTP requests on the same coding prompts decoded at **134–171 tokens/s**. A 126,156-token prompt with 24,150 cached positions took 17.6 seconds to first token. Full-length retrieval accuracy was not tested.

### Precision and limitations

We compared next-token distributions at 31 positions in a 512-token code sample with the same converted target in exact mode. The reference used 16-bit keys and values.

| Key / value bits | Mean KL divergence | Top token agreement |
|---|---:|---:|
| 8 / 8 | 0.000102 | 100% |
| 8 / 4 | 0.001692 | 100% |
| 4 / 4 | 0.012513 | 93% |

This small sample measures KV precision only. It cannot establish accuracy against the original BF16 checkpoint.
Fast low-precision verification can change greedy tokens. Across the three fast coding runs, 41 of 1,774 tokens exceeded the benchmark's numerical tolerance when checked against a single-row target replay on the same history.
With `--exact`, KV8 and 15 drafts, the first 384 tokens of two separate Rust and TypeScript runs had one top-token difference and none outside tolerance. These tests do not establish equivalence for sampling or long conversations.

## Files and provenance

| File | Decimal size | Source and changes |
|---|---:|---|
| `model.safetensors` | 18.23 GB | [Meta target at 4bc2b405](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B/tree/4bc2b4050e6e7ea0d989131dbe55d7eb5b1a72aa). Vok FP4 linear weights and FP8 output head. Text decoder only. |
| `drafter/model.safetensors` | 1.75 GB | [Meta assistant at f8417c12](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B-assistant/tree/f8417c127ef82fd30337acd210ea2a89c9f9f65c). Converted block drafter for the target above. |
| Tokenizer, template and configurations | 12.4 MB | Text assets from the same revisions. The converted target configuration identifies the Vok weight layout with `quant_method: gizstack`. |

Vok converted the original weights without additional training. This is an independent conversion.
The weights retain the upstream [Apache 2.0 license](LICENSE). Read the [Muse Glimmer Usage Policy](USAGE_POLICY.md) and the [original model card](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B) before deployment.

To check a complete local checkout with Git LFS objects downloaded, run `sha256sum -c SHA256SUMS.txt` at its root. The [checksums](SHA256SUMS.txt) cover both models and the text assets.
Report issues to [Vok](https://github.com/vok-sh/vok/issues) with the revision, GPU, driver, flags and a minimal prompt that contains no private data.
