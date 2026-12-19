---
description: Declare record models, validation, relations, schema migrations and access policies in Vok.
---
# Model your data

This guide owns the record definition: one Vok type gives the table, its field rules,
form inputs, JSON values and access policy. Use [Data access](data-access.md) to open
external databases, run typed queries, handle transactions and subscribe to changes.

:::status{of="dal"}
:::

## Before you start

You need:

- The Vok toolchain. Refer to the [installation guide](../quickstart.md).
- Model annotations are in `@vok/model/model`. For the DAL and drivers, see [Data access](data-access.md).

## Declare the model

A model is a record type. Annotations from `@vok/model/model` give its table, key, indexes,
relations and input rules. Each field type gives the column type and the input decoder.

```typescript vok
import {Option} from "vok/core";
import * as Model from "@vok/model/model";

/** An order of a customer. */
@Model.Table("orders") @Model.Submit("Save")
export type Order = {
    @Model.Key
    id: i64;
    @Model.References("customers", "id", "restrict") @Model.Index("customer")
    customer: i64;
    @Model.Label("State")
    state: "open" | "paid" | "void";
    @Model.Min(0)
    cents: i64;
    note: Option<string>;
};
```

Do these steps:

1. Write the model in a file, for example `model.vok`.
2. Read the Shape where you need it: `Model.shape<Order>()`. The program reads the declaration, its docs and its
   annotations at run time (`Memory.describe`), so no file is generated and a change of the type is a change of the Shape.
3. Keep the Shape in a variable when you use it more than once: reading a declaration takes work.
   `Model.rowOf<Order>(shape, order)` makes the row of a record, `Model.valueOf<Order>(shape, values)` the record of a row.

The Shape is the one type source:

| Use | Function |
| --- | --- |
| Table DDL for a dialect (`dialectOf("postgres")`, `"sqlite"` or `"mysql"`, of `@vok/model/sql/types/dialect`) | `Model.ddl(shape, dialect)` |
| Decode a form or a JSON body (every field problem in one rejection) | `Model.read(shape, fields)` |
| Decode a stored row | `Model.values(shape, row)` |
| Input attributes and display text | `Forms.inputAttributes(field)`, `Model.display(field, value)` |
| JSON with exact integers (2^53 and more become strings) | `Model.json(shape, values)` |

## Try the model in one file

`examples/data/model.vok` uses a record type with no web app. It reads the Shape,
makes the table for SQLite, checks a form with two problems, and turns a record into a row and the row into JSON:
`vok examples/data/model.vok`. Its `// expect:` lines are its output, and a test checks them.

The program reads the type while it runs. `Memory.describe<T>()` (`vok/memory`) gives the declaration of a type
with its docs and annotations, `Model.shape<T>()` builds the Shape from it, and `Memory.flatten` and
`Memory.unflatten<T>` turn any record into words and back (`examples/systems/memory.vok`). Nothing is generated, so a change of the type is a
change of the Shape on the next build.

## Query by lambdas

A query takes lambdas over the record, not column names. Each lambda becomes SQL (`vok/expr`). A value that it
captures is read when the query is made.

For an app table, `orders.where(o => o.cents >= least)` reads rows directly in a page or a native
handler. For a composable query, use `filter` as below. The query builder's `where` takes a SQL expression.

```
import {count, sum} from "vok/expr";
type ByState = { state: string; n: i64; cents: i64; };
const big = db.from<Order>().filter((o) => o.cents >= least).sorted((o) => o.cents, true).limit(10).rows()!;
const byState = db.from<Order>().summarize((o): ByState => ({ state: o.state, n: count(), cents: sum(o.cents) })).rows()!;
```

`summarize` makes one record of the lambda's type for each group. A field that is no aggregate (`state`) groups
the records. With no such field, the result is one record. The query's order and limit apply to the records it makes.

Each operator gives a new `Query<R>`. The filter, the sort, the page size and DISTINCT compose into one lazy read,
and the whole read lowers into one tree when it runs, before an engine sees it. `distinct()` folds equal whole rows
into one, with NULLs equal among them, as SQL reads them: it has a meaning on a relation whose whole rows can be
equal, beyond a unique key.

```
const every = db.from<Order>().distinct().sorted((o) => o.cents, true).limit(10).rows()!;
```

To delete one record, use `db.remove<Order>(order)`. It matches all key fields and requires one
affected row. On a scoped database the Gate checks the write role and removes the record's grants.
Keep the scope for records that have grants. A trusted transaction can use `tx.remove<Order>(order)`
on its own application data. A bulk delete still requires an explicit condition.

## Name the actions of an app

