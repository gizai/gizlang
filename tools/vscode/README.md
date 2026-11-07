# Gizlang for VS Code

Language support for `.giz` and `.ghtml` files. The editor talks to `giz lsp`, so what it shows is what the
compiler says. In a `.ghtml` file the script and the `{}` holes are Gizlang, and the HTML and CSS get the editor's own
HTML and CSS features.

- Diagnostics as you type, with the rule and the fix.
- Hover, go to definition, find references, highlights of a name in the file, document and workspace symbols.
- Completion of the members of a value after `.`, of declarations and keywords; signature help in calls.
- Rename of a declaration and its uses, checked by the compiler; formatting as `giz fmt` (on save by default).
- Semantic highlighting of types, functions, methods and constants; folding; inlay hints of the types of locals.
- Quick fixes that the compiler gives, such as `let` for a `const` that is assigned.
- Run and Debug code lenses above `main`; linked editing of a tag and its end tag in `.ghtml` files.
- The Test Explorer: the tests of each `*.test.giz` file, as the compiler finds them (a `test...` function or a
  vitest `test("name", ...)`), run or debugged; results come from `giz test --json`.
- Debugging: breakpoints in `.giz` files, stepping by source line, the call stack, and the arguments and locals
  (numbers, `bool`, `string`, `bytes`, `Vec` and records) by their Gizlang names.
- Syntax highlighting, snippets, and the `giz` task type with a problem matcher.
- Commands: Run File, Debug File, Check File, Test File, Restart Language Server.

## Setup

Install `giz` and put it on `PATH`, or set `gizlang.path`. Then open a folder with `.giz` files.

## Debugging

Press F5 in a `.giz` file, click **Debug** above `main`, or run **Gizlang: Debug File**. The debug adapter is
`giz debug --dap`: it builds the file with `giz build --debug` (unoptimized, with DWARF for its source lines and
variables) and runs it under gdb 14 or later (`gdb -i=dap`). Set `"debugger": "lldb-dap"` in `launch.json` to use
lldb-dap instead. A build that fails stops the launch with its message; `giz check FILE` shows the errors.

```json
{
  "type": "gizlang",
  "request": "launch",
  "name": "Debug Gizlang file",
  "program": "${file}",
  "args": []
}
```

| Attribute | Meaning |
| --- | --- |
| `program` | The `.giz` file to debug |
| `args` | The program's arguments |
| `cwd` | Its working folder (default: the workspace folder) |
| `debugger` | `gdb` (default) or `lldb-dap` |
| `debuggerPath` | The debugger command, when it is not on `PATH` |

A `string` or `bytes` variable is `{data, length}`, and a `Vec` is a pointer to its items and a length. In the Debug
Console, `-exec print *v.data@v.length` prints all items of `v` with gdb.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `gizlang.path` | `giz` | The command |
| `gizlang.server.args` | `["lsp"]` | Arguments that start the server |
| `gizlang.trace.server` | `off` | Trace the server messages |

## Build

```sh
npm install
npm run build
npm run package
```
