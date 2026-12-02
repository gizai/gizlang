# Examples

One concept, one example. Each recipe runs alone and uses only public modules. Each shows the way we recommend today: a land that
changes how a thing is best written changes its recipe too. Its header comment says the goal, what
to read first, the command, what it needs and what to read next; its `// expect:` lines are its exact output.
`giz test` runs each recipe and compares its output with those lines, and `tests/examples` checks that every example
builds with no warning. Run the commands from the root of a checkout.

| Concept | Path | Run | You learn |
| --- | --- | --- | --- |
| Hello and a first test | [start](start) | `giz examples/start/main.giz` | `giz init` copies it |
| Records, unions, interfaces, generics | [language/types.giz](language/types.giz) | `giz examples/language/types.giz` | The type system |
| Errors: `throws`, try/catch/finally, `valueOr`, `mapErr`, `!`, Option | [language/errors.giz](language/errors.giz) | `giz examples/language/errors.giz` | How failure flows |
| Calling TypeScript and Python | [language/polyglot](language/polyglot) | `giz examples/language/polyglot/main.giz` | Imports of `.ts` and `.py` |
| Files, arguments, exit codes | [runtime/files.giz](runtime/files.giz) | `giz examples/runtime/files.giz examples/runtime/words.txt` | A command-line tool |
| Parallel tasks | [runtime/parallel.giz](runtime/parallel.giz) | `giz examples/runtime/parallel.giz` | `Task.parallel` |
| Channels and replies | [runtime/channel.giz](runtime/channel.giz) | `giz examples/runtime/channel.giz` | `Task.channel`, `Task.Reply` |
| Cancellation and time limits | [runtime/cancel.giz](runtime/cancel.giz) | `giz examples/runtime/cancel.giz` | `Task.cancel`, `Task.within` |
| GizDB and SQL | [data/sql.giz](data/sql.giz) | `giz examples/data/sql.giz` | A database in the program |
| A model: Shape, table, form, JSON | [data/model.giz](data/model.giz) | `giz examples/data/model.giz` | One type, many uses |
| Typed reads: Find, Frame, `select` | [data/find.giz](data/find.giz) | `giz examples/data/find.giz` | Queries checked by the compiler |
| Transactions | [data/transaction.giz](data/transaction.giz) | `giz examples/data/transaction.giz` | All or nothing |
| Permissions | [data/permissions.giz](data/permissions.giz) | `giz examples/data/permissions.giz` | Grants, roles, agents |
| GizFS objects | [data/objects.giz](data/objects.giz) | `giz examples/data/objects.giz` | Buckets and objects |
| An API service | [app/service](app/service) | `giz examples/app/service/app.ts` | One handler over SQL (`--template visits`) |
| HTTP below GizApp | [app/http](app/http) | `giz examples/app/http/main.giz` | Routes, markup, forms |
| Tensors | [ai/tensors.giz](ai/tensors.giz) | `giz examples/ai/tensors.giz` | `gizai/tensor` |
| Autodiff | [ai/autodiff.giz](ai/autodiff.giz) | `giz examples/ai/autodiff.giz` | Gradients and descent |
| A Tile kernel, CPU and GPU | [ai/kernel.giz](ai/kernel.giz) | `giz examples/ai/kernel.giz` | `kernel(body)` and `run` |
| Train, evaluate, save, infer | [ai/train.giz](ai/train.giz) | `giz examples/ai/train.giz` | `gizai/ml` |
| A local language model | [ai/llm.giz](ai/llm.giz) | `giz examples/ai/llm.giz` (needs the model) | `gizai/ai` |
| Post-training data: preference pairs and problems | [ai/posttrain.giz](ai/posttrain.giz) | `giz examples/ai/posttrain.giz` | The files of the [chat model lab](../docs/labs/chat-model.md) |
| An agent with a typed tool | [ai/agent.giz](ai/agent.giz) | `giz examples/ai/agent.giz` | `gizai/agent` |
| Devices and sensors | [systems/devices.giz](systems/devices.giz) | `giz examples/systems/devices.giz` | `gizhw` |
| Calling C | [systems/ffi.giz](systems/ffi.giz) | `giz examples/systems/ffi.giz` | `declare function` |
| Memory: values, Refs, limits | [systems/memory.giz](systems/memory.giz) | `giz examples/systems/memory.giz` | `gizlang/memory` |
| A live web app | [apps/todo](apps/todo) | `giz live examples/apps/todo/app.ts` | GizApp (`--template todo`), the [Todo lab](../docs/labs/todo-app.md) |
| The complete reference app | [apps/atlas](apps/atlas) | `giz examples/apps/atlas/main.giz` | Grid, admin, chart, tools, sign-in, per-deal grants, an Action form, a dynamic route, a Markdown page |
| Games | [games](games) | `giz examples/games/host/game.giz --game examples/games/emberwood` | `gizgame`: one builder of components, flow, timers, motion and particles; `Play` draws it. Collect (2D/3D with an editor), Nebula Drift (2D), Skyshard and Emberwood (3D), Village (a store's set and person), Outpost and Hollowmere (networked) |


## The command line on these recipes

- **Run:** `giz FILE` builds the file fast (-O0, cached) and runs it; `giz run --release FILE` runs the optimized
  program.
- **Live:** `giz live examples/apps/todo/app.ts` serves the app and loads each saved edit into the running process
  (with LLVM's JIT on Linux); an open tab shows the change. `giz live examples/start/main.giz` reruns a program.
- **Check:** `giz check examples/data/find.giz` gives the errors and warnings in seconds, then runs the tests the edit
  affects.
- **Test:** `giz test examples/start/main.test.giz` runs the tests of one file.
- **Build:** `giz build examples/runtime/files.giz -o wordcount` makes one executable.
- **Profile:** `giz profile run -- giz examples/runtime/parallel.giz`, then `giz profile explain`
  ([performance](../docs/guides/performance.md)).
- **Debug:** `giz debug examples/language/errors.giz` stops at a fault and shows the values
  ([debugging](../docs/guides/debugging.md)).
