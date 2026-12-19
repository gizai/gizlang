# @vok/model

VokModel (`model/`): the application data modeling, policy enforcement, and multi-dialect SQL AST/parser layer built on `vok/sql`.

```ts
import * as Model from "@vok/model/model";
import * as Policy from "@vok/model/policy";
import * as Data from "@vok/model/data";
import * as Query from "@vok/model/query";
```

## Layout

- `model/model.vok`, `model/typed.vok`, `model/schema.vok`: canonical owners of `Shape` and `Operation`. Defines typed record schemas, field constraints, migrations, and operation metadata (risk, idempotency, approval, audit).
- `model/policy.vok`: canonical owner of `Policy`, defining row-level and field-level access grants across tables, forms, and live queries.
- `model/store.vok`, `model/query.vok`, `model/source.vok`: typed query builder, relational/document store abstraction, and external data source connectors.
- `model/core/`: shared indexing primitives, BM25/typeahead text analyzer (`analyzer.vok`) with Unicode NFKC, English stemming, and Hangul jamo/keyboard-layout awareness, plus vector index configuration.
- `model/sql/`: unified multi-dialect SQL lexer (`lex.vok`), parser (`parse.vok`), renderer (`render.vok`), type system (`types/`), and catalog metadata (`catalog/`) supporting PostgreSQL, SQLite, MySQL, Oracle, T-SQL, DuckDB, Snowflake, and Databricks syntax.

## Documentation

- Guides: [Model your data](../docs/guides/model.md), [Data access](../docs/guides/data-access.md)
- [Model reference](https://gizstack.com/docs/reference/model)
- Platform concepts: [Vok Cloud platform](../docs/internals/platform.md), [Repository structure](../docs/internals/repository.md)
