# The agent harness on Terminal-Bench 2.1

`suite.vok` compares two agent harnesses on the same model, containers, tasks and time limits: the agent loop of
Vok (`@vok/ai/agent`, in `bench/agent/tbench.vok`) and Codex CLI (`codex exec`, run in the same container). The
published table is in [docs/operations/benchmarks.md](../../../../vok/docs/operations/benchmarks.md).

A run takes hours on a Docker host, so the suite does not start one: `measure` reads the `results.jsonl` that the runner
wrote. Each run is one folder, and each measured value names its folder in an environment variable.

## The task and the settings

- Terminal-Bench 2.1: 89 tasks, one trial each. Each task is a container with its instruction and the tests that score
  it. The harness works in the container until it finishes or the time limit of the task's `task.toml` ends; then the
  tests write the reward, 1 or 0.
- The model is gpt-6-luna through the OpenAI Responses API (`AI_API=responses`). Both harnesses run at the same reasoning
  effort, `medium` or `xhigh`, set with `--effort` (for Codex: `-c model_reasoning_effort=`).
- Vok: one bash tool and a short instruction. Its runs keep the Responses API's encrypted reasoning and send a
  prompt cache key per conversation (see [Agents](https://vok.sh/docs/platform/agent#responses-api-and-caching)).
- Codex CLI: `codex exec --json` with its own configuration, in the container. Its tokens are the ones its completed turns
  report.
- Four parallel trials per harness on one Docker host.

## Run

On a host with Docker, a clone of the task folders (each task has a `task.toml`) and the two harnesses' programs:

```sh
# The runner, built with the toolchain.
bin/vok build bench/agent/tbench.vok -o tbench

# Vok's harness: the model's account in the environment (never in a file that is committed).
export AI_URL=https://api.openai.com/v1 AI_MODEL=gpt-6-luna AI_API=responses AI_API_KEY="$OPENAI_API_KEY"
./tbench vok TASKS --parallel 4 --effort medium --out runs/vok-medium

# Codex CLI in the same containers: its binaries, config folder and key file on the Docker host (see the runner's header).
TB_CODEX=... TB_CODEX_HOME=... TB_CODEX_ENV=... ./tbench codex TASKS --parallel 4 --effort medium --out runs/codex-medium

# The suite, with the folders of the runs (and the harnesses' versions).
bin/vok build bench/agent/terminal/suite.vok -o agentbench
export TBENCH_VOK_MEDIUM=runs/vok-medium TBENCH_CODEX_MEDIUM=runs/codex-medium
export TBENCH_VERSION_VOK=... TBENCH_VERSION_CODEX=...
./agentbench run                # the values of each run; `agentbench list` shows the items
```

`TBENCH_<HARNESS>_<EFFORT>` is `TBENCH_VOK_MEDIUM`, `TBENCH_CODEX_XHIGH` and so on. A value whose folder is not set, or
whose run lacks a number the value needs, is left out and the suite says why.

The cost needs the cached input tokens. A run whose `results.jsonl` does not count them takes them from its logs, where
each completed turn prints `cached_input_tokens`.

The published file is written by `record` in a source checkout. The runs were made on the Docker host, so name that
machine with `VOK_BENCH_MACHINE`; the row's date is the day of the record.

```sh
VOK_BENCH_RECORD=bench/results VOK_BENCH_MACHINE="AMD Ryzen 9 7945HX (32 threads), 62 GB, Docker, Linux 6.17" \
    ./agentbench record
```
