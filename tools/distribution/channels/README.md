# Install channels

Every channel installs the same compiled, signed release through the same steps:

1. It gets the content-addressed installer of a catalog entry with `"channels": true` (`/objects/sha256/DIGEST`).
2. `install.sh` (or `install.ps1`) checks that the SHA-256 of the file is DIGEST and runs the installer.
3. The installer checks the release signature and the SHA-256 of every file, then activates the version
   (`../install.giz`).

No channel has its own verification or packaging logic. The scripts are templates with the catalog's channel
releases written in (`channels.giz`). `packages.giz` makes the package channels of the toolchain from a catalog; its
`gizdb` command comes with it, as from the npm package `@gizai/cli`:

```sh
curl -fsSL https://gizstack.com/api/releases > catalog.json
bin/gizlang tools/distribution/channels/packages.giz catalog.json OUT
```

### Windows local chat

The Windows build uses the same installer for the command line and the graphical setup. Name the chat
download `GizStack-Chat-Setup.exe`. When launched without arguments it asks before installing the toolchain
in the current user's `.giz` folder and adding the AI profile. A refusal leaves the installation unchanged.
Explicit arguments retain the standard command-line behavior.

The PowerShell channel takes `GIZ_OPEN=chat` for the same Start menu shortcut. **GizStack Chat** opens
`http://127.0.0.1:8000` in the default browser. It reuses a running chat server or starts one without
selecting a model. Close the minimized server window to stop the local server.

| Path | What |
| --- | --- |
| `install.sh`, `install.ps1` | Served at `/install` and `/install.ps1` (`stack/developer.giz`). |
| `wrapper.sh`, `homebrew/formula.rb` | The Homebrew formula `gizlang`, written to `Formula/` for the tap `gizai/homebrew-tap`. The download is the installer; `bin/COMMAND` installs on first use. |
| `docker/Dockerfile` | The OCI build context `gizlang`, one for both architectures, published as `ghcr.io/gizai/gizlang`. |
| `action/action.yml` | The GitHub Action `gizai/setup-giz@v0`. It runs `/install`, puts `gizlang` on PATH and caches `~/.giz` for a fixed version. |

## Where each channel lives

The source repository is `github.com/gizai/gizlang` (Apache-2.0; the files that third parties wrote keep their own licenses, which REUSE.toml and LICENSES/ name). Generated channel files do not go into the source repository; each has its own home:

| Channel | Home |
| --- | --- |
| npm | `@gizai/cli` (Node.js, every OS) installs and starts the toolchain; it holds no command of its own. Its first command runs `/install` (`/install.ps1` on Windows) and then the installed toolchain, `~/.giz/bin/giz`. Every other channel installs the toolchain alone: its command is `giz` too. |
| Homebrew | the tap `github.com/gizai/homebrew-tap`: `brew install gizai/tap/gizlang` |
| OCI image | `ghcr.io/gizai/gizlang`, built from the generated `docker/` context |
| GitHub Action | `github.com/gizai/setup-giz`: `uses: gizai/setup-giz@v0` |

`packages.giz` writes all of them from a catalog; publishing copies each part to its home.

## Verified (2026-10-13, before the rename to `@gizai/gizstack`)

The checks used the live 0.1.0-preview.20261012.m0 release with an installer built from the current
`install.giz`; that release's own catalog entry has `"channels": false`. The packages then had other names.
Run them again on the first `"channels": true` release.

- `docker build`, then `docker run IMAGE run main.giz` (834 MB image).
- The formula passes `ruby -c`. It has not run under Homebrew.
- `action.yml` has not run on GitHub.

## Download counts

The counts that anyone can check:

```sh
curl -s https://api.npmjs.org/downloads/point/last-week/@gizai/cli      # npm: also last-day, last-month
curl -s https://api.npmjs.org/downloads/range/2026-11-01:2026-11-30/@gizai/cli   # per day
```

npm counts every download, with CI runs and registry mirrors. Homebrew taps and `curl | sh` have no public count; the
package channels fetch the installer from the same address, so its server log is the count of installs by version.

## What remains to publish

| Channel | Action |
| --- | --- |
| Releases | The release maintainers publish a signed release with `"channels": true` for `toolchain`. Every channel below installs only such releases. |
| Homebrew | Push the generated `Formula/` to `gizai/homebrew-tap`. |
| OCI image | Build the generated `docker/` contexts for both architectures and push them to `ghcr.io/gizai`. |
| GitHub Action | Push the generated `action/action.yml` to `gizai/setup-giz` and move its `v0` tag. |
