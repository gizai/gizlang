# Serving a language model: Vok, vLLM and MAX

`suite.vok` measures three servers of the OpenAI chat API on the same GPU, the same model and the same client:
Vok (`vok-ai serve`, `tools/ai/main.vok`), vLLM and MAX. The suite starts each server in turn,
waits until `/v1/models` answers, warms it with four short chats, holds 1, 4 and 16 chats at once
(`bench/ai/llm/load.vok`), and stops it. The published table is in [docs/operations/benchmarks.md](../../../../vok/docs/operations/benchmarks.md).

## The model and the settings

- Qwen3-4B-Instruct-2507 from Hugging Face, in BF16 in every server: the weights, and the keys and values.
- Contexts of 2048 tokens. Each server's prefix cache is on (vLLM's and Vok's by default, MAX's with
  `--enable-prefix-caching`). Everything else is each server's default.
- A chat starts with a prompt of 512 words and asks twice for more. An answer is streamed and greedy, 256 tokens at most.

## Run

On a host with one NVIDIA GPU of 16 GB or more:

```sh
# Vok: the server (which converts too), the bench program, and the model converted once to BF16.
bin/vok build tools/ai/main.vok -o vok-ai
bin/vok build bench/ai/serving/suite.vok -o servingbench
hf download Qwen/Qwen3-4B-Instruct-2507 --local-dir models/qwen3-4b-2507
./vok-ai convert models/qwen3-4b-2507 models/q4b-bf16 --weights bf16 --head bf16

# vLLM and MAX, each in its own environment.
uv venv vllm-env && VIRTUAL_ENV=$PWD/vllm-env uv pip install vllm pip && vllm-env/bin/vllm download-kernels
uv venv max-env && VIRTUAL_ENV=$PWD/max-env uv pip install modular

export LLM_SERVE_VOK="./vok-ai serve $PWD/models/q4b-bf16 --port 8100 --slots=16 --context=2048 --kv=16"
export LLM_SERVE_VLLM="vllm-env/bin/vllm serve models/qwen3-4b-2507 --host 127.0.0.1 --port 8101 --max-model-len 2048"
export LLM_SERVE_MAX="max-env/bin/max serve --model-path models/qwen3-4b-2507 --host 127.0.0.1 --port 8102 --max-length 2048 --quantization-encoding bfloat16 --enable-prefix-caching"
./servingbench run              # --size quick: answers of 32 tokens
```

A subject without its `LLM_SERVE_` command has no values. `LLM_VERSION_VOK`, `LLM_VERSION_VLLM` and
`LLM_VERSION_MAX` name the versions in the published file.

## Speculative comparisons

Use the same checkpoint revision, weight and activation precision, KV format, context, cache policy and
requests. Keep graph optimizations enabled. For Qwen 3.5, enable native MTP in both engines, for example
`--drafts=3 --kv=16` on Vok and `--speculative-config '{"method":"mtp","num_speculative_tokens":3}'`
on vLLM. Retain the startup configuration and acceptance counters; a command line alone does not prove MTP ran.
Activate the vLLM environment, including its `bin` directory on `PATH`, and point `CUDA_HOME` at a toolkit
whose compiler and headers match. A startup failure is a missing result, not permission to disable MTP.

Bolt E4B is the Gemma 4 E family. Its official drafter is DFlash, not native MTP. On vLLM use the official
drafter and `--speculative-config '{"method":"dflash","model":"nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16-DFlash-NVFP4","num_speculative_tokens":7}'`.
Label each engine's drafting method. Do not compare a Q4_K_M target with a BF16 target as equal precision.

Set `LLM_LOAD_PROMPTS` to the JSON array in `../llm/prompts.json` for varied engineering prompts instead of
the synthetic filler. `LLM_LOAD_TRACE=1` records each request, text, reasoning, usage and timings after the
timed section. Verify these outputs and token counts before interpreting throughput. `LLM_METHOD` describes
the actual hardware, checkpoint revision, precision, context, cache and speculation settings in a suite run;
use `run --out FILE` to retain it. The suite records p95/p99 first-token and answer latencies, but its small
samples describe that run rather than production tail latency. Record cold starts separately from warm loads.

## Mixed chat, images and embeddings

`mixed.vok` drives one running Vok HTTP worker. Give the chat model first when starting the worker.
The driver warms all three routes, then sends eight chat requests with four clients. It repeats that
chat load with a burst of three image requests and eight embedding requests.

```sh
bin/vok build --fast bench/ai/serving/mixed.vok -o mixed
vok ai serve CHAT_MODEL z-image-turbo e5-small --host 127.0.0.1 --port 8100 --slots=4 --context=2048 --prefix=off
./mixed 8100 z-image-turbo e5-small
vok profile run -- ./mixed 8100 z-image-turbo e5-small
```

Use `profile query --kind counter` for `serving SSE gap ns` in the `chat only` and `mixed load` phases.
Gaps measure the time between content-bearing SSE events. An event can contain several tokens.
