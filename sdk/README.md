# sdk

The Gizlang standard library (`gizlang/*`), organized into layered sub-packages (`sdk`, `sdk-format`, `sdk-net`, `sdk-media`, `sdk-sql`).

```ts
import {System} from "gizlang/system";
import * as Task from "gizlang/task";
import * as Json from "gizlang/json";
import * as Http from "gizlang/http";
```

## Sub-Packages and Layout

- `sdk/core/` (`package: sdk`): foundational value types and algorithms with zero upward dependencies:
  - `core.giz`, `collections.giz`, `memory.giz`: primitives, `Vec<T>`, `Map<K, V>`, `Set<T>`, `Ref<T>`, and binary views.
  - `text.giz`, `regex.giz`, `locale.giz`, `jslex.giz`: UTF-8/Unicode 17 text processing, DFA/NFA regular expressions, CLDR locale formatting, and lexical scanning.
  - `system.giz`, `task.giz`, `time.giz`, `path.giz`: capability-based OS access (`System`, `Dir`, `Stream`), tasks, channels, `Task.Cell`, and civil/monotonic clocks.
  - `crypto.giz`, `compress.giz`, `json.giz`, `math.giz`, `linalg.giz`, `stats.giz`: SHA-2/SHA-3, AES-GCM, ChaCha20-Poly1305, Ed25519, P-256, Argon2id, Deflate/Gzip/Zstd/LZ4, JSON, and SIMD math.
- `sdk/format/` (`package: sdk-format`): file and wire formats (`csv.giz`, `html.giz`, `jinja.giz`, `pdf.giz`, `image.giz`, `protobuf.giz`, `journal.giz`, `erasure.giz`, `mp4.giz`, `safetensors.giz`, `gguf.giz`, `ggml.giz`).
- `sdk/net/` (`package: sdk-net`): network protocols (`http.giz` for HTTP/1.1, HTTP/2, and HTTP/3, `quic.giz`, `recovery.giz`, `tls.giz`, `acme.giz`, `grpc.giz`, `webrtc.giz`, `mesh.giz`, `gateway.giz`, `worker.giz`, `hub.giz`).
- `sdk/media/` and `sdk/window/` (`package: sdk-media`): audio synthesis/capture (`audio.giz`), camera streams (`camera.giz`), media playback (`player.giz`), and desktop windows (`window.giz`).
- `sdk/sql/` (`package: sdk-sql`): unified SQL driver interface (`sql.giz`) over PostgreSQL wire protocol (`postgres.giz`), SQLite (`sqlite.giz`), and ODBC (`odbc.giz`).

## Documentation

- Guides: [Language guide](../docs/guides/language.md), [Performance guide](../docs/guides/performance.md)
- Reference: [Language reference](../docs/reference/language.md), [Settings reference](../docs/reference/settings.md)
- Repository rules: [Repository structure](../docs/internals/repository.md), [Contributor guide](../AGENTS.md)
