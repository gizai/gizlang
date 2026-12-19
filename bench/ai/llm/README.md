# @vok/ai/llm on a real model

## Grouped FP4 projections

Run `./vok run --fast bench/ai/llm/linear.vok --experts 256 128 12` on a GPU with native NVFP4 matrix support.
The arguments select the expert count, rows per expert (a positive multiple of 64), and timed replays per sample.
This uses balanced synthetic routing, a 2048-wide input, a 512-wide gated activation and a 2048-wide output.
It checks the full output digest across tile sizes. Compare the hashes between builds too.
Alternate builds in both orders on an idle GPU. The event times include both projections and input conversion.
They exclude routing, the final weighted sum, other layers and server startup.

## Model and server measurements

For prompt edits use `speed FOLDER 1 8 --prompt-tokens=32760 --context=33024 --kv=8 --prefix=on --check-prefix`.
The timed prompt must read every token. The edit check compares its first generated token with a fresh read.
The server reports accepted drafts before clipping in `draft_kept` and after clipping in `draft_emitted`.
The corresponding metrics are `gizai_draft_tokens_kept_total` and `gizai_draft_tokens_emitted_total`.
The latter counts engine output before text decoding or client-side filtering.

`run.vok` measures `@vok/ai/llm/*` (ai/llm/) on a converted Hugging Face model: speed, the error of the GPU against
the host, and the quality of the stored keys and values. Its first lines list the commands.
`speed --tokens=24` bounds a decode smoke probe; the default is 128 tokens per request for the final measurement.
`VOK_DEVICE=cpu` runs the same speed command on the CPU. `--prompt-tokens=16` bounds prefill and its warmup;
the default is 1024. Set `VOK_THREADS` and process affinity alike for both sides of a CPU comparison;
for example, `VOK_DEVICE=cpu VOK_THREADS=4 taskset -c 8-11 ./llmrun speed FOLDER 1 --tokens=24 --prompt-tokens=16`.
The runtime owns the thread limit. Every host projection format shares one output-band policy, with at most one
task per available thread and Q8_0 scale storage reused within each task. A single decode row uses `Task.fill` to
copy each band into its final place; multiple rows interleave their output bands into row order. Norms and gated
activations write one buffer per result or task, without an array for every row or rotation block. Attention writes
its head results through the same `Task.fill` primitive. BF16, F16 and Q8_0 share stored row-pair SIMD products;
the half formats decode straight into registers. Q4/Q6 weights are prepared as output panels at CPU load, with one kept copy;
the host kernel reads the original inputs and applies each group scale after its dot product. Decode
still uses the same 16-token input, or the messages of `--prompts`. Record CPU work with `vok profile run` and select
`--phase decode1` in `vok profile top` to exclude loading, prefill and warmup.
CPU projections also name their format, output width, input width and row count as `llm cpu linear` spans.
CPU weight reads and panel preparation use `llm cpu load` spans with the same shape fields. Q4/Q6 panel preparation
uses eight row pairs per SIMD operation and divides large matrices over the existing pool, with at least 1 MiB
per task. Products load each four-input group with one bounded vector load. The shared multi-row kernel handles
two or four inputs together, so a one-draft CPU verification decodes each weight panel once.
AVX2 copies of the common `lookup` primitive keep 16-entry float tables in registers and use byte-plane shuffles
for 64-entry word tables. These lowerings preserve the baseline's index wrapping and table bits; AVX-512 retains
its own native permutations. The compiler marks each complete lookup with the contract in `compiler/layout.vok`;
`tools/cli/levels.vok` reads those regions in one pass per CPU copy. Portable semantics stay in the compiler.
Profile headers read clock anchors as exact i64 values, including on long-running hosts.
For example, `--phase decode1 --target 'span:llm cpu linear format=6'` selects the Q6 projection work across models.
`--rest-ms=20000` rests between warmup, timed batches and option sets.
`--max-temperature=95` samples hardware temperatures on a separate thread and stops at 95 C. A stopped run is
incomplete and supplies no final speed result. The option is also available in `linear.vok`.
`--prompts=bench/ai/llm/prompts.json` gives `speed` and `draftcheck` real user messages through the model's chat
template. The prefill rate still measures the fixed 1024-token filler. Without this option, decode uses filler too.
`--text=FILE` gives `prefill` and `speed` the text of a file to read instead of the filler. Use it for a model with
indexed attention or experts: its long prompts cost more on real text than on a repeated sentence.
Use `chat FOLDER TEXT 1024 0 --prefix=off --check-drafts` to check the timed greedy reply.
The benchmark runs a warmup first. After timing, it checks each emitted token against the target on that
reply's history. The reference pass does not count toward throughput. The check uses the same tolerance as
`draftcheck` and prints the largest relative gap. This measures agreement with the loaded target, not a
higher precision checkpoint.

