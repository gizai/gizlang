---
description: Declare record models, validation, relations, schema migrations and access policies in Gizlang.
---
# Model your data

This guide owns the record definition: one Gizlang type gives the table, its field rules,
form inputs, JSON values and access policy. Use [Data access](data-access.md) to open
external databases, run typed queries, handle transactions and subscribe to changes.
For GizDB engine SQL and its server, use [GizDB](data.md).

:::status{of="dal"}
:::

## Before you start

You need:

- The Gizlang toolchain. Refer to the [installation guide](../quickstart.md).
- Model annotations are in `gizmodel/model`. For the DAL and drivers, see [Data access](data-access.md).

## Declare the model

A model is a record type. Annotations from `gizmodel/model` give its table, key, indexes,
relations and input rules. Each field type gives the column type and the input decoder.

```typescript gizlang
import {Option} from "gizlang/core";
import * as Model from "gizmodel/model";
import {Dec} from "gizdb";

/** An order of a customer. */
@Model.Table("orders") @Model.Submit("Save")
export type Order = {
    @Model.Key
    id: i64;
    @Model.References("customers", "id", "restrict") @Model.Index("customer")
    customer: i64;
    @Model.Values("open,paid,void") @Model.Label("State")
    state: string;
    @Model.Min(0)
    amount: Dec;
    note: Option<string>;
};
```

Do these steps:

1. Write the model in a file, for example `model.giz`.
2. Read the Shape where you need it: `Model.shape<Order>()`. The program reads the declaration, its docs and its
   annotations at run time (`Memory.describe`), so no file is generated and a change of the type is a change of the Shape.
3. Keep the Shape in a variable when you use it more than once: reading a declaration takes work.
   `Model.rowOf<Order>(shape, order)` makes the row of a record, `Model.valueOf<Order>(shape, values)` the record of a row.

The Shape is the one type source:

| Use | Function |
| --- | --- |
| Table DDL for `dialectOf("postgres")`, `"sqlite"` or `"mysql"` | `Model.ddl(shape, dialect)` |
| Decode a form or a JSON body (every field problem in one rejection) | `Model.read(shape, fields)` |
| Decode a stored row | `Model.rowValues(shape, row)` |
| Input attributes and display text | `Forms.inputAttributes(field)`, `Model.displayValue(field, value)` |
| JSON with exact integers (2^53 and more become strings) | `Model.json(shape, values)` |

## Try the model in one file

This program uses a record type with no web app. It reads the Shape, makes the table for SQLite, checks a form
with three problems, turns a record into a row and the row into JSON, and flattens a record to words and back.
It is `examples/cli/orders.giz`, and a test checks its output.

```typescript gizlang file="examples/cli/orders.giz"
// A model without a web app: one record type is the table, the form check, the stored row and the JSON.
// The program reads the type while it runs (`Model.shape`, `Memory.describe`), so no file is generated.
// Run: giz examples/cli/orders.giz
import * as Model from "gizmodel/model";
import * as Memory from "gizlang/memory";
import {dialectOf} from "gizmodel/sql/types/dialect";

/** An order of a customer. */
@Model.Table("orders") @Model.Submit("Save")
type Order = {
    @Model.Key
    id: i64;
    @Model.Values("open,paid,void") @Model.Label("State")
    state: string;
    @Model.Min(0)
    cents: i64;
    note: Option<string>;
};

function main(): void {
    // The Shape: read once from the declaration, its annotations included.
    const shape = Model.shape<Order>();
    console.log(`${shape.name} is table ${shape.table!} with ${shape.fields.length} fields`);

    // The table, for each SQL engine.
    for (const statement of Model.ddl(shape, dialectOf("sqlite"))!) { console.log(statement); }

    // A form: every problem comes back in one rejection.
    const bad = Model.noFields().with("id", "1").with("state", "lost").with("cents", "-5");
    try {
        void try Model.read(shape, bad);
        console.log("accepted");
    } catch (rejection) {
        for (const problem of rejection.problems) { console.log(problem.message); }
    }

    // A record becomes a stored row and comes back; the JSON is made from the row.
    const order: Order = { id: 7, state: "paid", cents: 1250, note: "gift" };
    const row = Model.rowOf<Order>(shape, order);
    console.log(string(Model.json(shape, row)));
    const back = Model.valueOf<Order>(shape, Model.valuesOf<Order>(shape, order));
    console.log(`${back.state} ${back.cents}`);

    // Any record flattens to words and back, with no generated code.
    const again = Memory.unflatten<Order>(Memory.flatten(order));
    console.log(`${again.id}`);
}
```

