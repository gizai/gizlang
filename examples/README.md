# Examples

One concept, one example. Each recipe runs alone and uses only public modules. Each shows the way we recommend today: a land that
changes how a thing is best written changes its recipe too. Its header comment says the goal, what
to read first, the command, what it needs and what to read next; its `// expect:` lines are its exact output.
`vok test` runs each recipe and compares its output with those lines, and `tests/examples` checks that every example
builds with no warning. Run the commands from the root of a checkout.

| Concept | Path | Run | You learn |
| --- | --- | --- | --- |
| Hello and a first test | [start](start) | `vok examples/start/main.vok` | `vok init` copies it |
| Records, unions, interfaces, generics | [language/types.vok](language/types.vok) | `vok examples/language/types.vok` | The type system |
| Errors: `throws`, try/catch/finally, `valueOr`, `mapErr`, `!`, Option | [language/errors.vok](language/errors.vok) | `vok examples/language/errors.vok` | How failure flows |
| Calling TypeScript and Python | [language/polyglot](language/polyglot) | `vok examples/language/polyglot/main.vok` | Imports of `.ts` and `.py` |
| Files, arguments, exit codes | [runtime/files.vok](runtime/files.vok) | `vok examples/runtime/files.vok examples/runtime/words.txt` | A command-line tool |
| Parallel tasks | [runtime/parallel.vok](runtime/parallel.vok) | `vok examples/runtime/parallel.vok` | `Task.parallel` |
| Channels and replies | [runtime/channel.vok](runtime/channel.vok) | `vok examples/runtime/channel.vok` | `Task.channel`, `Task.Reply` |
| Cancellation and time limits | [runtime/cancel.vok](runtime/cancel.vok) | `vok examples/runtime/cancel.vok` | `Task.cancel`, `Task.within` |
| An API service | [app/service](app/service) | `vok examples/app/service/app.ts` | One handler over SQL (`--template visits`) |
| HTTP below VokApp | [app/http](app/http) | `vok examples/app/http/main.vok` | `Server.service` (`.get`/`.post`, `protectOrigin`), markup, `formBody` |
| Devices and sensors | [systems/devices.vok](systems/devices.vok) | `vok examples/systems/devices.vok` | `@vok/hw` |
| Calling C | [systems/ffi.vok](systems/ffi.vok) | `vok examples/systems/ffi.vok` | `declare function` |
| Memory: values, Refs, limits | [systems/memory.vok](systems/memory.vok) | `vok examples/systems/memory.vok` | `vok/memory` |
| A live web app | [apps/todo](apps/todo/app.ts) | `vok live examples/apps/todo/app.ts` | VokApp (`--template todo`), the [Todo lab](../docs/labs/todo-app.md) |
| Rich-client islands & local state | [apps/islands](apps/islands/main.vok) | `vok examples/apps/islands/main.vok` | `Server.enhancement`, `data-props`, `data-on` rollback, `data-own`, declarative routes |

## Complete sample application

Looking for a full, production-deployed codebase written end-to-end in Vok beyond single-file recipes?

- **[vok-sh/vokbench](https://github.com/vok-sh/vokbench)** ([live site: bench.gizstack.com](https://bench.gizstack.com)) — an open-source cross-engine local LLM benchmark CLI, standard test suites, and live web leaderboard built with Vok: native CLI commands, concurrent HTTP/SSE client orchestration, typed database persistence, and `.vhtml` server-rendered pages in one repository.

## The command line on these recipes

- **Run:** `vok FILE` builds the file fast (-O0, cached) and runs it; `vok run --release FILE` runs the optimized
  program.
- **Live:** `vok live examples/apps/todo/app.ts` serves the app and loads each saved edit into the running process
  (with LLVM's JIT on Linux); an open tab shows the change. `vok live examples/start/main.vok` reruns a program.
- **Check:** `vok check examples/language/types.vok` gives the errors and warnings in seconds, then runs the tests the edit
  affects.
- **Test:** `vok test examples/start/main.test.vok` runs the tests of one file.
- **Build:** `vok build examples/runtime/files.vok -o wordcount` makes one executable.
- **Profile:** `vok profile run -- vok examples/runtime/parallel.vok`, then `vok profile explain`
  ([performance](../docs/guides/performance.md)).
- **Debug:** `vok debug examples/language/errors.vok` stops at a fault and shows the values
  ([debugging](../docs/guides/debugging.md)).
