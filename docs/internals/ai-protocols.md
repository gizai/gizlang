---
description: "The model files and APIs of Vok AI: the hub, weights, OpenAI and Anthropic protocols, providers and workers."
---
# Model files and APIs

### `@vok/ai/netops/hub`

- `hub(path, download)` is a folder of Hugging Face Hub repositories at `REPO/FILE`. `folder()` is the shared
  folder (`$VOK_MODELS`, else `$XDG_DATA_HOME/vok/models` or `~/.local/share/vok/models`).
- `Hub.file(repo, file)` reads a file. When the folder does not have it and `download` is true, it is downloaded once
  from huggingface.co (with `$HF_TOKEN`). Every download keeps its part (`FILE.part`) and resumes from it after an
  interruption; downloads larger than 10 MB report progress via `vok/progress`.

### `@vok/ai/netops/openai`

- `modelApi()` is the client of a model API: `$AI_URL` (OpenRouter when it is unset), `$AI_API_KEY`, `$AI_MODEL` and
  `$AI_API`, its wire. A `Wire` is `chat` (chat completions), `responses` (OpenAI's Responses API), `anthropic`
  (Anthropic's Messages API) or `gemini` (Gemini's streamGenerateContent). An API's address includes its version.
- One request form, OpenAI's chat completions with OpenRouter's `reasoning` and `reasoning_details`, goes out on each
  wire: `encode(wire, upstream, ask, asked)` is the request (its path, its wire's auth header, its body), and
  `decoder(wire, model)` reads the wire's stream back as events of the chat form. A tool round sends the model's
  reasoning back as `reasoning_details` (`reasoning.text` with Anthropic's signature, `reasoning.encrypted` for OpenAI's
  encrypted reasoning and Gemini's thought signatures). A request that marks no part for Anthropic's prompt cache has
  its last system block marked.
- `stream(api, model, effort, messages, tools, answer, options)` starts a streamed completion as an `Answer`; `next`
  reads its events as `Chunk`s (text, reasoning, tool call fragments, usage, the cost in nano-USD). `pieces` and
  `complete` give the text. `send(pool, base, post, headers)` posts any `Post`; an answer other than 200 is its `Refusal`.
- `Message` is one message of a chat (role, content, an assistant's reasoning and tool calls, a tool's call id, a
  user's pictures). `Call` is a tool call and `Sampling` the request's sampling options.

### `vok/signin`

- The giz.ai sign-in that `giz auth login` saves: `credentials(base, rejected)` gives a bearer token,
  `@vok/ai/netops/gateway` supplies `vokcloudApi(pool)` for VokCloud's AI Gateway with the account's token (`VOKCLOUD_TOKEN` or `GIZ_TOKEN` first), and
  `signedIn()` whether there is one. `deviceStart(base)` and `deviceFinish(base, device)` sign in with a code the
  person enters on any device, as `giz auth login --device` does (it waits for them); `deviceAsk(base, device)` asks
  once, for a page's button.
- giz.ai's tools, its one client: `account()` is the saved sign-in's bearer, `tool(pool, auth, name, input)` what
  the tool `name` (model.list, model.get) answers, and `run(pool, auth, model, input, alive)` a model's result
  (model.run, then job.get until the job ends; cancelled when `alive()` turns false). `gizai(...)` is any other
  request with the bearer, such as an upload.

### `@vok/ai/netops/providers`

- The kinds of model provider a program attaches, as one list: `kinds()` and `kind(id)` give each `Kind` (its id,
  the wire and address of its API, and how one signs in: a key, a subscription sign-in, the VokCloud or giz.ai account or an
  address). `models(api)` lists the models an API offers as its wire lists them (OpenAI, Anthropic, Gemini).

