# sdk

The Vok standard library (`vok/*`), organized into layered sub-packages (`sdk`, `sdk-format`, `sdk-net`, `sdk-media`, `sdk-sql`).

```ts
import {System} from "vok/system";
import * as Task from "vok/task";
import * as Json from "vok/json";
import * as Http from "vok/http";
```

## Sub-Packages and Layout

- `sdk/core/` (`package: sdk`): foundational value types and algorithms with zero upward dependencies:
  - `core.vok`, `collections.vok`, `memory.vok`: primitives, `Vec<T>`, `Map<K, V>`, `Set<T>`, `Ref<T>`, and binary views.
  - `text.vok`, `regex.vok`, `locale.vok`, `jslex.vok`: UTF-8/Unicode 17 text processing, DFA/NFA regular expressions, CLDR locale formatting, and lexical scanning.
  - `system.vok`, `task.vok`, `time.vok`, `path.vok`: capability-based OS access (`System`, `Dir`, `Stream`), tasks, channels, `Task.Cell`, and civil/monotonic clocks.
  - `crypto.vok`, `compress.vok`, `json.vok`, `math.vok`, `stats.vok`: SHA-2/SHA-3, AES-GCM, ChaCha20-Poly1305, Ed25519, P-256, Argon2id, Deflate/Gzip/Zstd/LZ4, JSON, and SIMD math.
- `sdk/format/` (`package: sdk-format`): file and wire formats (`csv.vok`, `html.vok`, `jinja.vok`, `pdf.vok`, `image.vok`, `protobuf.vok`, `journal.vok`, `erasure.vok`, `mp4.vok`, `npy.vok`).
- `sdk/net/` (`package: sdk-net`): network protocols (`http.vok` for HTTP/1.1, HTTP/2, and HTTP/3, `quic.vok`, `recovery.vok`, `tls.vok`, `acme.vok`, `grpc.vok`, `webrtc.vok`, `mesh.vok`, `gateway.vok`, `cdp.vok`).
- `sdk/media/` and `sdk/window/` (`package: sdk-media`): audio synthesis/capture (`audio.vok`), camera streams (`camera.vok`), media playback (`player.vok`), and desktop windows (`window.vok`).
- `sdk/sql/` (`package: sdk-sql`): unified SQL driver interface (`sql.vok`) over PostgreSQL wire protocol (`postgres.vok`), SQLite (`sqlite.vok`), and ODBC (`sdk/sys/odbc.vok`).

## Documentation

- Guides: [Language guide](../docs/guides/language.md), [Performance guide](../docs/guides/performance.md)
- Reference: [Language reference](../docs/reference/language.md), [Settings reference](../docs/reference/settings.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
