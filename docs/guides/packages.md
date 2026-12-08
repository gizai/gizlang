---
description: "Gizlang packages, modular toolchain components, giz.json, giz.lock, the unified registry, and supply-chain security."
---
# Packages and components

This guide is the single reference for Gizlang's unified package and component system: `giz.json`, `giz.lock`,
the global content-addressed store (`~/.giz/store`), modular toolchain components (`gizlang component`),
the `https://gizstack.com/packages` registry API, and supply-chain verification.

:::status{of="packages"}
:::

## One binary, modular components, zero duplication

A Gizlang installation puts one primary executable on your `PATH`: `gizlang` (the `@gizai/cli` npm wrapper also
exposes `giz`, which delegates toolchain commands to `gizlang`).

- **Ultra-thin zero-glibc host (`bin/gizlang`, `@giz/core`, ~5.4 MiB download / 20 MB disk)**: built from `tools/cli/host.giz` with zero `DT_NEEDED` system library dependencies. Holds only the package/component CLI, live-reload host, core runtime, TLS, and core standard library.
- **Developer CLI plugin (`libgiz_tool_dev.so`, inside `@giz/compiler`)**: compiler, `check`, `test`, `build`, `run`, `live`, `fmt`, `doc`, `init`, `ci`, and `structure` commands load in-process via `dlopen` only when `@giz/compiler` is installed.
- **Shared domain libraries (`lib/gizlang/domain/libgiz_*.so`)**: each domain (`@giz/hw`, `@giz/sdk-media`, `@giz/model`, `@giz/fs`, `@giz/ai-core`, `@giz/ai-ml`, `@giz/ai-agent`, `@giz/llm`, `@giz/ai`, `@giz/ai-train`, `@giz/compute`, `@giz/db`, `@giz/app`, `@giz/game`, `@giz/vm`, `@giz/desk`) is compiled once and linked via exact `DT_NEEDED` dependencies. Extended non-LLM SDK modules (3D/glTF/meshdraw/SQL/SQLite/HTML/CSV/Protobuf/window/audio/camera) live in `@giz/sdk-media` so headless/LLM installs stay minimal.
- **Modular tool plugins (`lib/gizlang/tools/libgiz_tool_*.so`)**: tools (`dev`, `llm`, `ai-media`, `ai-train`, `lsp`, `repl`, `codec`, `storage`, `assets`, `games`, `vm`, `remote`, `db`) load in-process via `dlopen` with zero duplicated runtime or domain bytes.
- **Unified profile `lib/` + native `RPATH`**: installing components hardlinks all active `.so` files from `~/.giz/store` into `${profileRoot}/lib/` with zero extra disk copies; every `.so` carries native relative `RPATH` (`$ORIGIN/../../../lib` on Linux, `@loader_path/../../../lib` on macOS). All archives are compressed with `zstd -19`.

### Manage components

Install a minimal base or add capabilities on demand. Every download shows its package, version, size, and
Ed25519 signer and requires explicit approval (`[y/N]`, `--yes`, or `GIZ_YES=1`). Non-interactive environments
and `GIZ_OFFLINE=1` never download silently.

```sh
gizlang component list                       # list all official @giz/* components and status
gizlang component add llm                    # install @giz/llm and its lean runtime libraries (@giz/hw, @giz/ai-core)
gizlang component add --profile dev --yes    # install minimal, ai, dev, or full profile
gizlang component info llm                   # inspect installed version, target, blob SHA-256, and signature
gizlang component upgrade --yes              # upgrade installed components atomically via CAS
gizlang component remove ai-media            # remove a component from the active profile
gizlang component gc                         # reclaim unreferenced blobs from ~/.giz/store
```

| Profile | Included components | Typical Linux x86-64 footprint |
| --- | --- | --- |
| `minimal` | `core` (`bin/gizlang` + package/component manager) | ~5.4 MiB download / ~20 MB disk |
| `ai` | `core`, `hw`, `ai-core`, `llm` (zero `fs`, `model`, `sdk-media`, multimodal, or agent deps) | ~10.9 MiB download / ~42 MB disk |
| `dev` | `core`, `sdk-media`, `compiler` (with `libgiz_tool_dev.so`), `native`, `ide` (optional `static-libs` adds static `@giz/*` domain archives for standalone builds) | ~92 MiB download |
| `full` | All 24 runtime, compiler, domain, and tool components (zero static-archive duplication; add optional `static-libs` on demand for standalone static builds with domain libraries) | ~165 MiB download |

## Declare a package (`giz.json`)

Every Gizlang package uses a scoped name `@scope/name`, SemVer 2.0 version (`MAJOR.MINOR.PATCH`), and a root
`giz.json` manifest. `gizlang init hello` creates one automatically for Gizlang projects (TypeScript `app.ts`
templates keep `package.json` for Node/npm compatibility).

```json
{
  "name": "@acme/geometry",
  "version": "1.0.0",
  "kind": "source",
  "description": "Fast 2D geometry helpers",
  "entry": "main.giz",
  "exports": {
    ".": "./main.giz",
    "./shapes": "./shapes.giz"
  },
  "permissions": [],
  "dependencies": {
    "@acme/math": "^1.0.0"
  }
}
```

