# @giz/model

GizModel (`model/`): the application data modeling, policy enforcement, and multi-dialect SQL AST/parser layer built on `gizlang/sql`.

```ts
import * as Model from "@giz/model/model";
import * as Policy from "@giz/model/policy";
import * as Data from "@giz/model/data";
import * as Query from "@giz/model/query";
```

## Layout

- `model/model.giz`, `model/typed.giz`, `model/schema.giz`: canonical owners of `Shape` and `Operation`. Defines typed record schemas, field constraints, migrations, and operation metadata (risk, idempotency, approval, audit).
- `model/policy.giz`: canonical owner of `Policy`, defining row-level and field-level access grants across tables, forms, and live queries.
- `model/store.giz`, `model/query.giz`, `model/source.giz`: typed query builder, relational/document store abstraction, and external data source connectors.
- `model/core/`: shared indexing primitives, BM25/typeahead text analyzer (`analyzer.giz`) with Unicode NFKC, English stemming, and Hangul jamo/keyboard-layout awareness, plus vector index configuration.
- `model/sql/`: unified multi-dialect SQL lexer (`lex.giz`), parser (`parse.giz`), renderer (`render.giz`), type system (`types/`), and catalog metadata (`catalog/`) supporting PostgreSQL, SQLite, MySQL, Oracle, T-SQL, DuckDB, Snowflake, and Databricks syntax.

## Documentation

- Guides: [Model your data](../docs/guides/model.md), [Data access](../docs/guides/data-access.md)
- Reference: [SQL reference](https://gizstack.com/docs/platform/gizdb-sql)
- Platform concepts: [GizStack platform](../docs/internals/platform.md), [Repository structure](../docs/internals/repository.md)
