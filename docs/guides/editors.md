---
description: "Edit and debug Gizlang: the language server in VS Code, Neovim and other editors, and giz debug at a terminal, in an editor and for agents."
---
# Editors and debugging

One toolchain serves every editor and debugger. `giz lsp` is the language server, and `giz debug` is the debug adapter.
They give the same answers as `giz check` and `giz build`, so an editor shows what the compiler says.

- [Set up an editor](#set-up-an-editor): VS Code, Neovim or any editor that speaks LSP.
- [What the editor shows](#what-the-editor-shows): the features of the language server.
- [Debug a program](#debug-a-program): at a terminal, in an editor, or as JSON for an agent.

## Set up an editor

### VS Code

:::status{of="lsp"}
:::

The toolchain release carries the Gizlang extension. Install it, and again after each upgrade:

```sh
giz vscode
```

This runs `code --install-extension` on the release's `share/gizlang/vscode/gizlang.vsix`. It finds VS Code on `PATH`
(`code`, `code-insiders`, `codium`) or in its standard install folder (`/Applications` on macOS, where a first install
leaves `code` off `PATH`; `%LOCALAPPDATA%\Programs` on Windows). Without VS Code it says how to install it on your system.
With only `@gizai/cli` installed, `giz vscode` first installs the toolchain.

The extension starts `giz lsp` and `giz debug --dap`. It adds the Test Explorer, the `giz` task type with a problem
matcher, and the Run, Debug, Check and Test File commands. When `giz` is not on `PATH`, set `gizlang.path` to it; the
extension says so when the server does not start.

| Setting | Default | Meaning |
| --- | --- | --- |
| `gizlang.path` | `giz` | The `giz` command. Left as `giz`, the native `~/.giz/bin/giz` runs when it is installed. |
| `gizlang.server.args` | `["lsp"]` | The arguments that start the language server |
| `gizlang.trace.server` | `off` | Trace the messages between VS Code and the server |

### Neovim

For Neovim 0.11 and later, put this in `init.lua`. The lspconfig plugin is not necessary.

```lua
vim.filetype.add({ extension = { giz = 'gizlang', ghtml = 'ghtml' } })
vim.lsp.config('gizlang', {
  cmd = { 'giz', 'lsp' },
  filetypes = { 'gizlang', 'ghtml' },
  root_markers = { 'package.json', '.git' },
})
vim.lsp.enable('gizlang')
```

To debug with [nvim-dap](https://github.com/mfussenegger/nvim-dap), add `giz debug --dap` as an executable adapter:

```lua
local dap = require('dap')
dap.adapters.gizlang = { type = 'executable', command = 'giz', args = { 'debug', '--dap' } }
dap.configurations.gizlang = {
  { type = 'gizlang', request = 'launch', name = 'Debug file', program = '${file}', cwd = '${workspaceFolder}' },
}
```

### Other editors

An editor that speaks the [Language Server Protocol](https://microsoft.github.io/language-server-protocol/) starts
`giz lsp` on standard input and output for `.giz` and `.ghtml` files. An editor that speaks the
[Debug Adapter Protocol](https://microsoft.github.io/debug-adapter-protocol/) starts `giz debug --dap` as its debug
adapter and launches a `.giz` file as its `program`.

In a Gizlang checkout, start `/absolute/path/to/gizlang/bin/giz` instead of `giz`, with `GIZLANG_BUILD` set to the
checkout's build folder in the editor's environment.

## What the editor shows

The server answers from the compiler, for `.giz` files and for the script and `{}` holes of `.ghtml` files:

- Diagnostics as you type, with the rule and its fix as a quick fix.
- Hover: a declaration's signature, doc and inferred effects; a local's inferred type.
- Go to definition, find references, and highlights of a name's uses in the file.
- Completion: the members of a value after `.`, the declarations in scope and the keywords; in a `.ghtml` file, the
  components a page may use and the directives of a tag. Signature help in calls.
- Rename of a declaration and its uses, checked by the compiler; formatting as `giz fmt`.
- Semantic highlighting, folding, inlay hints of the types of locals, and document and workspace symbols.
- Run and Debug code lenses above `main`, and linked editing of a tag's name and its end tag.

In VS Code, the HTML and CSS of a `.ghtml` file also get the editor's own HTML and CSS features, and Emmet.

The [tools internals](../internals/tools.md#language-server) list the protocol requests and the limits of the server.

## Debug a program

`giz build --debug` builds a program for a debugger: unoptimized, with DWARF for its `.giz` lines, functions,
arguments and locals. `giz debug` builds it that way and runs it under gdb 14 or later, or under lldb-dap with
`--debugger lldb-dap`. These steps use this program:

```gizlang title="main.giz"
type Point = { x: i64; y: f64; };
function total(n: i64, p: Point): i64 {
    const twice = n * 2;
    return twice + p.x;
}
export function main(): void {
    const p: Point = { x: 4, y: 1.5 };
    let sum: i64 = 0;
    for (const k of range(0, 3)) { sum += total(k, p); }
    console.log(`${sum}`);
}
```

### At a terminal

`giz debug main.giz` opens gdb on the built program. `break main.giz:4` or `break total` stops there, `next` and
`step` go by source line, `bt` shows the Gizlang functions and lines, and `info args`, `info locals` and `print` show
values by their Gizlang names:

```text
(gdb) break main.giz:4
Breakpoint 1 at 0x1ebba: file main.giz, line 4.
(gdb) run
Breakpoint 1, total (n=0, p=...) at main.giz:4
4	    return twice + p.x;
(gdb) continue
Breakpoint 1, total (n=1, p=...) at main.giz:4
4	    return twice + p.x;
(gdb) info locals
twice = 2
(gdb) print p
$1 = {x = 4, y = 1.5}
(gdb) bt
#0  total (n=1, p=...) at main.giz:4
#1  0x00007ffff7c1e946 in main () at main.giz:9
…
```

A record shows its fields. A `string`, `bytes` or `Vec` value is `{data, length}`: `print *v.data@v.length` prints the
items of `v`. lldb reads the same information.

To keep the binary, build it yourself: `giz build --debug main.giz -o app`. `giz build --debug --release` builds it
optimized with the same DWARF, so [`giz profile`](performance.md) names the source line of each sample.

### In an editor

`giz debug --dap` speaks the Debug Adapter Protocol on standard input and output. A launch whose `program` is a `.giz`
file builds it first; a failed build fails the launch with its message, and `giz check FILE` shows the errors.

In VS Code, press F5 in a `.giz` file, click **Debug** above `main` or beside a test, or run **Gizlang: Debug File**.
Breakpoints, stepping, the call stack and the variables work as in any other language. A `launch.json` entry:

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

### For an agent or a script

`giz debug --json` runs the program and writes each stop as one JSON line. It stops at each `--break FILE:LINE` and
reports the program's frames, the variables of the top frame and the value of each `--eval`. Then come the program's
output and its exit. After 100 stops it ends the program. Files are named by their absolute paths (here the project
is in `/src`):

```text
$ giz debug --json --break main.giz:4 --eval twice main.giz
{"stop":"breakpoint","frames":[{"name":"total","file":"/src/main.giz","line":4},{"name":"main","file":"/src/main.giz","line":9}],"variables":{"n":"0","p":"{x: 4, y: 1.5}","twice":"0"},"values":{"twice":"0"}}
{"stop":"breakpoint","frames":[{"name":"total","file":"/src/main.giz","line":4},{"name":"main","file":"/src/main.giz","line":9}],"variables":{"n":"1","p":"{x: 4, y: 1.5}","twice":"2"},"values":{"twice":"2"}}
{"stop":"breakpoint","frames":[{"name":"total","file":"/src/main.giz","line":4},{"name":"main","file":"/src/main.giz","line":9}],"variables":{"n":"2","p":"{x: 4, y: 1.5}","twice":"4"},"values":{"twice":"4"}}
{"output":"18\n"}
{"exit":0}
```

The exit status is 0 when the program exits with 0. The other machine-readable outputs of `giz`, such as
`giz test --json` and `giz check --json`, are in the
[command-line guide](command-line.md#machine-readable-output-for-agents).