`draftcheck FOLDER 32 8 --draft=block` checks all eight sequences against target-only GPU logits on each emitted
history, including when slots finish at different times. Both engines prefill the same matrix, with enough rows
for all prompts, to isolate decode from prefill chunk rounding. It reports non-argmax tokens and rejects gaps above
the engine tests' floating-point tolerance. Empty output or a run that verifies no drafts fails the check.
Pass `--prefix=off` or `--prefix=on` explicitly to repeat the greedy requests. A change in token IDs or
length fails the replay. The first differing position and the first target argmax mismatch are reported separately.
With an explicit prefix option, `--profile` compares five generations. For one request on one
GPU, `draftcheck --profile` also compares recurrent state bytes across five
target prefill runs. A mismatch reports the first different recurrent layer and fails the check.
`speed` reports end-to-end output throughput separately from the sum of each request's decode rate, measured from
its first emitted token to its last token or finish event. The `decodeN` result uses the latter. Earlier recorded
`speed` rates include prefill and use the older end-to-end definition; do not compare them as identical metrics.

## Run

Build the bench once, copy it to the GPU host, and run it there:

```sh
bin/vok build bench/ai/llm/run.vok -o $S/llmrun
bin/vok build tools/ai/main.vok -o $S/gizai
scp $S/llmrun $S/gizai gpu-host:/tmp/vok/llm/
ssh gpu-host 'cd /tmp/vok/llm && CUDA_DEVICE_ORDER=PCI_BUS_ID CUDA_VISIBLE_DEVICES=0 ./llmrun speed models/q27-4 1 4'
```

