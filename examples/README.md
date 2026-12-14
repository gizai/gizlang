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
| An API service | [app/service](app/service) | `giz examples/app/service/app.ts` | One handler over SQL (`--template visits`) |
| HTTP below GizApp | [app/http](app/http) | `giz examples/app/http/main.giz` | `Server.get`/`post`, markup, a same-origin form (`protectOrigin`, `formBody`) |
| Devices and sensors | [systems/devices.giz](systems/devices.giz) | `giz examples/systems/devices.giz` | `@giz/hw` |
| Calling C | [systems/ffi.giz](systems/ffi.giz) | `giz examples/systems/ffi.giz` | `declare function` |
| Memory: values, Refs, limits | [systems/memory.giz](systems/memory.giz) | `giz examples/systems/memory.giz` | `gizlang/memory` |
| A live web app | [apps/todo](apps/todo/app.ts) | `giz live examples/apps/todo/app.ts` | GizApp (`--template todo`), the [Todo lab](../docs/labs/todo-app.md) |
| Rich-client islands & local state | [apps/islands](apps/islands/main.giz) | `giz examples/apps/islands/main.giz` | `Server.enhancement`, `data-props`, `data-on` rollback, `data-own`, declarative routes |

## Complete sample application

Looking for a full, production-deployed codebase written end-to-end in Gizlang beyond single-file recipes?

- **[gizai/gizbench](https://github.com/gizai/gizbench)** ([live site: bench.gizstack.com](https://bench.gizstack.com)) — an open-source cross-engine local LLM benchmark CLI, standard test suites, and live web leaderboard built with Gizlang: native CLI commands, concurrent HTTP/SSE client orchestration, typed database persistence, and `.ghtml` server-rendered pages in one repository.

## The command line on these recipes

- **Run:** `giz FILE` builds the file fast (-O0, cached) and runs it; `giz run --release FILE` runs the optimized
  program.
- **Live:** `giz live examples/apps/todo/app.ts` serves the app and loads each saved edit into the running process
  (with LLVM's JIT on Linux); an open tab shows the change. `giz live examples/start/main.giz` reruns a program.
- **Check:** `giz check examples/language/types.giz` gives the errors and warnings in seconds, then runs the tests the edit
  affects.
- **Test:** `giz test examples/start/main.test.giz` runs the tests of one file.
- **Build:** `giz build examples/runtime/files.giz -o wordcount` makes one executable.
- **Profile:** `giz profile run -- giz examples/runtime/parallel.giz`, then `giz profile explain`
  ([performance](../docs/guides/performance.md)).
- **Debug:** `giz debug examples/language/errors.giz` stops at a fault and shows the values
  ([debugging](../docs/guides/debugging.md)).
