---
description: Read and write typed records on GizDB, PostgreSQL, SQLite and ODBC through one handle and one query type.
---
# Access application data

:::status{of="dal"}
:::

This guide owns **data access**. [Model your data](model.md) defines records, validation and policies.
[Use GizDB](data.md) covers the native engine, its SQL, indexes, search and protocols.

Data access has two values and nothing else to learn:

- A **`Query<R>`** says *what* to read, and answers it: `db.from<R>()` starts one on a `Db`, the operators narrow it, and `rows()`, `first()`, `one()`, `count()` read it. `Query.from<R>()` starts one that holds no `Db`; `q.on(db)` gives it one.
- A **`Db`** says *where and as whom*. `Data.open` makes one. It starts the reads and holds the writes.

The same `Query` and the same verbs run on GizDB, PostgreSQL, SQLite and ODBC databases. The verbs mean the same
on a trusted `Db`, on a scoped `Db` (`db.as`) and inside a transaction.

## Open, write and read

```typescript gizlang title="tasks.giz"
import * as Model from "gizmodel/model";
import * as Data from "gizmodel/data";

@Model.Table("tasks")
type Task = { @Model.Key id: string; title: string; done: bool; owner: string; tries: i64; @Model.Version rev: i64; };

function main(): void {
    const db = Data.open(":memory:")!;
    db.install([Model.shape<Task>()])!;
    db.insert({ id: "1", title: "Milk", done: false, owner: "kim", tries: 0, rev: 0 } satisfies Task)!;

    const open = db.from<Task>().filter((t) => !t.done).sorted((t) => t.title);
    for (const t of open.rows()!) { console.log(t.title); }

    db.from<Task>().filter((t) => t.owner === "kim").update((t) => ({ tries: t.tries + 1 }))!;

    let task = db.from<Task>().filter((t) => t.id === "1").one()!;
    task.done = true;
    db.save(task)!;                       // a stale `rev` is a conflict (409)

    db.from<Task>().filter((t) => t.done).remove()!;
    db.dispose()!;
}
```

`Data.open(location, options)` takes one location:

| Location | Database |
| --- | --- |
| a folder | A GizDB folder that `gizdb` or `gizdb/local` serves. With `{ engine: served.engine }` the records ride this process's engine and not SQL text |
| `app.db`, `:memory:` | SQLite |
| `postgres://USER:PASSWORD@HOST/DB?sslmode=verify-full` | PostgreSQL, or a GizDB server |
| `mysql://...`, `odbc:Dialect=NAME;...` | MySQL, MariaDB or another ODBC driver (giz only, not Node) |

Options: `name` (the connection's name), `engine` (the engine this process serves), `live` (a SQL store keeps
the change feed that `watch` reads), `rowLimit` (the most rows `rows` answers; one row more is refused with a 413,
never cut; without it a read has no limit).

## GizDB in this process: disk or memory

`gizdb/local` serves a GizDB engine in your process. One engine and one storage format run in three ways:

| Call | Where the data is | After the process ends | After a power loss |
| --- | --- | --- | --- |
| `Embedded.serve(folder)` | The folder; a commit answers after the disk holds it (the default) | Kept | Kept |
| `Embedded.serve(folder, { sync: false })` | The folder; a commit does not wait for the disk | Kept | The last commits may be lost, never a part of one |
| `Embedded.memory()` | Memory; a new, empty database with no name | Gone | Gone |

```typescript gizlang
import * as Embedded from "gizdb/local";
import * as Data from "gizmodel/data";

const served = Embedded.memory()!;                       // or Embedded.serve("data")!
const db = Data.open("", { engine: served.engine })!;
// ... the same Query and Db verbs ...
db.dispose()!;
served.stop();
```

- `Embedded.memory()` is for tests, analysis and caches. It works on every system: its files are in the memory file
  system where the host has one (Linux), else in the temporary folder, and `stop` removes them.