An action is a function of the app's context and an input record. It gives a record or a rejection. The
registry is a function in your code, and the web layer, the agent tools and the tests read the same list:

```typescript vok
import * as Model from "@vok/model/model";

export type Session = { actor: string; };
type Rename = { id: i64; name: string; };
type Renamed = { id: i64; name: string; };

function rename(s: Session, input: Rename): Renamed throws Model.Rejection {
    return { id: input.id, name: input.name };
}
const renaming = Model.action<Session, Rename, Renamed>("rename", "Rename a record.", rename);
export function actions(): Vec<Model.AnyAction<Session>> { return [renaming.any]; }
function main(): void {
    const s: Session = { actor: "kim" };
    const out = Model.dispatch(actions(), s, "rename", true, Model.noFields().with("id", "3").with("name", "Bo"));
    match (out) { Model.Outcome.done(json) => { console.log(string(json)); } Model.Outcome.rejected(r) => { console.log(r.message); } Model.Outcome.redirect(url) => { console.log(url); } Model.Outcome.unknown() => { console.log("unknown"); } }
    console.log(string(Model.handlers(actions()).length));
    console.log(renaming.call(s, { id: 4, name: "Al" }).name);
}
```

```text output
{"id":3,"name":"Bo"}
1
Al
```

- `Model.action` gives the typed Action: `call` runs it in server code with a typed input, and `any` is its entry in a
  registry, which a page's form, an agent's tool and the JSON API reach by its handler id.
- `Model.redirecting(name, doc, hosts, run)` is an action that sends the person to an address, as a checkout sends them to
  the payment provider: a path of this site, or an `https://` address on one of HOSTS, and no other. A form without
  script gets a 303, the page kernel opens it, and an agent reads `{"redirect": …}`.
- `Model.handlers(actions())` gives the form and tool descriptions of the registry for `Server.shell`.
- `Model.dispatch(actions(), session, id, bare, fields)` runs one action with the fields of a form or a JSON body, and
  answers with an `Outcome`. A name that is not in the registry gives `Outcome.unknown`.
- Build the registry inside a task that uses it: an action closure cannot be captured by `Task.thread`.

The [web guide](app.md) builds a whole app on these two functions.