`vok ai convert` writes the model folder once and `vok ai kvcosts` measures its KV costs
([Language models](https://vok.sh/docs/platform/llm#convert-a-model)). `speed` and `profile` keep the kernel tunings in
`FOLDER/tune`.

`speed` and `needle` exclude saved chats from earlier runs. `speed` warms the selected prefill
path, clears the warmup chat, checks that the timed prefill reads every input token and disables reuse during decode.
`--prefix=on` also measures a second request with an edit 16 tokens from the end. Its cached and
recomputed token counts and elapsed time are separate from the initial prefill rate.
Add `--check-prefix` to compare the first greedy token after the edit with an untimed full read.
Compare the planned rows with the number of full prompt steps and graph hits. The server exports
these counters under `/metrics` along with host and pool snapshots and copy verification costs by width.
`speed` uses `--context` as a lower bound and raises it when the timed prompt or decode requests need more room.

`needle FOLDER TEXT TOKENS DEPTH --prompts=SHORT.json --tokens=128` queues the needle and one chat per JSON
array entry on the same engine. Use seven distinct entries for eight requests and set `--slots=8`.
It reports each request's TTFT, total output throughput, and short-chat p95 gaps before the needle's first token.
A delivery gap measures time between emitted groups; a token gap also counts zero for tokens emitted together.
The run fails if the needle is wrong, a reply is empty or unfinished, or the requested overlap is not measured.
These are engine timings, not HTTP or network timings. Rates use elapsed nanoseconds; displayed intervals are in
milliseconds. A mixed run does not publish a single-prompt prefill rate.

Every command takes the engine flags of `Model.engine` (`LlmEngine.EngineOptions`, the same in `vok ai chat` and
`vok ai serve`; [engine options](https://vok.sh/docs/platform/llm#engine-options) lists them): `--slots`, `--context`,
`--drafts` (0: none), `--draft`, `--lookup`, `--recall`, `--rows`, `--reserve`, `--kv`, `--prefix` and `--exact`. A
flag left out takes the best for the model and the device: the draft depth by GPU and slots, the KV format of least measured cost that fits
(`vok ai kvcosts`), the kernel tunings in `FOLDER/tune`. So one model's best options are the defaults, and an A/B is
one flag: `speed models/q27-4 1 8 --drafts=0` against `speed models/q27-4 1 8`.

The server is the product's: `gizai serve /ABSOLUTE/FOLDER[ ...] --port PORT` (`tools/ai/main.vok`, the `vok ai`
program) serves the models on 127.0.0.1 with the OpenAI chat API (`@vok/ai/serve`). A request names its model; the first
is the default, and its KV pool takes the memory the others leave. The engine flags apply; `--prefix=off` turns the
prefix cache off (no prompt takes back a slot's, a stored or a shared start). `load URL CLIENTS REQUESTS
[TOKENS PROMPT] [--effort=LEVEL]` holds that many chats at once through `@vok/ai/netops/hub`. `--effort=none` asks a reply
to skip its reasoning (the servers that think by default, such as MAX's Qwen 3.5, need it for the same work). It prints
the tokens a second, the median time to the first token, and the share of the later turns' prompt read from the
server's cache:

```sh
ssh gpu-host 'cd /tmp/vok/llm && CUDA_VISIBLE_DEVICES=0 ./vok-ai serve $PWD/models/q27-4 --port 8000 --slots=4 --context=8192'
ssh gpu-host 'cd /tmp/vok/llm && ./llmrun load http://127.0.0.1:8000/v1 4 16'
```

## Isolate a linear kernel

`linear.vok N K ROWS ITERATIONS` isolates codebook linears without downloading a model. It uses the engine's GEMM
tile candidates for the device, format and row count. It rotates eight independent
weights, checks each matrix candidate against GEMV, warms its graph and alternates candidates three times. Timing
events surround the whole graph. `minimum_GBs` counts the weight, input and output bytes once; it is not a DRAM
counter. `TOPs` counts useful multiply-adds on live rows. `--kernels` adds a separate kernel measurement. Keep other
GPU work off while comparing candidates. Unset `VOK_WORKERS`: it duplicates the whole program in processes.

AMD gfx11 codebook GEMMs choose one, two or four row tiles by measuring the model's independent weights. Four tiles
also decode weights into registers. A new tuning key replaces choices made before that path was available.
`vok profile resource SESSION gpu --kernels` shows registers, spills and resident workgroups. Graph profiles retain
the sum of the launches' declared work.
The linear benchmark marks `prepare`, `measure` and `finish`: use `--phase measure` to exclude loading and tuning
from the profiler's resource views.

## Results

A fine-tune of Qwen3.8-27B (`ukisai/Swift-1.5-Qwen3.8-27b`, converted with `--weights nv4 --head nv4`) with the
DFlash 2 block drafter (`incoai/Qwen3.8-27B-DFlash2`) on one RTX 5090 (32 GB, sm_120) with nothing else on it,
2026-11-11, `--slots=8 --context=262144 --kv=nv4`, the model folder new (no kept tunings):

| Measurement | Result |
| --- | --- |
| Prefill (`needle`, a fact at 50%, one run each), 1K | 14184 tokens/s (1078 tokens in 75 ms) |
| Prefill, 4K / 8K / 16K | 14460 / 14595 / 14146 tokens/s |
| Prefill, 32K / 131K | 13097 / 9097 tokens/s |
| Serving, 1 chat (`load URL 1 1 4096`, prompts8.json), three runs | 352, 353 and 349 tokens/s an answer (817, 738 and 1161 tokens); first token 41, 17 and 17 ms |
| Serving, 8 chats (`load URL 8 8 4096`, prompts8.json), three runs | 191, 235 and 221 tokens/s an answer (median); 750, 388 and 388 tokens/s over the wall time, which counts the tail of the longest answer |
| Start | loaded and warm in 48.2 s (warm-up 45.1 s); 742176 KV positions for the 8 slots |

The answer line of `needle` was kept for 1K, 16K and 131K: the fact was right in each. `speed` in the same session
gave 179 tokens/s at batch 1 and 561 at batch 8 on its filler prompt, whose drafts are kept less often.

Qwen3.8-27B in NVFP4 on the same card with MTP drafts and an earlier engine, 2026-11-04 (`suite.vok record`; the engine picks the number of
MTP drafts each step, and the keys and values of each layer that fit):

| Measurement | Result |
| --- | --- |
| Decode, 1 sequence | 142 tokens/s |
| Decode, 4 sequences | 682 tokens/s in total |
| Decode, 8 sequences (an engine of 8 slots) | 1024 tokens/s in total |
| Prefill, 1K-token prompt | 5476 tokens/s |
| Needle at 131K (a fact at 50%) | right; prefill 2881 tokens/s (45 s), decode after it 62 tokens/s |
| Needle at 500K | right; prefill 1177 tokens/s (425 s), decode after it 32 tokens/s |
| Serving, 8 chats of 8 turns at once (`load`, 8 slots of 8192, 256 tokens an answer) | 675 tokens/s; 116 tokens/s an answer; first token 593 ms, later turns 145 ms (92% of prompts cached); p95 of an answer 2.8 s; 23.2 of 32.6 GB |
| Serving, 1 chat of 8 turns (`load`) | 159 tokens/s (141 with 3 drafts a step always) |
| KV precision against 16 bits (`quality`, 2K tokens) | KL 0.00015 by layer from kv-costs (top 1 the same: 100%); all 4 bits 0.0047 (96%), all 8 bits integer 0.0175 (96%) |
| YaRN against no scaling (`quality`, 2K tokens) | factor 2: KL 0.0025 (100%); factor 4: 0.0068 (99%) |
| Decode by MTP drafts a step (`speed`, 1 and 8 sequences) | none: 75 and 514; 1: 125 and 844; 2: 125 and 843; 3: 207 and 1221; 4: 274 and 1076; 6: 333 and 1227; 8: 141 and 1086 |

Qwen3.8-27B (Qwen 3.5 architecture: 48 delta-rule and 16 attention layers, an MTP layer), linears in 4 bits and the
head in 6 bits, on one RTX 4070 Ti SUPER (16 GB, sm_89), 2026-10-19.

| Measurement | Result |
| --- | --- |
| Decode, 1 sequence (3 MTP drafts a step) | 95 tokens/s; a chat reply 96 (English), 92 (Korean) |
| Decode, 2 sequences | 197 tokens/s in total |
| Decode, 4 sequences | 357 tokens/s in total |
| Decode, 8 sequences (an engine of 8 slots; drafts where they give tokens faster) | 395 tokens/s in total (228 without drafts) |
| Prefill, 1K-token prompt | 1062 tokens/s |
| Prefill, 32.8K-token prompt (8-bit keys and values) | 862 tokens/s (38 s); decode after it 35 tokens/s |
| Prefill, 65.6K-token prompt (4-bit keys and values) | 700 tokens/s (94 s); decode after it 29 tokens/s |
| KV positions in 16 GB (RTX 4080, `serve`, 2026-10-20) | 4 slots: 103.6K at 4 bits, 135.8K at 4/2 bits; 1 slot: 119.7K at 4 bits (before: 4 slots 49.2K at 4 bits) |
| Needle (a fact at 50% of 32K and 65K, at 20% of 16K Korean) | right in each |
| Serving, 8 chats of 3 turns at once (`load`, 8 slots of 4096) | 186 tokens/s; 71% of the later prompts from cache, their first token after 653 ms |
| Serving, the same 8 chats on 4 slots of 8192 | 188 tokens/s; 75% of the later prompts from cache (starts kept on the host) |

On an Apple M5 Pro (48 GB unified memory, Metal, 38.3 GB for the GPU), 2026-10-21:

| Model | Measurement | Result |
| --- | --- | --- |
| Qwen3.8-27B, 4 bits | Decode, 1 sequence (3 MTP drafts a step) | 30.7 tokens/s |
| Qwen3.8-27B, 4 bits | Decode, 4 sequences | 51.9 tokens/s in total |
| Qwen3.8-27B, 4 bits | Prefill, 1K-token prompt | 111 tokens/s |
| Qwen3.8 Flash Next (125B MoE), 4-bit experts read from the SSD | A chat reply of 300 tokens, its experts cached | 21.7 tokens/s |
| Qwen3.8 Flash Next | Serving, 1 chat of 6 turns (`load`, 200 tokens an answer) | 13 tokens/s an answer (median); first token 4.8 s, later turns 0.93 s |
| Qwen3.8 Flash Next | Prefill, 1K-token prompt | 177 tokens/s |

Vok and MAX 26.6 on the same host, the same bf16 model and the same client (`load`, 128 output tokens, 256-word
prompts, several turns; no drafts, no reasoning, `--effort=none` on MAX). Qwen3.5-0.8B, RTX 4080 SUPER, gpu-host GPU 0,
2026-10-21. Two runs each:

| Measurement | MAX 26.6 bf16 (prefix cache forced off for this architecture) | Vok bf16, prefix off | Vok bf16, prefix on |
| --- | --- | --- | --- |
| 1 chat, tokens/s in total | 257, 263 | 244, 264 | 273, 290 |
| 1 chat, median tokens/s of an answer | 300, 300 | 304, 303 | 304, 304 |
| 1 chat, median first token | 129, 35 ms | 296, 41 ms | 157, 40 ms |
| 4 chats, tokens/s in total | 574, 578 | 719, 777 | 894, 407 (second run: 4.6 s tail) |
| 4 chats, median tokens/s of an answer | 167, 172 | 222, 236 | 273, 262 |
| 4 chats, median first token | 62, 48 ms | 158, 95 ms | 112, 126 ms |
| Prompt tokens from the cache | 0 | 0 | 97% (1 chat), 96% (4 chats) |
| Output tokens (1 chat, 4 chats) | 892, 1820 | 942, 1890-1897 | 942, 1897-1923 |

At one chat the two are even. At four chats, without the cache, Vok is 1.25-1.35 times faster in total and 1.3-1.4
times faster per answer. Vok writes about 5% more tokens per answer, which favours it in the total. The cache adds
more, and that row is not a like-for-like comparison.

The three servers on Qwen3-4B are the `ai/serving` suite (bench/ai/serving), published in docs/operations/benchmarks.md.

Gemma 4 12B on the same GPU, with the `ai/serving` client (`LLM_SERVE_VOK="./vok-ai serve $PWD/models/gemma4-12b-q4 --port 8100
--slots=16 --context=2048 --kv=16"`, the model converted with the default 4-bit linears and 6-bit head), against vLLM 0.32 on the
4-bit weights, 16-bit activations model in compressed-tensors (`w4a16`), contexts of 2048, 2026-10-24:

| Measurement | Vok | vLLM |
| --- | --- | --- |
| 1 chat, median tokens/s of an answer | 75 | 66 |
| 1 chat, median first token | 201 ms | 174 ms |
| 4 chats, tokens/s in total | 211 | 213 |
| 4 chats, median first token | 607 ms | 514 ms |
| 16 chats, tokens/s in total | 412 | 453 |
| 16 chats, median tokens/s of an answer | 29 | 36 |
| 16 chats, median first token | 1661 ms | 1501 ms |

Ornith 1.5 9B (`ornith-1.5-9b`: Qwen 3.5 architecture, 24 delta-rule and 8 attention layers, an MTP layer), linears
in 4 bits and the head in 6 bits, on one RTX 4060 Laptop GPU (8 GB, sm_89, a desktop holds 0.8 GB of it), 2026-11-12.

| Measurement | Result |
| --- | --- |
| Decode, 1 sequence (`speed`; MTP drafts, 56% kept) | 193 tokens/s (51 without drafts in a chat reply) |
| Decode, 2 sequences | 359 tokens/s in total |
| Prefill, 1K-token prompt, steps of 2048, 1024, 512 and 256 rows | 1532, 1532, 1530 and 1492 tokens/s |
| GPU memory free after the engine, steps of 2048, 512 and 256 rows | 856, 1398 and 1470 MiB |
| KV positions (`serve`, no option: 4 slots, each chat up to the whole pool) | 122.5K at 4 bits |
| KV positions (`serve --context=32768`) | 101.5K at 4 bits (33.1K at 8 bits with steps of 2048 rows) |
| KV positions (`serve --context=65536`) | 66.7K at 8 and 8/4 bits; `--kv=4`: 118.1K |
| Its block drafter (`ornith-ai/Ornith-1.5-9B-DFlash`, 16-token blocks, five sliding layers and one full, 0.76 GB in 4 bits), 2026-11-13 against MTP on the same card | `speed`: 90 against 122 tokens/s for 1 sequence, 162 against 357 for 4; `chat`, 400 tokens of code: 139 against 116; of prose: 50 against 82. Not used: MTP is the default |
| Serving, 1 agent of 6 turns, each a tool output of 1500 words (`load`, `LLM_LOAD_GROW=1500`, 4 slots of 65536) | 94 tokens/s over all; later turns' first token after 3.3 s (3.7K new prompt tokens); 409 tokens/s an answer |
| Serving, 2 such agents at once | 95 tokens/s over all; first token after 3.6 s; 314 tokens/s an answer; no failure |

### Qwen 3.5 4B comparison audit (2026-10-25)

The earlier FP8 speedup table is withdrawn. The retained vLLM logs include
`speculative_config=None` and `enforce_eager=True`; they do not establish a comparison with MTP enabled
in both engines. A checksum of Vok's filler workload does not establish equal outputs across engines
or a chat generation rate. Reruns must use the same checkpoint revision, precision, KV format, tokenized
prompts, output limits and cache policy, with MTP active in both engines and its acceptance counters retained.
Keep vLLM's graph and compilation optimizations enabled. Publish the raw measurements and configuration in
the serving suite's result file before making another speedup claim.

### Qwen 3.5 4B, MTP enabled on both engines (2026-10-25)

Measured directly on an RTX 4080 16 GB (GPU 1, sm_89), sequentially, with the same checkpoint family,
BF16 weights and KV, 2,048 context positions, 16 serving slots, greedy `temperature=0`, seed 42, three MTP drafts,
64 output tokens per request, and identical user prompts (`bench/ai/llm/prompts.json`). vLLM **0.31.0** served the
original BF16 Hugging Face checkpoint with `--speculative-config '{"method":"mtp","num_speculative_tokens":3}'`,
CUDA graphs and compilation enabled (not `--enforce-eager`). Its logs report 51 drafted and 35 accepted tokens
in an earlier test request; MTP was active. Vok served its BF16-format converted copy with
`--drafts=3 --kv=16 --prefix=off`; neither client's recorded prompt usage reported cached tokens.
Both servers were called by the same `bench/ai/llm/load.vok` streaming client, with 3 turns per chat; requests
were `3`, `12`, `24` for 1, 4, 8 concurrent chats. Runs are short and their p99 values are illustrative only.

| Chats | vLLM: output / wall | vLLM tokens/s | Vok (warmed): output / wall | Vok tokens/s | Ratio |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 181 / 1635 ms | 110 | 173 / 1139 ms | 151 | 1.37x |
| 4 | 757 / 2293 ms | 330 | 749 / 1870 ms | 400 | 1.21x |
| 8 | 1514 / 2623 ms | 577 | 1498 / 2152 ms | 696 | 1.21x |

These are **API throughput** results, not time per token for a single response. Output token counts differ:
models were not bit-identical (even the first arithmetic answer was correct in both). The workloads match in
prompts and decoding settings, not exact token sequences. vLLM's prefix cache was enabled but recorded no hits;
Vok's was disabled. Direct quality parity across a broad dataset was not established.

The first Vok server run **after initial model warm** fell to 158 tokens/s (4 chats) and 229 tokens/s (8 chats),
with task stalls of 2.7--4.3 seconds while extra kernel shapes were prepared. To cover mixed-length requests,
`Engine.warm` now warms short, varied prompt sizes at 4 and 8 concurrent slots through the **same engine path**.
On a restarted server with that change, the first 1 / 4 / 8-chat runs gave 132 / 373 / 688 tokens/s;
model warm took 19.1 seconds (the earlier server took 41.7 seconds). This is one before/after pair, not proof
that all cold-start stalls are eliminated. Steady throughput on the initial server was 151 / 400 / 696 tokens/s.

For reproduction: the model server is `gizai serve /MODEL --port 18103 --slots=16 --context=2048 --kv=16 --drafts=3 --prefix=off`,
and the common client is `LLM_LOAD_PROMPTS="$(cat bench/ai/llm/prompts.json)" load-llm
http://127.0.0.1:18103/v1 CLIENTS REQUESTS 64`. Repeat with `CLIENTS REQUESTS` = `1 3`, `4 12`, `8 24`.
Run each engine alone on the same GPU, preserve logs of MTP activation and errors, and measure more repetitions
before claiming a population-level speed ranking.

### Gemma 4 E / Nemotron 3.5 Bolt Q4 (2026-10-25)

The same existing Gemma 4 family now accepts E4B layer inputs and shared KV in its normal CPU/GPU and GGUF
conversion paths; it does not use a separate inference engine. On the same RTX 4080 (GPU 1), the Q4
`Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf` conversion generated `323` for `17 times 19`. A single-process
**engine-only** benchmark (128 tokens/request, KV16, drafts 0) measured 139 / 510 / 812 output tokens/s
at batch 1 / 4 / 8. It is **not** a vLLM or DFlash head-to-head: no equivalent Bolt precision and
speculative-decoder vLLM run was validated. The apparent GPU-test-only failure (~0.49 relative error) was
actually on the AMD Radeon gfx1151 HIP backend. Its packed 4-bit `gemmWordsKernel` wrote contiguous rows even
when the layer-input gate projection required a strided result. `gemmProgram` now selects this specialized
kernel only for contiguous outputs and otherwise uses the existing stride-aware general GEMM. No duplicate
execution path or vendor-specific fallback was added. On AMD HIP the four layer hidden states now agree with
the host within about 0.0006, and prefill/decode within 0.0004 (KV16). The GPU test suite passes all 24 tests;
the E4B KV16, KV8 and KV4 cases run separately to respect the test runner's 10-second limit.
This verifies the tiny-model regression, not every large-model output or vLLM/DFlash performance claim.

A bounded retry on 2026-10-26 with vLLM 0.31.0, the official Q4_K_M file, its Hugging Face
config through `--hf-config-path`, and the official DFlash drafter failed before model loading.
The speculator-config detection passed the GGUF weights path to `PreTrainedConfig.get_config_dict`
and tried to parse it as JSON. The installed vLLM 0.31.0 build also has no `gguf` load format
(its loader table lists none), so even a successful config read would not load the file. Neither
the target nor the drafter ran, so this attempt supplies no throughput or latency comparison.
A BF16 or FP8 run cannot stand in for this Q4_K_M comparison.

Flash's expert cache took 13833 of its 24624 experts (56%) in the GPU memory left; a cold reply read 12078 experts
(30.6 GB) from the SSD in 17.4 s. `speed` gives 0 tokens at batch 1 for Flash: the model ends the filler prompt at once.

Quality of the stored keys and values against 16 bits (`quality`, 8K tokens, every 16th position scored):

| Text | Bits | -log p of the next token, by 2K block | KL | Top token agrees |
| --- | --- | --- | --- | --- |
| docs/reference/language.md | 8 | within 0.001 of 16 bits | about 2e-5 | 99-100% |
| docs/reference/language.md | 4 | 1.860, 1.535, 1.589, 1.778 (16 bits: 1.867, 1.529, 1.577, 1.774) | 0.004-0.007 | 95-97% |
| a Korean document | 4 | 2.053, 2.000, 1.506, 2.194 (16 bits: 2.042, 2.025, 1.484, 2.231) | 0.004-0.009 | 94-96% |
| docs/reference/language.md (2026-10-20) | 4/2 | 1.856, 1.550, 1.793, 1.529 (16 bits: 1.868, 1.529, 1.751, 1.561) | 0.033-0.035 | 88-93% |
| docs/reference/language.md (2026-10-20) | 2 | 1.884, 1.639, 1.910, 1.550 | 0.068-0.107 | 83-89% |

8 bits keep the model's output. 4 bits double the context at a small cost, so the engine takes the formats in which
the most whole contexts fit at 4 bits or more (one a slot at most; the slots share the pages). It takes no format
below 4 bits itself (2-bit values: 6 times the KL of 4 bits): where one whole context does not fit at 4 bits, the
cache holds what fits, and `--kv` asks fewer bits. Codes take the range with the least squared error (at 4 bits the same KL as the whole range: 0.004-0.006).
`--kv=FORMAT` sets the format (16, 8, 4, 4/2, 2).

Decode at 60K positions (`prefill models/q27-4 1 8 60000`, RTX 4080, 4 bits): 30.3 ms a step, attention 7.4 ms. Before
the attention took more splits (256 blocks, not 64): 35.6 ms, attention 12.9 ms.

The delta rules' states are BF16 on a GPU (72 MiB a slot, not 144). Read 4 rows a step (`quality` at 8K tokens, 16-bit
keys and values), -log p by 2K block was 1.868, 1.529, 1.757, 1.555 against 1.868, 1.529, 1.751, 1.561 with F32 states.

A draft reads an eighth of the head (Engine.draftBlocks). With the first 32768 tokens only (a prefix of the BPE
vocabulary), Korean drafts were kept 23% of the time and a reply ran at 56 tokens/s; the whole head kept 55% at 75
tokens/s. The table also takes the blocks of the tokens read, and keeps 58% at 92 tokens/s (English: 62% kept with the
whole head and with the table, 82 and 96 tokens/s).

### Ornith 1.5 9B on an RTX 4060 and on a Radeon 8060S (2026-11-13)

Ornith-1.5-9B (`ornith-ai/Ornith-1.5-9B`) converted with `--weights 4 --head 6` (folder `q4-6`), with a DFlash drafter
converted from `ornith-ai`'s DFlash folder (6 layers, hidden 4096; `--draft=block` reads `drafter/`). Each
`llmrun` runs with the default flags: no device variable, no `--kv`, no `--drafts`. The commands:

```sh
./llmrun speed FOLDER 1 4 --draft=mtp        # and --draft=block: decode tokens/s at 1 and 4 sequences
./llmrun speed FOLDER 1 --draft=mtp          # the 1-sequence runs
./llmrun chat FOLDER "PROMPT" 400 --draft=mtp  # and block: "decoding N tokens/s" of 400 new tokens
```

- Code prompt: a Python function that parses a CSV file of orders and returns revenue per customer per month, with
  type hints, docstrings and unit tests. Prose prompt: five short paragraphs on closing the books at month end.
- The binary is built from commit `29688675c` plus uncommitted changes to the JSON scanner, which are not in the
  repository, so these numbers do not come from a committed build. The same binary runs on both machines.
- RTX 4060 Laptop (8 GB, sm_89, CUDA), with the other GPU users stopped: one run each.
- Radeon 8060S (gfx1151, 48 GB RAM, ROCm 7.2.1): one run each, except the 1-sequence MTP run,
  which was repeated three times after the first run's 33 tokens/s (kernel tuning on that first run).

| Measurement | RTX 4060, MTP | RTX 4060, block | Radeon 8060S, MTP | Radeon 8060S, block |
| --- | --- | --- | --- | --- |
| Decode, 1 sequence | 113 tokens/s (92 of 216 drafts kept) | 89 (96 of 368) | 80, best of three: 76, 80, 77 (89 of 212 kept) | 62 |
| Decode, 4 sequences | 342 tokens/s | 159 | 270 | 136 |
| Chat, code, 400 tokens | 131 tokens/s (285 of 438 kept) | 148 (325 of 546) | 117 (284 of 436) | 81 (311 of 422) |
| Chat, prose | 86 tokens/s (129 of 240) | 49 (1 of 10) | 80 (134 of 254) | 45 (6 of 10) |

- CPU (Ryzen AI MAX+ 395, 16 cores, host otherwise idle, 2026-11-13): `speed` stops when it creates the
  engine (R004 at `bench/ai/llm/run.vok:136`, the engine is `none` without a GPU). `--draft=block` refuses, because
  it needs the model on one GPU (`ai/llm/model.vok:427`). A 400-token MTP chat for the code prompt did not finish in
  25 minutes (815% CPU, 6.6 GB resident, no tokens printed), so it was stopped. The prose and block chats were not
  run. No CPU number is recorded. On the RTX 4060 host, CPU chats were stopped under load (load 36 on 16 cores), with no number.
- A first run after a fresh build is slower until its kernels are tuned. Read the first number of a new folder with
  that in mind.

## GGUF files and the codebook sample (CPU, 2026-11-12)

Qwen3.5 0.8B on the CPU path, `quality FOLDER TEXT 1024 --kv=16 --exact` on the first 1024 tokens of
`docs/guides/llm.md`. On an RTX 4070 Ti SUPER (2026-11-12) the same conversion gives -log p 2.987, its logits are
the host's (`check`, 256 tokens: relative difference 0.012 after the prompt and 0.017 after a decode step, the
same top token), and a short answer decodes at 875 tokens/s (a fast build; no tuned run).

| Conversion | -log p |
| --- | --- |
| The original at `--weights 4 --head 6` (rotated, codebooks) | 3.159 |
| `Qwen3.5-0.8B-Q4_K_M.gguf` (unsloth), blocks kept, unrotated, converted in 6 s | 2.981 |

- Against the original at 8 bits, the next-token KL a position on three texts of 27 to 38 tokens is 0.00 to 0.12 for
  the GGUF conversion and 0.00 to 1.6 for the 4-bit one (6.6 at a chat's first position).
- Greedy answers of the GGUF conversion and of the 8-bit original agree on three questions.
- Qwen3 0.6B files answer "17 x 19 = 323" from `Q4_K_M` and `IQ4_XS`; `IQ3_XXS` (16 s to convert) writes coherent
  text. `IQ2_M` and `IQ1_M` runs were not read. IQ4_NL is checked only against reference values in `tests/sdk/gguf`.
- The codebook's row sample (256 rows, every fourth block, against 64 whole rows), 16 linears: the same mean error;
  the worst linear's error over a fit on all its values 7.2% to 2.0% at 4 bits, 1.2% to 0.8% at 3 bits.
- `--sensitive`: its -log p gain is not measured.