| Field | Meaning |
| --- | --- |
| `name` | Scoped package identity `@scope/name` (lowercase ASCII, digits, single hyphens). |
| `version` | Immutable SemVer 2.0 version (`MAJOR.MINOR.PATCH`). |
| `kind` | Payload kind: `source` (default), `wasm`, `compiled`, `tool`, or `hybrid`. |
| `entry` | Optional executable entry file for programs. |
| `exports` | Public module map exposed to consumers (e.g. `import {area} from "@acme/geometry/shapes"`). |
| `bin` | Optional CLI executable map for `tool` packages. |
| `permissions` | Declared capabilities (`fs`, `net`, `gpu`, `ffi`, `process`, `env`). Install scripts never exist or run. |
| `dependencies` | Scoped SemVer constraints (`^1.2.0`, `>=1.0.0`, `1.2.3`, `*`). |

## Daily package workflow

```sh
# 1. Create a new project with giz.json
gizlang init hello && cd hello

# 2. Search packages in the registry
gizlang search geometry

# 3. Resolve dependencies via PubGrub, write giz.lock, verify signatures & sum.log, and hardlink from ~/.giz/store
gizlang get . @acme/geometry@^1.0.0

# 4. Strict reproducible install from giz.lock (no sparse index resolution; works offline when cached in ~/.giz/store)
gizlang get --frozen .

# 5. Publish a source package (single deterministic .tar.zst blob, optionally Ed25519-signed via GIZLANG_SIGNING_KEY)
gizlang publish ./geometry

# 6. Publish a Tier-2 sandboxed WebAssembly package (.gizi public interfaces + compiled .wasm)
gizlang publish --wasm ./wasm-plugin

# 7. Publish a closed-source multi-OS compiled package (.gizi public interfaces + target artifacts)
gizlang publish --compiled ./closed-lib

# 8. Yank a broken version (existing giz.lock pins remain fetchable; new resolutions skip it)
gizlang yank @acme/geometry@1.0.0

# 9. Independently verify the entire hash-chained transparency log
gizlang verify-log
```

Resolved packages materialize into `.giz/deps/<scope>/<name>/` as hardlinks from the global content-addressed
store (`~/.giz/store/sha256/<digest>/`), so projects sharing a dependency use zero extra disk space.

### npm interoperability

To install an npm package for the JavaScript/TypeScript VM, prefix it with `npm:`:

```sh
gizlang get . npm:zod@3.24.0
```

`gizlang get` runs `npm install --save-exact --ignore-scripts` into `node_modules`. Install scripts never run.

## Registry and HTTP API

The default registry is `https://gizstack.com/packages`. Set `GIZLANG_REGISTRY` to use a private mirror or a
local directory path for offline testing.

| Endpoint | Purpose |
| --- | --- |
| `GET /packages` | Public JSON catalog (`gizpkg.catalog.v1`) with links to `sum.log` and signed profiles. |
| `GET /packages/index/{scope}/{name}.json` | Sparse Index (1 RTT, `ETag` / `304 Not Modified`, `zstd`/`gzip`). |
| `GET /packages/blobs/sha256/{sha256}.tar.zst` | Immutable content-addressed package archive (`Cache-Control: immutable`). |
| `GET /packages/profiles/{channel}.json` | Ed25519-signed official component profile (`stable`, `minimal`, `ai`, `dev`, `full`). |
| `GET /packages/sum.log` | Append-only SHA-256 hash-chained transparency log of every published artifact. |
| `GET /packages/search?q=QUERY` | Search readable packages (private packages are strictly isolated by authorization). |
| `POST /packages/publish` | Publish a verified `.tar.zst` archive (merges multi-OS `artifacts[]` per version). |
| `POST /packages/yank/{scope}/{name}/{version}` | Mark a version yanked without breaking immutable blobs. |

## Supply-chain security (3-tier trust model)

Every package install enforces cryptographic integrity with zero post-install scripts:

1. **Tier 1 — Official `@giz/*` packages**: write-protected to the official release pipeline only. Clients pin
   the official Ed25519 root public keys in `bin/gizlang` and refuse any unsigned or untrusted `@giz/*` artifact.
2. **Tier 2 — Public third-party packages (`@scope/name`)**:
   - Scope ownership is enforced (`@scope` must match the authenticated organization).
   - Public third-party packages are restricted to auditable `source` or sandboxed `wasm` payloads (raw unverified native binaries are rejected from public visibility).
   - **TOFU publisher key pinning**: once a package publishes with an Ed25519 signature, its public key is pinned in the Sparse Index (`publisher_key`); subsequent versions signed by a different key or without a signature are rejected with HTTP `403 publisher_key_mismatch`.
3. **Tier 3 — Private organization binaries (`visibility: private`)**: organizations may publish closed-source
   `compiled`, `hybrid`, or `tool` packages containing zero-body `.gizi` public interfaces and multi-OS
   `artifacts[]` for internal team distribution.
4. **Append-only transparency log (`sum.log`)**: every publish appends a hash-chained entry
   (`seq prev_hash name version target blob_sha256 manifest_sha256 sig entry_hash`). `gizlang get`,
   `gizlang component add`, and `gizlang verify-log` verify the full chain and blob inclusion.