- A database that must stay until the machine restarts is a folder you name on a memory file system, such as
  `Embedded.serve("/dev/shm/cache", { sync: false })`. The folder is yours: nothing removes it.
- Load many records with one `db.insertAll(records)`. The engine stores them as one batch of typed columns.

## Query: what to read

Each operator takes a typed lambda that the compiler checks against the record type, and gives a new `Query`.
A lambda that cannot become a query is a compile error (`E_EXPR`). A captured value is always a bound parameter,
never query text.

| Operator | Meaning |
| --- | --- |
| `filter((r) => r.total > least && !r.paid)` | The records where the test holds |
| `sorted((r) => r.total, true)` | Order by a value; `true` is descending |
| `skip(n)`, `limit(n)`, `distinct()` | A page; equal rows as one |
| `select((r): Out => ({ name: r.name }))` | Records of another type |
| `summarize((r): Out => ({ owner: r.owner, n: count(), total: sum(r.cents) }))` | One record for each group; `count`, `sum`, `avg`, `min`, `max` are of `gizlang/expr` |
| `union(other, all)` | The rows of both |
| `matching(["title"], words)` | Full-text search on `@Model.Search` fields (GizDB) |

A lambda holds field reads, comparisons, `&&`, `||`, `!`, arithmetic, `??`, null tests, `startsWith`, `endsWith`,
`includes`, and constants of type `i64`, `f64`, `bool`, `string` and `Dec`. A time field is an `i64` in the record;
a constant compared with it is read as a time.

## Joins

A join makes records of a type that you declare. Each field of that type is the field of the same name on one
side. The condition is one lambda over that type, so it compares fields of both sides with every operator that
`filter` has: comparisons, `&&`, `||`, `!`, arithmetic, null tests and the text methods.

```typescript gizlang
import * as Model from "gizmodel/model";
import * as Data from "gizmodel/data";

@Model.Table("people")
type Person = { @Model.Key person: i64; name: string; city: string; boss: i64; };
@Model.Table("orders")
type Order = { @Model.Key order: i64; buyer: i64; total: i64; };

type Line = { order: i64; total: i64; buyer: i64; person: i64; name: string; };
type OpenLine = { order: i64; buyer: i64; person: Option<i64>; name: Option<string>; };

function main(): void {
    const db = Data.open(":memory:")!;
    db.install([Model.shape<Person>(), Model.shape<Order>()])!;
    const orders = db.from<Order>();
    const people = db.from<Person>();
    const lines = orders.join(people, (j: Line) => j.buyer === j.person && j.total > 5).sorted((j) => j.order).rows()!;
    const all = orders.leftJoin(people, (j: OpenLine) => j.buyer === j.person).rows()!;   // name is none without a person
    console.log(`${lines.length} ${all.length}`);
    db.dispose()!;
}
```

| Operator | SQL | knex |
| --- | --- | --- |
| `a.join(b, (j: J) => test)` | `a INNER JOIN b ON test` | `join`, `innerJoin`, `on`, `andOn`, `orOn` |
| `a.leftJoin(b, (j: J) => test)` | `a LEFT JOIN b ON test` | `leftJoin` |
| `a.rightJoin(b, (j: J) => test)` | `b LEFT JOIN a ON test`: the same rows as `a RIGHT JOIN b` | `rightJoin` |
| `a.fullJoin(b, (j: J) => test)` | `a FULL JOIN b ON test` | `fullOuterJoin` |
| `a.crossJoin(b, (j: J) => true)` | `a CROSS JOIN b`. The lambda names `J` and is no condition | `crossJoin` |
| `a.joinUsing(b, ["id"], (j: J) => true, kind)` | `a JOIN b ON a.id = b.id AND test`; `J` has `id` once. `kind` is `"inner"` (the default), `"left"`, `"right"` or `"full"` | `using` |
| `a.matched(b, (j: J) => test)` | `a WHERE EXISTS (SELECT 1 FROM b WHERE test)`; the records are of `a` | `whereExists`, `onExists` |
| `a.unmatched(b, (j: J) => test)` | `a WHERE NOT EXISTS (...)` | `whereNotExists` |
| `a.within("f", b, "g")`, `a.outside("f", b, "g")` | `a WHERE f IN (SELECT g FROM b)`, `NOT IN` | `whereIn`, `whereNotIn` with a subquery |