See [Data access](data-access.md#db-the-verbs) for the verbs, typed queries
and driver selection. The same Model Shape works with the DAL and web actions.

## Change the model

Start with an additive change to the record type. Use `db.install([shape])` on a test database and check existing rows.
For changes to existing values or columns, follow [Migrations and operations](data-access.md#migrations-and-operations).

## Control access

The Policy (`@vok/model/policy`) keeps grants on records and the ancestry of records in two
tables. A record inherits the grants of its ancestors.

| Step | Function |
| --- | --- |
| The Shapes of the two tables (`db.install` makes them) | `Policy.shapes()` |
| Put records under a parent, in the transaction that inserts them | `Policy.place(nodes, parent)` |
| Select the records of a subtree, on a `Query<R>` | `q.within(name, Query.from<Policy.AncestryRow>().filter((it) => it.ancestor === ref.text()).values(), "descendant")` |
| Move a record with its subtree (a cycle is refused) | `Policy.move(node, parent)` |
| Give or remove a role (returns `Policy.Write`, run via `db.write`) | `Policy.grant(principal, target, role, expires, now, by)`, `Policy.revoke(principal, target)` |
| Decide for an actor | `Policy.decide(source, actor, target, needed, now, kept?)` |

`Policy.grant` takes a `Security.ResourceRef` record (`{ space, type, key }`, not a string) and returns a `Policy.Write` executed via `db.write`:

```vok sketch
const tableRef: Security.ResourceRef = { space: app.space, type: "table", key: "products" };
const by: Security.Principal = Security.Principal.person(ownerId);
const grantWrite = Policy.grant(
    Security.Principal.public(),
    tableRef,
    Security.Role.viewer(),
    0,
    sys.time(),
    by
)!;
db.write([grantWrite], "conflict")!;
```

For automated external callers (webhooks, cron jobs), use `Security.Principal.system("stripe-webhook")` with `db.as(space, principal, now)` instead of bypassing policies with `db.trusted()`.

A record without ancestry has no access (default deny). An agent gets the lowest of its own
grant, its person's grant and its ceiling.

### Judge rows and fields with the Model

The Gate (`model/gate.vok`, used through `db.as`) applies the Policy to the rows of a Shape, so a page, an API
call, an agent's tool and a job that use one scoped `Db` are judged by one function. A table is the record
`SPACE/table/NAME`; a row is `SPACE/NAME/KEY` below it, or below the row that its `@Model.Within` field names. A key
of a judged Shape is a required text or integer. Any text is a key ("user:1", a URL): a part of other characters than
letters, digits and `- . _ ~` is held in its reference as `:` and its UTF-8 bytes in hexadecimal. `Gate.record(scope,
shape, values)` gives the reference of a row, to grant on it.

| Annotation | Meaning |
| --- | --- |
| `@Model.PublicRead` on the type | Every visitor (anonymous and signed-in) may read rows while writes stay governed by Gate (equivalent to `@Model.Access("public", "editor")`) |
| `@Model.Access("viewer", "editor")` on the type | The least role that reads a row, and the least role that writes it (these are the defaults) |
| `@Model.Read("manager")` on a field | The role that reads the field; a lower role sees NULL, per row |
| `@Model.Write("manager")` on a field | The role that writes the field |
| `@Model.Within` on a reference | The row is below the row that the field names: what reaches the parent reaches it |
| `@Model.Under("team")` on a text field | The row is below the Policy record `SPACE/team/VALUE` (a team, a group, a person's space) |
| `@Model.Grants("team", "org", "user", "role")` on a record | Each row is a grant: the person in `user` holds `role` on `SPACE/team/ORG`, read in place |
| `@Model.By` on a text field | Who wrote the row (`person:ID`): a scoped write sets it to its person, and a change keeps it |
| `@Model.Transition("from", "to")` on a field | Repeatable state-machine transition enforced on `save`/`patch` (invalid transitions reject with `422`) |
| `@Model.Computed("SQL")` on a field | A read-only field that the database computes from the row |
| `@Model.Display` on a field | The field that names a record in lists and pickers |

```
const mine = db.as("acme", Security.Principal.person("kim"), now)!;
mine.install([Model.shape<Project>()])!;            // tables, Policy tables, kim owns the table
const rows = mine.from<Project>().filter((it) => it.name.startsWith("A")).sorted((it) => it.name).limit(25).rows()!;
mine.createRow(shape, values)!; mine.saveRow(shape, values)!; mine.removeRow(shape, key)!;
```

A read adds the Policy to the query, so a row the actor may not read is never selected, and a field above its role
is NULL. Scoped `Db` also supports read-only `select`, `summarize`, `join`, `leftJoin`, `union`, and `sum` while
applying row filters and `@Model.Read` column masks at every underlying base table before any outer filter or
aggregate runs. A write is decided before it runs and is placed in the Policy in the transaction that inserts it.
A `Db` from `Data.open` is trusted code; give pages and tools a scoped one, from `db.as(...)`.

One rule judges every level of access: a grant reaches a row when it is on the row itself, on its table (its owner),
on the record its `@Model.Under` field names, on its `@Model.Within` parent by this same rule, or on any record above
those in the Policy. So one Space holds the rows of many teams: an organization is a record above its teams (`Policy.move`),
a group is a record whose grant makes members, a team's role reaches all of its rows, and a grant on one row shares
that row with one person. A row's parents come from its own values, so a row that trusted code wrote is judged the same
as one written through the Gate, and a row under no record of the reader's is read by no one. The condition is plain
SQL (`OR`, `EXISTS`, `IN (SELECT ...)`): the SQL stores run the same rule. A table of `@Model.Grants` rows
(vokapp's team members) is read as grants where they are, after `install`: a changed or removed row changes access in
its own transaction, and an open live page follows it.

A field may be a record of its own or a list. A required nested record is stored as columns prefixed by the field's name
(`ship: Address` makes `ship_street` and `ship_zip`, and `@Model.Column("to")` on `ship` changes the prefix to `to_`),
at any depth; its fields keep their annotations. An optional record (`ship?: Address` / `Option<Address>`), a list of
records (`variants: Vec<Variant>`), or a `Vec<string>` / `Vec<i64>` is stored as one JSON text column. Recursive
records remain refused.

## Show the data

VokApp renders the rows of a Shape into HTML. A filter is a GET form, so it works without
JavaScript. Refer to [VokApp live updates](app-live.md#live-updates) for DOM patches and
[Data access live subscriptions](data-access.md#live-changes)
for how the DAL delivers committed changes.

## Reference

| Module | Owns |
| --- | --- |
| `@vok/model/model` | `Shape`, type annotations, input decoding, JSON, actions and DDL |
| `@vok/model/policy` | Grants, ancestry, roles and record-level access decisions |
| `@vok/model/gate` | Enforces row and field policy on scoped model operations |
| `@vok/model/schema` | Checked schema changes before migrations |

See [Data access](data-access.md#reference) for connections, drivers, transactions,
typed queries, external sources and change delivery.
