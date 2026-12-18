---
description: Install the native Gizlang CLI, then run, test and build your first program.
---
# Quickstart

Install the toolchain and create a project. Then run, test, change and build it on your computer.

## 1. Install

On Linux and macOS, run the native installer. On macOS, install Apple's Command Line Tools first with `xcode-select --install`.

```sh
curl -fsSL https://gizstack.com/install | sh
export PATH="$HOME/.giz/bin:$PATH"
giz --version
```

On Windows x64, use PowerShell.

```powershell
irm https://gizstack.com/install.ps1 | iex
```

If you already use Node.js 18.18 or later, you can instead run `npm install -g @gizai/cli`.

**Direct binary install (no `curl | sh`).** In air-gapped, enterprise, or sandboxed environments where piping a remote
shell script is disallowed, fetch the signed release catalog (`https://gizstack.com/api/releases`, Ed25519 signature at
`/api/releases.sig`) and download your OS/arch archive directly by SHA-256 from
`https://gizstack.com/objects/sha256/<digest>`.

**Non-interactive CI / agent setup.** Set `GIZ_YES=1` (or pass `--yes` / `-y`) so modular components install without
prompting, and `GIZ_OFFLINE=1` to refuse network access after setup:

```sh
GIZ_YES=1 giz component add --yes compiler native
# Optional embedded GizDB:
GIZ_YES=1 giz component add --yes embedded
```

**Plan for the first build.** On Linux x64, the compiler and native tools unpack to ~347 MiB. The first `giz test` or
`giz live` downloads them on demand unless pre-installed above. Pure-SDK programs build to a single static binary;
hosted apps linking `@giz/*` domain libraries place only the reachable runtime `.so` libraries alongside the executable
(defaulting to `dist/` when `-o` is omitted). Run `giz component list` to inspect installed components. See
[Packages and components](guides/packages.md).

### Platforms

Releases are published for Linux x86-64, macOS (Apple Silicon and Intel, 11 or later), and Windows x64. On Linux the
toolchain, its compiler (LLVM) and the programs it builds are static: they run on any distribution, glibc or musl
(Alpine). The GPU drivers (NVIDIA's, AMD's ROCm) are glibc libraries, so on a musl system models run on the CPU.
macOS uses Apple's Command Line Tools to compile and link programs. A program built for Linux x86-64 or ARM64 is
static, with the Gizlang C library in it. The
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

Keep the files that match your template. You need only one manifest.

| Template | Entry | Manifest | Run in the project folder |
| --- | --- | --- | --- |
| Default CLI (`giz init hello`) | `main.giz` | `giz.json` | `giz run main.giz` |
| Todo web app — Native Gizlang (`giz init my-app --template todo`) | `main.giz` | `giz.json` | `giz live main.giz` |
| Todo web app — TypeScript (`giz init my-app --template todo-ts`) | `app.ts` | `package.json` for TypeScript tooling | `giz live app.ts` |

## 3. Run it

`main.giz` is:

```gizlang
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

The result is a native executable that holds the runtime: copy it to a machine without the toolchain and it runs.

## Keep the toolchain current

| Task | How |
| --- | --- |
| Upgrade | `giz component upgrade --yes` (or `npm install -g @gizai/cli@latest` for the npm package) |
| Pin a project's version | `giz init` writes `giz.json` (TypeScript templates use the `gizlang` section of `package.json`). `GIZ_VERSION=VERSION` selects a version for one command. |
| Use an editor | `giz vscode` installs the Gizlang extension into VS Code; it finds VS Code where it was installed, or says how to install it. Other editors start `giz lsp` and `giz debug --dap` ([editors](guides/editors.md), [debugging](guides/debugging.md)). |
| Uninstall | Native installer (curl or PowerShell) → `giz uninstall`. npm installer → `npm uninstall -g @gizai/cli`. |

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
| Use GPUs and devices | [Hardware guide](guides/hardware.md) | Kernels, tensors and devices from Gizlang |
| Run language models | [GizStack Inference](https://gizstack.com/inference) | Serve and chat with models on your GPU |
| Serve an app | [Serve HTTPS](guides/app-deploy.md#serve-https) | Use your own domain and certificate |