The rules of the type `J`:

- A field of an outer side can be none: declare it `Option<T>` (the right side of `leftJoin`, the left side of
  `rightJoin`, both of `fullJoin`). A field that is not optional there is refused with its name.
- A name that both sides have is refused. Rename one side first with `select`, or take the name once with
  `joinUsing`. A self-join is a join with a renamed `select` of the same table:
  `people.join(people.select((p): Boss => ({ chief: p.person, chiefName: p.name })), (j: Report) => j.boss === j.chief)`.
- The condition reads the fields of `J` only. Put a field in `J` to compare it, and `select` after the join to
  drop it.
- A side is any `Query`: a filtered read, a projection, a summary or another join. It is a subquery of the join.
  A join is a `Query`: `filter`, `sorted`, `select`, `summarize`, `count`, `sum`, `skip` and `limit` come after it.
- On a scoped `Db` a join is refused, as a projection is: it has no stored row to judge.

The knex condition helpers are the lambda: `onIn` is `j.a === 1 || j.a === 2`, `onNull` is `j.a === null`,
`onNotNull` is `j.a !== null`, `onBetween` is `j.a >= low && j.a <= high`.

Left out, and why:

- A scalar subquery in `select` (knex: a subquery as a column). A lambda holds values, not another `Query`. Use a
  `leftJoin` with a `summarize` of the other side.
- A raw join (knex `joinRaw`). A join's rows are typed records, and SQL text has no type. `db.sql` runs raw SQL.
- A lateral join and a join of more than two sides in one call. Join the result of a join again.

## What each engine answers

Every form below gives the same rows on each engine. The tests are `tests/db/data-access/join.test.giz` (SQLite,
GizDB) and `tests/db/data-access/engines` (PostgreSQL and the ODBC engines, on a build host with the `odbc`
capability: `tools/odbc.giz` makes the pinned drivers and MariaDB server there). On MySQL only the model's action
runs today, not these forms.

| Form | GizDB | SQLite | PostgreSQL | SQLite ODBC | MySQL, MariaDB ODBC |
| --- | --- | --- | --- | --- | --- |
| `filter`: comparisons, `&&`, `\|\|`, `!`, arithmetic, null tests | yes | yes | yes | yes | not run |
| `startsWith`, `endsWith`, `includes` | yes | yes | yes | yes | not run |
| `sorted`, `skip`, `limit` | yes | yes | yes | yes | not run |
| `select`, `summarize`, `count`, `sum` | yes | yes | yes | yes | not run |
| `union` | yes | yes | yes | yes | not run |
| `within`, `outside`, `either` | yes | yes | yes | yes | not run |
| `join`, `leftJoin`, `crossJoin`, `joinUsing` | yes | yes | yes | yes | not run |
| `rightJoin` (written as a LEFT join of the sides exchanged) | yes | yes | yes | yes | not run |
| `fullJoin` | yes | yes | yes | yes | not run |
| `matched`, `unmatched` | yes | yes | yes | yes | not run |
| `matching` (full-text) | yes | no: the engine has no BM25 index | no | no | no |

"Not run" means the test is written and no host has the drivers: the cell is unknown, not a yes. Known before a run:
MySQL and MariaDB have no `FULL JOIN`, and `fullJoin` is not yet rewritten for them (a LEFT join and the unmatched
rows of the other side give the same rows).

## The answers of a Query

A `Query` that holds a `Db` answers. Each answer means the same on a trusted `Db`, a scoped one and in a transaction.

