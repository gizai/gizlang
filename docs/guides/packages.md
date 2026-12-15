---
description: "Gizlang packages, modular toolchain components, giz.json, giz.lock, the unified registry, and supply-chain security."
---
# Packages and components

This guide is the single reference for Gizlang's unified package and component system: `giz.json`, `giz.lock`,
the global content-addressed store (`~/.giz/store`), modular toolchain components (`giz component`),
the `https://gizstack.com/packages` registry API, and supply-chain verification.

## One binary, modular components, zero duplication

A Gizlang installation puts one executable on your `PATH`: `giz` (`~/.giz/bin/giz`). The `@gizai/cli` npm package
also installs a `giz`, which hands each command to `~/.giz/bin/giz`.

- **Ultra-thin zero-glibc host (`bin/giz`, `@giz/core`)**: built from `tools/cli/host.giz` with zero `DT_NEEDED` system library dependencies. Holds only the package/component CLI, live-reload host, core runtime, TLS, and core standard library.
- **Developer CLI plugin (`libgiz_tool_dev.so`, inside `@giz/compiler`)**: compiler, `check`, `test`, `build`, `run`, `live`, `fmt`, `doc`, `init`, `ci`, and `structure` commands load in-process via `dlopen` only when `@giz/compiler` is installed.
- **Domain libraries** ship with their components. The CLI links the libraries your imports need, including their dependencies. Use `giz component list` to see the components and sizes for your platform.
- **Library interfaces (`lib/gizlang/libraries/COMPONENT/`)**: each component ships the interfaces of its own units, so a program compiles against a library only when its component is installed. The first use of a library installs its component.
- **Modular tool plugins (`lib/gizlang/tools/libgiz_tool_*.so`)**: tools (`dev`, `llm`, `ai-media`, `ai-train`, `lsp`, `repl`, `codec`, `storage`, `assets`, `games`, `vm`, `remote`, `db`) load in-process via `dlopen` with zero duplicated runtime or domain bytes.
- **Unified profile `lib/` + native `RPATH`**: installing components hardlinks all active `.so` files from `~/.giz/store` into `${profileRoot}/lib/` with zero extra disk copies; every `.so` carries native relative `RPATH` (`$ORIGIN/../../../lib` on Linux, `@loader_path/../../../lib` on macOS). All archives are compressed with `zstd -19`.

### Manage components

The first `giz run`, `giz test` or `giz live` can install the compiler and native tools automatically.
On Linux x64, allow about 100 MiB of downloads and over 320 MiB of disk space. Python programs
also need the Python component. The CLI shows download and installed sizes before installation.

Use `GIZ_OFFLINE=1` to refuse downloads. For other components, approve the prompt or install them
ahead of time with `giz component add --yes`. Use `GIZ_YES=1` for an unattended install.

```sh
giz component list                       # installed components and downloads visible for this platform
giz component add llm                    # install @giz/llm and its lean runtime libraries (@giz/hw, @giz/ai-core)
giz component add --profile dev --yes    # compiler and development tools
giz component add --full --yes           # all public components and their dependencies
giz component info llm                   # inspect installed version, target, blob SHA-256, and signature
giz component upgrade --yes              # upgrade installed components atomically via CAS
giz component remove ai-media            # remove a component from the active profile
giz component gc                         # reclaim unreferenced blobs from ~/.giz/store
```

| Profile | Included components |
| --- | --- |
| `minimal` | `core` (`bin/giz` + package/component manager) |
| `ai` | `core`, `hw`, `ai-core`, `llm` (zero `fs`, `model`, `sdk-media`, multimodal, or agent deps) |
| `dev` | `core`, `compiler`, `native`, `ide` |
| `full` | The public profiles, additional public tools and their dependencies |

Each installation keeps its previous component profile during an upgrade. Writers
share one installation lock. A failed profile build leaves the current profile in place.
Garbage collection reads receipts from every retained profile and stops on a damaged
receipt. It cannot determine which other installations use a shared `GIZ_STORE`,
so it only cleans the installation's own store.

## Declare a package (`giz.json`)

Every Gizlang package uses a scoped name `@scope/name`, SemVer 2.0 version (`MAJOR.MINOR.PATCH`), and a root
`giz.json` manifest. `giz init hello` creates one automatically for Gizlang projects (TypeScript `app.ts`
templates keep `package.json` for Node/npm compatibility).

