---
description: "Profile Vok AI LLM inference and training: semantic stages, roofline throughput, PCIe transfers, MoE tier residency, CSA2/MLA/mHC attribution, and the llm profiler plugin."
---
# AI and LLM profiling

`vok profile` automatically loads Vok's domain profiler entry (`tools/perf/main.vok`), which composes the modular
core profiler in `vok` with both the standalone GPU plugin (`@vok/tools/perf/gpu/plugin`) and Vok's LLM plugin
(`tools/ai/profile.vok`) whenever it runs in a paired workspace (or when `VOK_PROFILE_RUNNER` points to
`tools/perf/main.vok`). The core profiler stays generic and host-only; GPU profiling lives in `tools/perf/gpu/` and all
LLM, MoE, PCIe, and roofline attribution lives in the `ai-llm` plugin.

Verify that both plugins are active:

```sh
vok profile capabilities --text
```

Look for `plugin.gpu` (`gpu, gpu-kernels, gpu-roofline`) and `plugin.ai-llm` (`llm, moe, gpu-roofline, pcie`).

When profiling an LLM workload, `vok profile resource SESSION gpu` is also automatically enriched with an `llmSummary`
section (top stage, stage share, PCIe bytes & GB/s, MoE tier hit-rate & swaps, max context tokens) via `SectionPlugin`.

## LLM resource view

```sh
vok profile resource SESSION llm --text
vok profile resource SESSION llm --phase prefill
vok profile resource SESSION llm --phase decode --limit 25
```

`resource SESSION llm` aggregates a recording into model-tuning dimensions:

- **Semantic stages (`stages`)**: rolls up GPU kernels and declared roofline work (`Gpu.work`) into first-principles
  stages with time, share %, launches, bytes moved, ops, achieved GB/s, and achieved TOP/s:
  - `moe` (routing, expert units, combine, `gemv upsilu`, `gemv units`, packed MoE `gemmp_nv_us`/`gemmp_nv_u`, gather, expert bias)
  - `csa2` (compressed sparse attention: `csa2_comp_pool`, `csa2_store_comp`, `csa2_ix_score`, `csa2_cand_blocks`, `csa2_topk_idxs`, `csa2_flash_sparse`, `csa2_rope_warp`)
  - `mla` (multi-head latent attention: `mla_store_kv`, `mla_rope_q`, `mla_gather_c`, `mla_attend`, `mla_finalize`)
  - `hc` (hyper-connections and Sinkhorn mHC: `hcnorm`, `hcmix`, `hcact`, `mhc_sinkhorn`, `mhc_proj_v3`, `mhc_pre_v3`, `mhc_prenorm`, `mhc_post_v2`, `inject`)
  - `gdn` (gated delta rule, short convolutions, gated norm)
  - `qsa` (sparse attention, flash attention, RoPE, score/index/pick/join)
  - `draft` (speculative block drafter kernels: `llm block *`)
  - `ple` (per-layer embeddings and hashed n-gram / engram tables)
  - `head` (LM head, logits, vocab projections with >= 65536 rows such as DeepSeek 129280, candidate selection, argmax, top-k, sampling)
  - `gemm` (dense GEMM / GEMV / NVFP4 linear kernels)
  - `norm` (RMSNorm / LayerNorm)
  - `other` (remaining kernels)
- **Kernel families (`families`)**: rolls up kernel launches by 2-word family prefix (`llm gemmnv`, `llm sparse_mma`,
  `llm smallunits`, ...).
- **Host/GPU step overlap (`steps`)**: wall vs GPU time and host gaps for `llm prefill`, `llm decode`, and `llm block`
  spans, alongside inter-kernel stream gaps (`launchGap`) and recorded graph coverage (`graphedPct`).
- **PCIe transfers (`pcie`)**: separates `GPU_COPY` events into `h2d`, `d2h`, and `other` directions with total bytes,
  copy time, host-blocking copy stalls, achieved GB/s, and share of GPU busy time.
- **MoE tiering and context (`moeTier`)**: summarizes `llm moe tier hit pct` (mean/min/max/last), `llm moe tier swaps`,
  `llm moe tier swap` span durations and bytes, and `llm context tokens` (steps, max, last).
- **Callers (`callers`)**: launch stack attribution skips `ai__tensor__`, `ai__tile__`, and `ai__netops__` wrapper
  frames so model layers, attention, norms, and MoE launchers appear under their own function names.

## Compare two LLM runs

```sh
vok profile compare BASE NEW --measure llm --text
vok profile compare BASE NEW --measure llm --phase decode
```

`compare BASE NEW --measure llm` diffs GPU busy time, CUDA/HIP graph coverage, inter-kernel launch gaps, PCIe bytes and
copy time, semantic stages, kernel families, and recorded graph p50 latencies side by side.

## Causal diagnosis in `explain`

When a session contains LLM telemetry, `vok profile explain SESSION` ranks domain causes alongside core CPU/GPU/I/O
causes:

- `llm:stage`: flags the dominant semantic stage and calls out roofline under-utilization when its achieved GB/s or
  TOP/s trails the session's peak stage.
- `llm:pcie`: flags PCIe transfer overhead, synchronous host-blocking copy stalls, or low MoE tier hit rates (< 80%).
- `llm:launch-gap`: flags inter-kernel gaps or `llm prefill`/`llm decode` host step gaps and low graph coverage.
- `llm:draft`: flags speculative drafting overhead (`draft` stage or `llm block drafts` span >= 15% of LLM GPU time).

## Model and benchmark notes

- **AMD gfx11 codebook tuning**: codebook tuning on AMD gfx11 compares warmed graph replays; kernel profiling
  (`VOK_PROFILE_GPU=kernels`) keeps individual launches, so warm and save tuning before collecting kernel times.
- **Block drafting spans**: block drafting records input preparation (`llm block inputs`), device execution with
  readback (`llm block device and readback`), and host candidate selection (`llm block selector`) under `llm block drafts`.
- **LLM speed and `needle` benchmarks**: the LLM speed benchmark marks `loading`, `warmup`, `prefill`, `rest`, and each
  decode batch as phases. The `needle` benchmark separates `load`, `prepare`, `warmup`, `prefill`, and `decode`, and
  marks the interval before the needle's first token `mixed` when running with short peers. Use
  `vok profile resource SESSION llm --phase prefill` (or `--phase mixed`) for graph and stage times by step shape.
- **Ada long-history Flash and KV4**: on NVIDIA Ada, `flash-ada` in a graph name marks eligibility for long-history
  Flash. In a kernel profile, `llm flash copy` identifies the staged KV4 loader. Use `prefill FOLDER ROWS STEPS AFTER`
  separately for kernel timings after a fixed history, with `--phase kernels`.
- **Sequence length counter**: `vok profile query SESSION --kind counter --where 'name=llm context tokens'` shows the
  longest sequence in each GPU step, including incoming rows, even when a graph is replayed. This is a sequence length,
  not the number of keys that a windowed layer reads.
- **Roofline declarations**: LLM GEMV and GEMM launches declare useful operations and minimum input/output bytes via
  `Gpu.work`. Their `rates` show useful TOP/s and minimum GB/s, not measured DRAM bandwidth: caches, tiled rereads, and
  split sums change physical traffic. Graph recordings keep the sum of their launches' declared work and use two timing
  events for a whole replay so event pairs do not perturb small kernels.