```text output
Order is table orders with 4 fields
CREATE TABLE IF NOT EXISTS "orders" ("id" INTEGER NOT NULL, "state" TEXT NOT NULL, "cents" INTEGER NOT NULL, "note" TEXT, PRIMARY KEY ("id")) WITHOUT ROWID
State: Choose an allowed value.
cents: 0 is the minimum.
{"id":7,"state":"paid","cents":1250,"note":"gift"}
paid 1250
7
```

The program reads the type while it runs. `Memory.describe<T>()` (`gizlang/memory`) gives the declaration of a type
with its docs and annotations, `Model.shape<T>()` builds the Shape from it, and `Memory.flatten` and
`Memory.unflatten<T>` turn any record into words and back. Nothing is generated, so a change of the type is a
change of the Shape on the next build.

## Query by lambdas

A find takes lambdas over the record, not column names. Each lambda becomes SQL (`gizlang/expr`). A value that it
captures is read when the query is made.

```
import {count, sum} from "gizlang/expr";
const big = Data.find(db, Model.find<Order>().filter((o) => o.cents >= least).sorted((o) => o.cents, true).limit(10))!;
const byState = Data.summarize(db, Model.find<Order>(), (o) => ({ state: o.state, n: count(), cents: sum(o.cents) }))!;
```

`Data.summarize` makes one record of the lambda's type for each group. A field that is no aggregate (`state`) groups
the records. With no such field, the result is one record. The find's order and limit apply to the records it makes.

`Model.Frame<R>` is the same read named for analysis: the filter, the sort, the page size and DISTINCT compose into
one lazy read, and the whole read lowers into one tree when it runs, before an engine sees it. `distinct()` folds
equal whole rows into one, with NULLs equal among them, as SQL reads them: it has a meaning on a relation whose whole
rows can be equal, beyond a unique key.

```
const every = Data.find(db, Model.find<Order>().distinct().sorted((o) => o.cents, true).limit(10))!;
```

## Name the actions of an app

An action is a function of the app's context and an input record. It gives a record or a rejection. The
registry is a function in your code, and the web layer, the agent tools and the tests read the same list:

```typescript gizlang
import * as Model from "gizmodel/model";

export type Session = { actor: string; };
type Rename = { id: i64; name: string; };
type Renamed = { id: i64; name: string; };

function rename(s: Session, input: Rename): Renamed throws Model.Rejection {
    return { id: input.id, name: input.name };
}
export function actions(): Vec<Model.Action<Session>> {
    return [Model.action<Session, Rename, Renamed>("rename", "Rename a record.", rename)];
}
function main(): void {
    const s: Session = { actor: "kim" };
    const out = Model.dispatch(actions(), s, "rename", true, Model.noFields().with("id", "3").with("name", "Bo"));
    match (out) { Model.Outcome.done(json) => { console.log(string(json)); } Model.Outcome.rejected(r) => { console.log(r.message); } Model.Outcome.unknown() => { console.log("unknown"); } }
    console.log(string(Model.handlers(actions()).length));
}
```

```text output
{"id":3,"name":"Bo"}
1
```

- `Model.handlers(actions())` gives the form and tool descriptions of the registry for `Web.shell` and `Web.actions`.
- `Model.dispatch(actions(), session, id, bare, fields)` runs one action with the fields of a form or a JSON body, and
  answers with an `Outcome`. A name that is not in the registry gives `Outcome.unknown`.
- Build the registry inside a task that uses it: an action closure cannot be captured by `Task.thread`.

The [web guide](web.md) builds a whole app on these two functions.

