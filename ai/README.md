# @vok/ai

Compute and models for Vok: tensors, network operations, autograd, networks, tokenizers, LLM inference,
diffusion, video (LTX), ONNX, the AI client and classical ML. One program runs them on the CPU, a GPU or an NPU.

```ts
import * as Tensor from "@vok/ai/tensor/core";
import * as Llm from "@vok/ai/llm/model";
```

- `@vok/ai/NAME` is `ai/NAME.vok`. Packaged into modular `@vok/*` components: `@vok/ai-core` (lean GPU compute/tensor/tokenizer core), `@vok/llm` (LLM inference/serve/chat, zero `fs`/`model`/multimodal deps), `@vok/ai-ml` (classical ML/ONNX/autograd), `@vok/ai-agent` (agent tools/MCP/A2A), `@vok/ai-train` (pretraining/written memory), and `@vok/ai` (diffusion/vision/video/3D).
- The layout:
  - `ai/*.vok`: weight formats (`quant`), autograd (`grad`, `nn`), tokenizers and the local model API (`ai`).
    `catalog` owns model names and artifacts. `chat` owns admission and token output. `host` runs worker services
    and `serve` exposes the OpenAI API. Desk owns Studio.
  - `ai/tensor/`: tensors (the Tensor and its CPU math, random tensors, fused chains, GPU kernels, matrix-core
    products, GPU reductions).
  - `ai/netops/`: network operations (rows, linears, attention, convolutions). `ai/tile/`: tile kernels (the IR,
    its analysis, code generation, the CPU runner and the launch). `ai/video/`: frames, codecs and audio.
    `ai/onnx/`: model import and the tensor graph runtime. The TFLite reader lowers to that runtime.
  - `ai/written/`: weights written, not trained: a memory written one fact at a time (recursive least squares), its
    editor of a trained GPT, and a GPT of written weights that holds facts and follows chains of them.
  - `ai/parts/`: the parts that model families share (the stack that places every model's blocks by the card's
    memory, DiT blocks, VAEs, audio codecs, the step cache,
    flow schedules, frame preparation, wav2vec).
  - `ai/models/NAME/`: a pretrained model or family. Reusable model components such as Pi3X and MediaPipe
    can be used by other families. A registered family has a `family.vok` that gives `family()` (`@vok/ai/family`):
    the models it serves by name, and what it
    does with them: its files (`fetch`, `here`), an image engine (`image`), a video engine (`video`), a
    speech-to-text engine (`transcriber`), an image classifier (`classifier`), a worker service (`worker`: a `Service` of `@vok/ai/host`, which serves
    one or several in a process). Local media fields are values of `options.Field`.
    `ai/models/registry.vok` lists every family; `vok ai registry` writes it.
  - `ai/llm/`: LLM inference: the architectures, the conversion, the model, the engine and its kernels, vision,
    sampling, encoders, conditioning for diffusion models, the NPU backend and the grammars.
    `ai/llm/learn.vok` trains a model from nothing in a form
    the engine runs (Qwen3's) and writes it as a Hugging Face folder.
  - `ai/tasks/`: the image, video and speech-to-text tasks over the models (`Painter`, `Filmer`,
    `Transcriber`), image classification (`Classifier`, and the one made of an ONNX graph), the video jobs
    that need no model (`enhance`: RTX Video and frame interpolation) and BFL's
    prompt upsampler. `ai/agent/`: MCP, A2A, connection protocols, web research and isolated
    code execution. Hosts supply network admission, credentials and VM paths; product state stays in Desk or its host.
    `ai/ml/`: classical ML.
- A folder of modules has no entry module: import the module that owns a name (`@vok/ai/llm/model`, `@vok/ai/tile/ir`).
- Compute depends on `vokhw` and the SDK. The application-facing agent and model packages declare their own
  dependencies in [PACKAGES](../structure/packages).

## Add a model family

1. Make the folder `ai/models/NAME/` with its model code (`model.vok` and others) and `family.vok`:

   ```ts
   import {Family} from "../../family.vok";

   export function family(): Family {
       return {
           entries: [{ name: "my-model", repo: "owner/name", kind: "image", bits: { layers: 8, head: 8 }, about: "..." }],
           image: (hub, e, gpu) => painter(hub, e, gpu)
       };
   }
   ```

2. Run `vok ai registry` in the repository. It writes `ai/models/registry.vok` again; commit it with the folder.

No other file names a model: `vok ai models`, `pull`, `image`, `serve`, `worker` and Studio find it in the registry.
- ML model discovery is `@vok/ai/ml/catalog` (executable task/name pairs, not SQL enum labels).
  The independent experiment selector and leakage-conscious preprocessing/artifacts are
  `@vok/ai/ml/experiment` and `@vok/ai/ml/preprocess`; both reuse `@vok/ai/ml/classify`.
- Classical ML is standalone: `@vok/ai/ml/data` builds checked datasets and predicts,
  `@vok/ai/ml/classify` trains, and `@vok/ai/ml/bytes` serializes. It never needs VokDB.
  See [machine learning](https://vok.sh/docs/platform/ml) and `examples/ai/train.vok`.
- `vok ai worker video-processing --state DIR` serves `enhance-video` and `interpolate-video` on an NVIDIA GPU.
  The H3 worker includes the same service. The service allocates device buffers when a job runs.
- Docs: [compute guide](https://vok.sh/docs/platform/compute), [language models](https://vok.sh/docs/platform/llm), [Hugging Face model cards](model-cards/README.md). Library rules: [PACKAGES](../structure/packages).
