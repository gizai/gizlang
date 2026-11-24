# npm packages

| Module | API |
| --- | --- |
| `resolve.giz` | Node 24 resolution: `resolveImport`, `resolveRequire`, options, formats and builtins. `packageLock` reads npm v2/v3 locks. `pnpmLock` reads pnpm v9 locks. |
| `store.giz` | `diskFiles` adapter, SRI, bounded source fetcher, source store, unpack and install. |
| `license.giz` | SPDX and license-file verdicts. Only permissive verdicts allow remote units. |
| `cache.giz` | Machine store, metadata, HTTPS prebuilt client and signed revocations. |
| `tar` | Package tarballs are read with `gizlang/compress` (`gunzip`) and `gizlang/archive` (`untar`); this module keeps no reader of its own. |

The compiler module imports no tools. The CLI supplies the one unit key
from `tools/cli/build.giz unitKey()`. Pass it as an opaque string.
This module computes no unit key. Source tarballs keep their SRI names.

## Compiled units

Use `compiledRegistry(version)`. It sends GET requests to
`https://gizstack.com/units/KEY` and `/units/revoked`. It sends
`User-Agent: gizlang/VERSION`, plus required protocol headers.
It sends no identifying headers. It refuses redirects.
Responses are bounded: 1 GiB for units and 16 MiB for revocations.

Call `obtain(store, registry, key, integrity, license, trusted)`.
Get integrity from the original locked source. After the revocation check,
a machine-store hit returns `store`. A permissive package can use a remote
unit. A 200 must have a matching key, source integrity and file hashes,
the same permissive license and a trusted signature. A 404 returns
`compile`. A 410 deletes the unit and permanently refuses that key.
Other responses and invalid units give errors.
Local-only licenses return `compile` without a unit request.
The caller owns local compilation.

Unit replies are JSON: `metadata` and `files`.
Each file has `path` and Base64 `data`.
Metadata schema 1 records the source SRI, package, license notices,
compiler and ABI, target, profile, recipe and file hashes.
The signature has `algorithm: ed25519`, a hex public `key` and hex `value`.
The payload is compact metadata JSON without the signature.
It uses the existing shared-store message in tools/cli/buildstore.giz:
`utf8("units/KEY\n") + sha256(payload)`.
The metadata hashes cover the files.
All verification calls `buildstore.giz verifyShared()`.

Revocation replies have `sequence`, cumulative `keys` and
`signature: {key, value}`.
The sequence is a nonnegative exact JSON integer.
The compact signed payload contains `sequence` and `keys`, in that order.
Its shared-store signature name is `units/revoked`.
`checkRevocations(..., install)` checks the signature and refuses rollback,
changed equal sequences and dropped keys. It deletes listed units.
Install forces a check. Other calls refresh at most daily.
The saved list keeps its signature.
One store lock serializes refresh, download and publication.

`install(project, lock, fetcher, sourceStore, npmRegistry,
compiledRegistry, trusted)` checks revocations before it installs sources.
The source fetcher enforces SRI and bounded HTTPS redirects.
It sends one request at a time, at least 100 ms apart.
Retry-After waits are bounded. Tarballs are at most 256 MiB.

## Tests

- `bin/gizlang test tools/npm`: resolver, lockfile, store, cache and license tests.
- `bin/gizlang test tools/npm`: source, license and unit tests.
- The existing `tools/npm/project` suite checks recorded Node 24.14
  answers, both stores and a fake compiled registry.
  It checks statuses, signatures, source hashes, license restrictions,
  daily refresh and install revocations. It stays offline.
- `project/record.giz` records new Node goldens with the live installer.
  Set `GIZLANG_TRUSTED_KEYS` to the trusted registry public keys.