See [Data access](data-access.md#choose-the-right-data-layer) for CRUD, SQL, typed queries
and driver selection. The same Model Shape works with the DAL and web actions.

## Change the model

A model change is a migration. Do these steps:

1. Change the record type.
2. Let the schema planner (`Schema.changes`, which `Store.migrate(db, shape)` runs) compare the new Shape
   with the table. It gives the schema statements: add a column, widen a type, add an index. It refuses a change that loses
   data, unless you give an explicit contract step.
3. Put the steps in a `Migrate.Migration` (`gizdb/migrate`): schema steps, data steps
   (`Backfill`, which moves rows in bounded batches) and contract steps.
4. Run `Migrate.apply(connection, migration, limits)`. The migration runs online. Each batch is
   one transaction with its progress. `Migrate.status(connection, id)` shows the progress.
   Run `apply` again with the same migration to continue after a stop or a conflict.
5. Until the contract step, write the old and the new fields in your application. A batch
   does not replay rows that change behind it.

To copy data from StarRocks, use `gizdb migrate copy`, `verify` and `compare`. To move from PostgreSQL, read
[Migration](migrate.md).

## Control access

The Policy (`gizmodel/policy`) keeps grants on records and the ancestry of records in two
tables. A record inherits the grants of its ancestors.

| Step | Function |
| --- | --- |
| The Shapes of the two tables (`Data.provision` makes them) | `Policy.shapes()` |
| Put records under a parent, in the transaction that inserts them | `Policy.place(nodes, parent)` |
| Select the records of a subtree (`Model.Find.within(name, descendants(ref), "descendant")`) | `Policy.descendants(ref)` |
| Move a record with its subtree (a cycle is refused) | `Policy.move(node, parent)` |
| Give or remove a role | `Policy.grant(principal, target, role, expires, now, by)`, `Policy.revoke(principal, target)` |
| Decide for an actor | `Policy.decide(source, actor, target, risk, now)` |

A record without ancestry has no access (default deny). An agent gets the lowest of its own
grant, its person's grant and its ceiling.

### Judge rows and fields with the Model

The Gate (`model/gate.giz`, used through `Data.as`) applies the Policy to the rows of a Shape, so a page, an API
call, an agent's tool and a job that use one `Data.Scoped` are judged by one function. A table is the record
`SPACE/table/NAME`; a row is `SPACE/NAME/KEY` below it, or below the row that its `@Model.Within` field names. A key
of a judged Shape is a required text or integer. Any text is a key ("user:1", a URL): a part of other characters than
letters, digits and `- . _ ~` is held in its reference as `:` and its UTF-8 bytes in hexadecimal. `Gate.record(scope,
shape, values)` gives the reference of a row, to grant on it.

| Annotation | Meaning |
| --- | --- |
| `@Model.Access("viewer", "editor")` on the type | The least role that reads a row, and the least role that writes it (these are the defaults) |
| `@Model.Read("manager")` on a field | The role that reads the field; a lower role sees NULL, per row |
| `@Model.Write("manager")` on a field | The role that writes the field |
| `@Model.Within` on a reference | The row is placed below the row that the field names: a grant on the parent reaches it |
| `@Model.Computed("SQL")` on a field | A read-only field that the database computes from the row |
| `@Model.Display` on a field | The field that names a record in lists and pickers |

```
const mine = Data.as(db, "acme", Security.Principal.person("kim"), now)!;
Data.provision(mine, [Model.shape<Project>()]);     // tables, Policy tables, kim owns the table
const rows = Data.rows(mine, Model.findRows(shape).startsWith("name", "A").order("name").limit(25))!;
Data.create(mine, shape, values); Data.update(mine, shape, values); Data.remove(mine, shape, key);
```

A read adds the Policy to the query, so a row the actor may not read is never selected, and a field above its role
is NULL. A write is decided before it runs and is placed in the Policy in the transaction that inserts it. A
`Data.Db` without a scope is trusted code; give pages and tools a `Data.Scoped`.

A field may be a record of its own or a list. A nested record is stored as columns prefixed by the field's name
(`ship: Address` makes `ship_street` and `ship_zip`, and `("to")` on `ship` changes the prefix to `to_`),
at any depth; its fields keep their annotations. A `Vec<string>` or `Vec<i64>` is one JSON text column. A
recursive record, an optional record and a list of records are refused with the field's name.

## Show the data

GizWeb renders the rows of a Shape into HTML. A filter is a GET form, so it works without
JavaScript. Refer to [GizWeb live updates](web.md#live-updates) for DOM patches and
[Data access live subscriptions](data-access.md#live-changes-from-database-to-browser)
for how the DAL delivers committed changes.

## Reference

| Module | Owns |
| --- | --- |
| `gizmodel/model` | `Shape`, type annotations, input decoding, JSON, actions and DDL |
| `gizmodel/policy` | Grants, ancestry, roles and record-level access decisions |
| `gizmodel/gate` | Enforces row and field policy on scoped model operations |
| `gizmodel/schema` | Checked schema changes before migrations |
| `gizdb/migrate` | Bounded and resumable migration steps for a Model |

See [Data access](data-access.md#reference) for connections, drivers, transactions,
typed queries, external sources and change delivery.
