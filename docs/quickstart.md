---
description: Install Gizlang with npm, then make, run, test and build a first program, in a few minutes.
---
# Quickstart

You install the toolchain, make a project, then run, test, change and build it. To try Gizlang with no
install, use the [Playground](https://gizstack.com/play).

## 1. Install

You need [Node.js](https://nodejs.org) 20.12 or later for npm. Gizlang itself does not run on Node.

```sh
npm install -g @gizai/cli
giz version
```

The npm package is the `giz` command line of giz.ai and GizStack. It holds no toolchain.

- The first Gizlang command, such as `giz version`, downloads the native toolchain for your system into `~/.giz`.
  The installer shows its download and installed sizes. It checks the SHA-256 and release signature (Ed25519) first.
- The first build downloads the native compiler inputs and libraries once. The first Python program downloads its
  standard library. Each download shows its size before it starts.
- Later commands start at once. Scripts and editors can run the toolchain alone, `~/.giz/bin/gizlang`, as the VS Code
  extension does. No administrator account is necessary. On macOS, install Apple's Command Line Tools first
  (`xcode-select --install`).

Two things go wrong with the Node.js of a Linux distribution (`apt install nodejs npm`):

- **It is too old.** Ubuntu 24.04 has Node.js 18, and `giz` then says that it needs 20.12 or later. Install a current
  one with [nvm](https://github.com/nvm-sh/nvm): `nvm install --lts`, then `npm install -g @gizai/cli` again.
- **npm answers `EACCES`**, because it installs global packages as root. With nvm this does not happen. With a system
  Node.js of 20.12 or later, give npm a folder of your own once: `npm config set prefix ~/.local`, with `~/.local/bin`
  on your PATH. Do not set a prefix and then use nvm: nvm refuses a prefix (`npm config delete prefix` removes it).

Without Node.js, the install script installs the standalone native single-binary toolchain (`giz`, with `gizlang`
as a compatible alias):

```sh
# Linux & macOS (bash / zsh / sh)
curl -fsSL https://gizstack.com/install | sh
# Optional profiles: --profile minimal | ai | dev | full
curl -fsSL https://gizstack.com/install | sh -s -- --profile dev
```

```powershell
# Windows x64 (PowerShell 5.1 / 7+)
irm https://gizstack.com/install.ps1 | iex
# Optional profile:
$env:GIZ_PROFILE = "dev"; irm https://gizstack.com/install.ps1 | iex
```

- **Docker, CI, and non-interactive (non-TTY) shells**: on-demand component downloads ask for explicit consent in interactive terminals and fail fast without a TTY. Pass `GIZ_YES=1` (or `--yes` on `giz component add`) to approve automatically:

```sh
GIZ_YES=1 curl -fsSL https://gizstack.com/install | sh -s -- --profile ai
GIZ_YES=1 giz serve gizai/Qwen4-35B-A3B-Gizlang-NV4 --port 8000
```

- **Avoiding `giz` PATH conflicts**: use either the native installer (`~/.giz/bin/giz`) **or** npm (`@gizai/cli`), not both at once. If you installed both, run `npm uninstall -g @gizai/cli` (recommended for zero-Node native speed) or put `export PATH="$HOME/.giz/bin:$PATH"` ahead of npm's global bin directory.

To run one command without an install: `npx @gizai/cli run main.giz`.

The base installation (`@giz/core`, ~5.4 MiB download / 20 MB on disk) ships one zero-glibc static-pie executable
(`gizlang`) that loads modular `.so` components (`@giz/compiler`, `@giz/llm`, `@giz/db`, `@giz/ide`, `@giz/game`,
`@giz/vm`, `@giz/desk`) on demand via `giz component add` with zero runtime duplication. For example, a complete
local LLM install (`--profile ai`) is ~10.9 MiB download / ~42 MB on disk (`core` + `hw` + `ai-core` + `llm`, with
zero storage, web, or multimodal dependencies). See [Packages and components](guides/packages.md).

### Platforms

On Linux x86-64, `bin/gizlang` is a zero-glibc static-pie executable (no system glibc runtime required). Windows x64
and Intel macOS 11 or later are also published; macOS uses Apple's Command Line Tools to compile and link programs. An
Apple Silicon release is not published yet; use the [Playground](https://gizstack.com/play) or a supported machine. A
program built for Linux x86-64 or ARM64 is static, with the Gizlang C library in it. The
[release catalog](https://gizstack.com/api/releases) lists every published release with its target and version.

## 2. Make a project

```sh
giz init hello
cd hello
```

| File | Contents |
| --- | --- |
| `main.giz` | The program |
| `main.test.giz` | Its test |
| `giz.json` | The package manifest, entry file, and toolchain version |

`giz init my-desk --template desk` creates a standalone GizDesk AI agent workspace instead, `--template todo` a live web app and `--template visits` an API over SQL.

## 3. Run it

`main.giz` is:

```typescript gizlang
// Run it: giz run main.giz. Test it: giz test. Edit it while it runs: giz live main.giz.
export function greeting(): string {
    return "Hello, Gizlang!";
}

function main(): void {
    console.log(greeting());
}
```

```sh
giz run main.giz
```

```text output
Hello, Gizlang!
```

The first run compiles the program to native code against the prebuilt standard library. Later runs start from the
cache. `giz main.giz` is the short form.

To add a file, write it and import it by its path: `import {name} from "./name.giz";`. No other step is necessary.

## 4. Test it

```sh
giz test
```

`giz test` runs each function whose name starts with `test` in the `.test.giz` files under the folder. It keeps a pass
until the code that the test covers changes.

## 5. Change it live

```sh
giz live main.giz
```

`giz live` runs the program and replaces its code each time you save a file. Named state stays, and a function that
is running finishes on the code that it started with.

## 6. Check, format and build it

```sh
giz check main.giz       # the errors, with their source lines, and no run
giz fmt main.giz         # lay out the file
giz build main.giz -o hello
./hello
```

The result is a native executable. On Linux it needs no runtime install. On macOS it loads the installed toolchain's
runtime library. To copy a macOS executable to a machine without the toolchain, build with
`GIZLANG_RUNTIME_STATIC=1 giz build main.giz -o hello`.

## Keep the toolchain current

| Task | How |
| --- | --- |
| Upgrade | `giz component upgrade --yes` (or `npm install -g @gizai/cli@latest` for the npm package) |
| Pin a project's version | `giz init` writes `giz.json` (TypeScript templates use the `gizlang` section of `package.json`). `GIZ_VERSION=VERSION` selects a version for one command. |
| Use an editor | `giz vscode` installs the Gizlang extension into VS Code; it finds VS Code where it was installed, or says how to install it. Other editors start `giz lsp` and `giz debug --dap` ([editors](guides/editors.md), [debugging](guides/debugging.md)). |
| Uninstall | `npm uninstall -g @gizai/cli`, then remove `~/.giz`. |

A version never changes after it is published. Each file of a release has a SHA-256 in an envelope signed with
Ed25519, and the third-party notices are in `share/licenses/`. Gizlang is open source under the Apache 2.0
[license](https://github.com/gizai/gizlang/blob/main/LICENSE).

## Choose your next step

After the first program, choose the shortest path to a useful result.

| Goal | Next page | Result |
| --- | --- | --- |
| See the platform quickly | [Learning and examples](learning.md#examples) | Run one recipe for each concept |
| Learn the language | [Language guide](guides/language.md) | Write typed native programs |
| Come from TypeScript | [Differences from TypeScript](reference/typescript.md) | Know every difference on one page |
| Build a web application | [GizApp guide](guides/app.md) and [Todo lab](labs/todo-app.md) | Ship routes, forms, data and tests |
| Query or operate data | [GizDB guide](guides/data.md) | Store and query application data |
| Run language models | [Language models](guides/llm.md) | Chat, serve, convert and tune LLMs |
| Run tensors and media models | [Compute guide](guides/compute.md) | Tensors, kernels, images and video |
| Build an agent | [Agent guide](guides/agent.md) and [GizDesk lab](labs/gizdesk.md) | Connect models, tools and knowledge |
| Deploy an app | [Deploy to GizStack](https://gizstack.com/docs/platform/deploy) | Put an app at its own address |