| Answer | Gives |
| --- | --- |
| `q.rows()` | `Vec<R>` |
| `q.first()` | `Option<R>` |
| `q.one()` | `R`; none is a 404 |
| `q.count()`, `q.sum((r) => r.cents)` | `i64` |
| `q.stream((batch) => true)` | Reads a batch of typed columns at a time; `false` stops the read. The memory of a read is one batch |
| `q.watch()` | A `Watch`: `wait(ms)` answers when the selection changes |
| `q.update((r) => ({ field: value }))` | Rows changed. The lambda makes the fields to set, each over the stored record |
| `q.remove()` | Rows removed |
| `q.on(db)` | The same read on another `Db` (a scoped one, a transaction) |

## Db: the verbs

| Verb | Answer |
| --- | --- |
| `db.from<R>()` | A `Query<R>` of every record of `R`, held by this `Db` |
| `db.insert(record, existing?)`, `db.insertAll(records, existing?)` | Rows written. `existing` is `refuse` (the default), `keep`, `replace` or `add` |
| `db.save(record, expected?)` | Writes the record over the stored one of its key. A `@Model.Version` field, or `expected` (the record as it was read), makes a write over a changed record a conflict (409) |
| `db.transaction((tx) => { ... })` | `tx` is a `Db` inside one transaction; the lambda's value is the answer; an error undoes all. `tx.lock(name)` makes the transactions of one subject run in turn (SQL stores) |
| `db.sql(text, params)`, `db.script(text)` | Raw SQL on a SQL store, for a tool: one statement with parameters, or a script of statements |
| `db.install(shapes)` | Makes the tables and indexes that are not there and adds missing columns |
| `db.inSchema(name)`, `db.as(space, principal)`, `db.version()`, `db.dispose()` | The same records in a schema; as a caller; the data version; the end |

Three rules keep writes safe:

- **A write needs a condition on stored records.** `update` and `remove` of a `Query` without a `filter`, of a page (`skip`, `limit`, `distinct`), of a
  projection, a summary or a union are refused: nothing is written.
- **The optimistic lock is a declaration.** Mark one `i64` field `@Model.Version`. `save` writes only while the
  stored count is the record's, and adds one to it. A record that another writer saved is a 409; a record that is
  not there is a 404.
- **One error.** Every verb and answer throws `Model.Rejection`. Its `kind()` is `"missing"`, `"conflict"`, `"denied"`,
  `"invalid"`, `"tooLarge"` or `"failed"`; `message` is for people. GizWeb turns it into the response by its `status`.

## Scope data access to the caller