```json
{
  "name": "@acme/geometry",
  "version": "1.0.0",
  "kind": "source",
  "description": "Fast 2D geometry helpers",
  "exports": { ".": "./main.giz" },
  "permissions": [],
  "dependencies": {}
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

## Publish your first source package

Create a folder named `geometry` with just two files. Save the manifest above as `giz.json`.
Replace `acme` in the manifest and commands with an organization you manage.
Save this function as `main.giz`.

```typescript gizlang
export function area(width: i64, height: i64): i64 {
    return width * height;
}
```

From the parent folder, run `giz check geometry/main.giz`. Review every file in the package folder.
Publication includes source files. Keep local configuration and credentials outside that folder.
On GizStack, run `giz auth login` with an account that can manage the organization.
For CI, set `GIZLANG_REGISTRY_TOKEN` in the job's secret store. This setting overrides the account sign-in.
For a different HTTPS registry, use a token issued by that registry. Public packages can be read anonymously.
The next command publishes publicly. Its last argument checks the name and version before upload.

```sh
GIZLANG_REGISTRY_ORG=acme GIZLANG_REGISTRY_VISIBILITY=public giz publish ./geometry @acme/geometry@1.0.0
```

In another project, run `giz get . @acme/geometry@1.0.0`. Import `area` from
`"@acme/geometry"` and check that `area(3, 4)` returns `12`. Commit `giz.lock` with your project.
Choose a new version for each subsequent upload.

## Daily package workflow

```sh
# 1. Create a new project with giz.json
giz init hello && cd hello

# 2. Search packages in the registry
giz search geometry

# 3. Resolve dependencies via PubGrub, write giz.lock, verify signatures & sum.log, and hardlink from ~/.giz/store
giz get . @acme/geometry@^1.0.0

# 4. Strict reproducible install from giz.lock (no sparse index resolution; works offline when cached in ~/.giz/store)
giz get --frozen .

# 5. Publish a source package (single deterministic .tar.zst blob, optionally Ed25519-signed via GIZLANG_SIGNING_KEY)
giz publish ./geometry

# 6. Publish a Tier-2 sandboxed WebAssembly package (.gizi public interfaces + compiled .wasm)
giz publish --wasm ./wasm-plugin

# 7. Publish a closed-source multi-OS compiled package (.gizi public interfaces + target artifacts)
giz publish --compiled ./closed-lib

# 8. Yank a broken version (existing giz.lock pins remain fetchable; new resolutions skip it)
giz yank @acme/geometry@1.0.0

# 9. Independently verify the entire hash-chained transparency log
giz verify-log

# 10. Show or change who reads a package (as `npm access`): private packages are hidden from non-members
giz package access get status @acme/geometry
giz package access set status=private @acme/geometry
```

Resolved packages materialize into `.giz/deps/<scope>/<name>/` as hardlinks from the global content-addressed
store (`~/.giz/store/sha256/<digest>/`), so projects sharing a dependency use zero extra disk space.

### npm interoperability

To install an npm package for the JavaScript/TypeScript VM, prefix it with `npm:`:

```sh
giz get . npm:zod@3.24.0
```

`giz get` runs `npm install --save-exact --ignore-scripts` into `node_modules`. Install scripts never run.

## Registry and HTTP API

The default registry is `https://gizstack.com/packages`. Set `GIZLANG_REGISTRY` to use a private mirror or a
local directory path for offline testing.

| Endpoint | Purpose |
| --- | --- |
| `GET /packages` | Send `Accept: application/json` for the public catalog (`gizpkg.catalog.v1`). Browsers can request HTML. |
| `GET /packages/index/{scope}/{name}.json` | Sparse Index (1 RTT, `ETag` / `304 Not Modified`, `zstd`/`gzip`). |
| `GET /packages/blobs/sha256/{sha256}.tar.zst` | Immutable content-addressed package archive (`Cache-Control: immutable`). |
| `GET /packages/profiles/{target}/{channel}.json` | Official component profile for a published target. Use a target from `/api/releases` and a channel such as `stable`, `minimal`, `ai`, `dev` or `full`. |
| `GET /packages/profiles/{channel}.json` | Default profile. Check its `target` before use. A filtered profile omits the signature over the complete list. |
| `GET /packages/sum.log` | Append-only SHA-256 hash-chained transparency log of every published artifact. |
| `GET /packages/search?q=QUERY` | Search readable packages (private packages are strictly isolated by authorization). |
| `POST /packages/publish` | Publish a verified `.tar.zst` archive (merges multi-OS `artifacts[]` per version). |
| `POST /packages/yank/{scope}/{name}/{version}` | Mark a version yanked without breaking immutable blobs. |
| `GET /packages/access/{scope}/{name}` | Who reads a package: `access` is `public` or `restricted`. |
| `POST /packages/access/{scope}/{name}` | Set `access` (`public` or `restricted`): an owner or administrator of the package's organization. |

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
   `artifacts[]` for internal team distribution. A non-member who reads a private package (its index, blobs, profile
   entries, search results or part archives) gets `404`, as if it did not exist. Official `@giz/*` packages are public
   until their organization sets them private with `giz package access set`; the change can be undone the same way.
4. **Append-only transparency log (`sum.log`)**: every publish appends a hash-chained entry
   (`seq prev_hash name version target blob_sha256 manifest_sha256 sig entry_hash`). `giz get`,
   `giz component add`, and `giz verify-log` verify the full chain and blob inclusion.
