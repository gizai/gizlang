# @vok/db

VokDB (`db/` and `db/ml/`): the transactional, analytical, vector, and in-database machine learning engine of Vok, with native PostgreSQL and Redis/KV wire compatibility and the in-process `vok db` (`vokdb`) server plugin.

```ts
import * as Model from "@vok/model/model";
import * as Store from "@vok/model/store";
import {open, connection} from "@vok/db";
```

## Layout

- `db/core/`: transactional storage engine (`engine.vok`), MVCC snapshot isolation, write-ahead log (`log.vok`) and change feed (`journal.vok`), tables and columnar segments (`table.vok`, `segment.vok`), HNSW/IVF vector indexes (`vector.vok`), and online backup (`backup.vok`).
- `db/sql/`: SQL binder (`bind.vok`), cost-based planner (`plan.vok`), vectorized and JIT-compiled query execution (`exec/`), DDL/DML engines (`ddl.vok`, `select.vok`), system catalogs (`catalog/`), and built-in scalar/aggregate/window/JSON functions (`functions/`).
- `db/kv/`: Redis-compatible key-value engine (`local.vok`, `server.vok`, `json.vok`, `search.vok`, `streams.vok`) with embedded Lua 5.1 scripting (`vokvm/lua`).
- `db/pg/` and `db/server/`: PostgreSQL v3 wire protocol (`wire.vok`), connection router and cluster manager (`cluster.vok`), HTTP/gRPC/Elasticsearch-compatible endpoints (`server.vok`, `elastic.vok`), and logical replication.
- `db/ingest/`: bulk ingestion and migration connectors (`migrate.vok`, `stripe.vok`, `starrocks.vok`, `otlp.vok`).
- `db/ml/` (`package: db-ml`): PostgresML-compatible in-database machine learning (`CREATE EXTENSION pgml`), SQL model training, text chunking (`chunk.vok`), embeddings (`embed.vok`), and LLM generation on `@vok/ai`.

## Architectural Rules

- `@vok/db/PATH` resolves to `db/PATH.vok` (`@vok/db` resolves to `db/main.vok`). Distributed as the modular `@vok/db` component (`libvok_db.so`, `libvok_db-ml.so`, and `libvok_tool_db.so` plugin invoked via `vok db` or the thin `vokdb` wrapper).
- `db` never imports `ai` or `hw` directly; all `pgml` AI/ML integration lives in the `db-ml` package (`db/ml/` and `db/pg/main.vok`) so applications using embedded SQL do not link GPU/model runtimes unless requested.

## Documentation

- Guides: [data guide](https://vok.sh/docs/platform/data), [vector search](https://vok.sh/docs/platform/vector), [server](https://vok.sh/docs/platform/vokdb-server), [machine learning](https://vok.sh/docs/platform/ml)
- Internals & Operations: [design](../docs/internals/database.md), [SQL ML internals](../docs/internals/sql-ml.md), [data safety](../../vok/docs/operations/data-safety.md)
- Repository rules: [packages](../structure/packages), [contributor guide](../AGENTS.md)
