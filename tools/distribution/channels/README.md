# Install channels

Every channel installs the same compiled, signed release through the same steps:

1. It gets the content-addressed installer of a catalog entry with `"channels": true` (`/objects/sha256/DIGEST`).
2. `install.sh` (or `install.ps1`) checks that the SHA-256 of the file is DIGEST and runs the installer.
3. The installer checks the release signature and the SHA-256 of every file, then activates the version
   (`../install.giz`).

No channel has its own verification or packaging logic. The scripts are templates with the catalog's channel
releases written in (`channels.giz`). `packages.giz` makes the package channels from a catalog, for two products:
`giz` (the toolchain) and `gizdb` (the installer's `--only gizdb`: the toolchain in a folder of its own, for its GizDB
server, which compiles its scan kernels with it):

```sh
curl -fsSL https://gizstack.com/api/releases > catalog.json
bin/giz tools/distribution/channels/packages.giz catalog.json OUT
(cd OUT/npm/giz && npm pack) && (cd OUT/npm/gizdb && npm pack)
```

| Path | What |
| --- | --- |
| `install.sh`, `install.ps1` | Served at `/install` and `/install.ps1` (`stack/developer.giz`). |
| `npm/shim.js`, `npm/README.md` | The npm packages `@gizai/cli` and `@gizai/gizdb`: one package each, for every platform, with no install script and no platform packages. The first run runs `install.sh` from the package, which finds the platform and downloads and checks its installer. |
| `wrapper.sh`, `homebrew/formula.rb` | The Homebrew formulas `giz` and `gizdb`, written to `Formula/` for the tap `gizai/homebrew-tap`. The download is the installer; `bin/COMMAND` installs on first use. |
| `docker/Dockerfile` | The OCI build contexts `giz` and `gizdb`, one for both architectures, published as `ghcr.io/gizai/giz` and `ghcr.io/gizai/gizdb`. |
| `action/action.yml` | The GitHub Action `gizai/setup-giz@v0`. It runs `/install` and caches `~/.giz` for a fixed version. |

## Where each channel lives

The source repository is `github.com/gizai/gizlang` (MIT), and every package names it as its repository so that
npm provenance can check it. Generated channel files do not go into the source repository; each has its own home:

| Channel | Home |
| --- | --- |
| npm | `@gizai/cli` (the `giz` command, its own 2.x line) and `@gizai/gizdb`, public packages of the npm organization `gizai` |
| Homebrew | the tap `github.com/gizai/homebrew-tap`: `brew install gizai/tap/giz` |
| OCI image | `ghcr.io/gizai/giz` and `ghcr.io/gizai/gizdb`, built from the generated `docker/` contexts |
| GitHub Action | `github.com/gizai/setup-giz`: `uses: gizai/setup-giz@v0` |

`packages.giz` writes all of them from a catalog; publishing copies each part to its home.

## Verified (2026-10-13, before the rename to `@gizai/gizstack`)

The checks used the live 0.1.0-preview.20261012.m0 release with an installer built from the current
`install.giz`; that release's own catalog entry has `"channels": false`. The packages then had other names.
Run them again on the first `"channels": true` release.

- The npm package from a local registry (Verdaccio) in fresh `node:22` and `oven/bun:1` containers:
  install 1 s, first run 75–80 s (the toolchain install), later runs 0 s.
- `docker build`, then `docker run IMAGE run main.giz` (834 MB image).
- The formula passes `ruby -c`. It has not run under Homebrew.
- `action.yml` has not run on GitHub.

## Download counts

The counts that anyone can check:

```sh
curl -s https://api.npmjs.org/downloads/point/last-week/@gizai/cli      # npm: also last-day, last-month
curl -s https://api.npmjs.org/downloads/point/last-week/@gizai/gizdb
curl -s https://api.npmjs.org/downloads/range/2026-11-01:2026-11-30/@gizai/cli   # per day
```

npm counts every download, with CI runs and registry mirrors. Homebrew taps and `curl | sh` have no public count; the
package channels fetch the installer from the same address, so its server log is the count of installs by version.

## What remains to publish

| Channel | Action |
| --- | --- |
| Releases | The release maintainers publish a signed release with `"channels": true` for `toolchain` and for `gizdb`. Every channel below installs only such releases. |
| npm | Publish `@gizai/cli` and `@gizai/gizdb` with `npm publish --tag latest` (a prerelease version needs an explicit tag). Turn on provenance. |
| Homebrew | Push the generated `Formula/` to `gizai/homebrew-tap`. |
| OCI image | Build the generated `docker/` contexts for both architectures and push them to `ghcr.io/gizai`. |
| GitHub Action | Push the generated `action/action.yml` to `gizai/setup-giz` and move its `v0` tag. |

After each publication, set `published` to true for that channel in `channels.giz`. The download page then stops
marking it "Not published yet".
