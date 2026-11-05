---
description: Move to GizStack from Node.js or Bun, Next.js, PostgreSQL, Redis, S3, Vercel or Supabase, with the equivalent of each thing you use today.
---
# Move to GizStack

Each section maps what you use today to its GizStack equivalent. Your clients and tools keep
working where GizStack speaks their protocol: PostgreSQL, Redis, S3 and Kafka.

## From Node.js or Bun

| You use | In Gizlang |
| --- | --- |
| `node app.js`, `bun run app.ts` | `giz run main.giz` |
| `npm test`, `bun test` | `giz test` |
| `tsc --noEmit` | `giz check main.giz` |
| Prettier | `giz fmt` |
| `node --watch`, nodemon | `giz live main.giz`, which also keeps state |
| `throw` and `try` | `Result` and `try`. A failure is a value. |
| `async`, promises | Tasks and channels (`gizlang/task`) |
| `http.createServer`, `Bun.serve` | `Http.serve` (`gizlang/http`) |
| `fetch` | `gizlang/http` and `gizlang/tls` |
| A bundler and a runtime | `giz build main.giz -o app`: one native executable |

To keep JavaScript or TypeScript source, run it on the [compatibility VM](javascript-python.md).
Porting an application to native `.giz` is a separate path; the table above maps the concepts used in that port.
Check the VM's documented compatibility before moving an existing application.

## From Next.js

| Next.js | GizWeb |
| --- | --- |
| Pages and the App Router | Routes are data: `router` and typed targets |
| React components | Typed component functions in TSX syntax |
| Server actions | Actions: typed functions that forms, the API and agents call |
| Hydration | None. Server HTML is the state; a kernel of about 10 KB (compressed) adds interaction. |
| An ORM (Prisma, Drizzle) | One record type for columns and validation ([Model your data](model.md)), with queries in [Data access](data-access.md) |
| A realtime service | Live views that follow the database |
| `next build && next start` | `giz build` and one process for each CPU |

The same comments app on both: {{bench.web-app.startup.gizlang}} against {{bench.web-app.startup.nextjs}} to the first page, {{bench.web-app.rps.gizlang}}
against {{bench.web-app.rps.nextjs}} on one CPU ([benchmarks](../operations/benchmarks.md)).

## From PostgreSQL

:::status{of="gizdb-server"}
:::

GizDB speaks the PostgreSQL wire protocol. `psql`, pgbench and client drivers
(node-postgres, psycopg, JDBC, `gizlang/sql/postgres`) connect, but not every PostgreSQL
function, catalog or ORM migration is compatible. In particular, **`pg_dump` is not a
supported backup tool for GizDB**; use the [GizDB server backup](gizdb-server.md#back-up-and-restore-to-a-point-in-time).

```sh
pg_dump --no-owner "$OLD_DATABASE_URL" > dump.sql
gizdb serve --dir data --port 5432 &
psql -h 127.0.0.1 -U postgres -f dump.sql
```

The `pg_dump` command above exports from the **old PostgreSQL source**, not from GizDB.
Import only SQL supported by GizDB and validate types, constraints and applications.
For the supported external engine and verification stages of `gizdb migrate`, consult
[gizdb migrate](gizdb-server.md#migrate-and-check-data); not all drivers are CLI adapters.

## From Redis

:::status{of="gizdb-kv"}
:::

Start GizDB with `--kv-port 6379`, or `gizdb kv --port 6379 --dir data` alone. `redis-cli` and the Redis clients
connect. Strings, hashes, lists, sets, sorted sets, streams and TTLs persist in DIR/kv, and SQL reads them in the
view `gizdb_kv`. Under `gizdb serve` a write reply waits for the log sync.

## From S3

:::status{of="storage"}
:::

Point your S3 SDK or tool at the GizStack Storage endpoint with SigV4 keys. Buckets, objects,
versions and presigned URLs work as before. The same bytes are also a POSIX mount and back the
files of [Giz Drive](https://gizstack.com/drive).

## From Vercel

| Vercel | GizStack |
| --- | --- |
| `vercel deploy` | `curl …/deploy` with your [terminal token](https://gizstack.com/docs/platform/deploy#deploy-from-the-terminal) |
| Preview deployments | Previews at `NAME-HASH.giz.sh` |
| `*.vercel.app` | `*.giz.sh` |
| Environment variables | Write-only secrets |
| Serverless functions | One native process for each CPU, or WebAssembly at the edge |
| Vercel Postgres, KV, Blob | GizDB (PostgreSQL and Redis protocols) and Storage, in the same project |

A change goes live in about 2 s and open pages keep their state ([Deploy](https://gizstack.com/docs/platform/deploy)).

## From Supabase

| Supabase | GizStack |
| --- | --- |
| Postgres | GizDB, with a connection string |
| PostgREST, `supabase-js` `.from()` and `.rpc()` | The Data API of a team Database: change the URL and the key ([guide](https://gizstack.com/docs/platform/data-api)) |
| Row-level security | The same: `GRANT` and `CREATE POLICY` in the Database, or the access Policy in GizWeb |
| Auth (`signUp`, `signInWithPassword`, `getUser`, `signOut`) | The sign-in service of a team Database (same guide); other flows are not offered |
| Realtime | GizDB `changes(...)` and GizWeb live views; external PostgreSQL/SQLite writes need a [DAL Relay or CDC bridge](data-access.md#live-from-external-postgresql-or-sqlite). Not the Phoenix protocol |
| Storage | GizStack Storage, with the S3 API |
| Edge functions | GizWeb apps compiled to WebAssembly |