A `Db` from `Data.open` is trusted. At a page, an API or an agent's tool, use `db.as(space, principal)`:
it gives a `Db` whose every verb the Gate judges (`gizmodel/gate`, `gizmodel/policy`; the annotations are in
[Model your data](model.md#judge-rows-and-fields-with-the-model)).

- A row that the caller may not read is absent from `rows`, `first`, `one` and `count`.
- A field that the caller may not read is none. Declare such a field (`@Model.Read`) optional in its type;
  a field that is not optional shows the empty value of its type in a typed record.
- `insert`, `save` and `remove` need the write role. `save` writes only the fields the caller may write.
- A scoped `Db` refuses `sql`, a bulk `update`, and a read of a projection, a summary or a union: those have no
  stored row to judge. Summarize on a trusted `Db`, or read the rows and fold them.
- `scoped.trusted()` is the same `Db` without the caller, for the host's own work (a worker's claim, an audit line).

GizWeb's forms and grids have a `Shape` and no type. They use the row verbs of the same `Db`: `row`, `keys`,
`createRow`, `createRows`, `saveRow`, `patchRow`, `removeRow`, `hasRow`. Code that has the record type uses `insert` and
`save`.

## Live changes

`q.watch()` follows the records that `q` selects. Open it before you read them.

```typescript gizlang
import * as Model from "gizmodel/model";
import * as Data from "gizmodel/data";

@Model.Table("tasks")
type Task = { @Model.Key id: string; title: string; done: bool; };

function main(): void {
    const db = Data.open(":memory:")!;
    db.install([Model.shape<Task>()])!;
    let watch = db.from<Task>().filter((t) => !t.done).watch()!;
    const change = watch.wait(30000)!;      // { keys, whole, lost }
    watch.dispose()!;
}
```

- `keys` holds the keys of the rows that came, went or changed. `whole` means "read the selection again".
  `lost` means the watch was retired and followed again: read again.
- A watch means what a read means. On a scoped `Db` a change is always `whole`, so no key of a hidden row is
  told; read again through the Gate.
- A served GizDB engine watches natively. A SQL store needs `{ live: true }`: the `Db` then writes a change notice
  in the same transaction as each write. A client that writes to that database another way is not seen. A server
  that receives an external change stream keeps its own feed (`gizmodel/relay`, `Relay.ingest` after the source
  commits) and passes it to `Data.connect`. Inside a transaction that such a server holds itself,
  `Data.inside(tx)` is the `Db` of that transaction.
- A GizWeb page follows its reads for you; see [GizWeb live updates](web.md#live-updates).

## Other databases

| Database | Verified by tests | Notes |
| --- | --- | --- |
| GizDB (served folder or engine) | reads, writes, scopes, native watch | `matching` (BM25) is GizDB only |
| PostgreSQL | reads, writes, schemas, feed watch | TLS: `sslmode=require`, `verify-ca`, `verify-full`; `sslrootcert=FILE`. `&pool=N` sets the pool |
| SQLite | reads, writes, attached schemas, feed watch | GizWeb's `Local.app` refuses a `.db` `DATABASE_URL`; direct use is fine |
| MySQL, MariaDB, other ODBC | typed reads | Needs the system driver manager and the driver. Writes use the SQL of GizDB and PostgreSQL (`ON CONFLICT`); test them on your driver |

What an engine lacks is refused with a message, never approximated. Never write a password into source or logs.
A CSV or Parquet file is read by GizDB (`fileSource` of `gizdb/sql/source`), not by `Data.open`.

A `Query` runs on one `Db`. Two databases share no snapshot and no transaction, so there is no verb across
them: read each, or copy one into the other.

## Migrations and operations

`db.install` adds tables, indexes and missing columns, and renames a column that the type marks `@was`.
A staged change with a backfill is in [Change the model](model.md#change-the-model). Backups, roles, TLS and
quotas of a GizDB server are in the [server guide](gizdb-server.md).

## Troubleshooting

| Symptom | Check | Response |
| --- | --- | --- |
| `Data.open` cannot reach a folder | Does a process serve that GizDB folder? | Start it with `gizdb/local` or `gizdb serve` |
| PostgreSQL TLS fails | `sslmode`, host, trusted CA | Set `sslrootcert`; use a certificate of the real host |
| MySQL/ODBC does not connect | Driver manager, driver, DSN, credentials | Run one `db.sql("SELECT 1")` first |
| A read is a 413 | `rowLimit` of the `Db` | Page with `limit`, or read with `stream` |
| `save` is a 409 | Another writer saved the record | Read it again and save again |
| A scoped read is a 403 | The query is a projection, a summary or a union | Read the stored records |
| A change does not reach the watch | Was the write made through this `Db`? | Use `{ live: true }`, or ingest the external change stream |

## Reference

| Module | Responsibility |
| --- | --- |
| `gizmodel/data` | `Data.open`, `Db` and its verbs, scopes, transactions, watches |
| `gizmodel/query` | `Query<R>` and its operators |
| `gizmodel/model` | Record Shape, fields, validation and DDL (see [Model guide](model.md)) |
| `gizdb/local` | Serves a GizDB folder in this process (`Embedded.serve`) |
| `gizlang/sql` | The SQL driver under a `Db`: SQLite, PostgreSQL and ODBC |

A framework that builds queries at run time (a grid over any Shape) uses the tree under `Query`
(`gizmodel/sql/tree`) and the write specs of `gizmodel/data`. An application does not need them.

The checks are `tests/db/data-access`, `tests/db/relay/run.giz` and `tests/web/data/records/run.giz`.
