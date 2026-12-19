---
description: Install the VokDB server and operate it on one Linux machine.
---
# Operate the VokDB server

:::status{of="vokdb-server"}
:::

This guide installs, secures and operates VokDB on a Linux machine. The server speaks the
PostgreSQL wire protocol. [Use VokDB](https://vok.sh/docs/platform/data) owns SQL, embedded APIs, search and streams;
this guide owns server setup, drivers, backup, recovery and operational limits.

Every command block on this page is a tested step. A scenario test reads this page
and runs the blocks in order (refer to [How this page is tested](#how-this-page-is-tested)).

## Before you start

You need:

- Linux on x86-64, with systemd. The steps use a systemd user service. They do not need root.
- `curl`, to get the installer.
- The PostgreSQL client programs `psql` and `pg_isready` (this guide used version 16).
- For TLS: `openssl`.

The steps use these shell variables. Set them first, in the shell where you do the steps:

```sh ops settings
export VOKDB_HOME="$HOME/vokdb"   # the binary, the data, the archive and the backups
export VOKDB_UNIT=vokdb           # the name of the systemd unit
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=postgres
export PGPASSWORD='change-me'     # the superuser password: choose your own
```

`psql`, `pg_isready` and the other PostgreSQL clients read `PGHOST`, `PGPORT`, `PGUSER`,
`PGDATABASE` and `PGPASSWORD`.

## Install the server

The server is the command `vok db`. Its component `db` comes prebuilt and signed with every Vok release. The server
compiles the filters, aggregates and joins of its queries to machine code while it runs: the component `native` holds
that compiler.

Install it into `$VOKDB_HOME`:

```sh ops
curl -fsSL https://vok.sh/install | VOK_INSTALL="$VOKDB_HOME" sh -s -- --with db,native --yes --no-modify-path > /dev/null
"$VOKDB_HOME/bin/vok" db --help > /dev/null
```

- The installer checks the SHA-256 of the installer it downloads, the release signature
  (Ed25519) and the SHA-256 of every file before it activates the version. It needs no root.
- The license notices of the third-party code in the binary are in
  `$VOKDB_HOME/versions/*/share/licenses` and `$VOKDB_HOME/versions/*/licenses`.
- In a toolchain you installed for development, `vok component add db` adds the same server.
- To install the server on a different machine, run the same command there.

Managed databases on VokCloud (`vok db create`, `connect` and `backup`) are coming. Until
then, you run the server as this page tells.

## Start the server as a service

The server keeps its data in one folder (`--dir`). It writes each commit to its log before it
replies. Thus a stop of the process at any time loses no confirmed commit.

1. Make the folders, and the environment file of the service. The file holds the superuser
   password (`VOKDB_PASSWORD`) and the server options (`VOKDB_OPTIONS`). Only you can read it.

   ```sh ops
   mkdir -p "$VOKDB_HOME/data" "$VOKDB_HOME/archive" "$VOKDB_HOME/backups"
   umask 077
   cat > "$VOKDB_HOME/vokdb.env" <<EOF
   VOKDB_PASSWORD=$PGPASSWORD
   VOKDB_OPTIONS=--port $PGPORT --archive $VOKDB_HOME/archive --backups $VOKDB_HOME/backups --max-connections 20 --statement-timeout 30s
   EOF
   ```

2. Write the unit file, and start the service:

   ```sh ops
   mkdir -p ~/.config/systemd/user
   cat > ~/.config/systemd/user/$VOKDB_UNIT.service <<EOF
   [Unit]
   Description=VokDB server (PostgreSQL protocol)

   [Service]
   EnvironmentFile=$VOKDB_HOME/vokdb.env
   ExecStart=$VOKDB_HOME/bin/vok db --dir $VOKDB_HOME/data \$VOKDB_OPTIONS \$VOKDB_TLS
   Restart=on-failure

   [Install]
   WantedBy=default.target
   EOF
   systemctl --user daemon-reload
   systemctl --user enable --now -q "$VOKDB_UNIT"
   timeout 60 sh -c 'until pg_isready -q; do sleep 1; done'
   psql -At -c "SELECT version()"
   ```

   ```text output
   PostgreSQL 16.0 (VokDB)
   ```

- `$VOKDB_OPTIONS` and `$VOKDB_TLS` come from the environment file. systemd splits them into
  separate options. `$VOKDB_TLS` is empty until you [enable TLS](#enable-tls).
- The server listens on 127.0.0.1 by default. To listen on all addresses, add `--bind 0.0.0.0`
  to `VOKDB_OPTIONS`. Before you do this, enable TLS.
- A user service stops when you log out. To keep it running, run `loginctl enable-linger` one
  time.

### Server options

`vok db --help` lists every option.

| Option | Meaning |
| --- | --- |
| `--dir DIR` | The database folder. The default is `data`. |
| `--port N` | The TCP port. The default is 5432. |
| `--bind ADDRESS` | The listen address. The default is 127.0.0.1. |
| `--password SECRET` | The superuser password. `VOKDB_PASSWORD` is the same, and keeps the password out of the process list. Without a password, the server serves only this host: on another `--bind` address it does not start, unless `--trust-all yes` (every client is accepted; the server prints a warning). |
| `--archive DIR` | Copy the log to DIR, for [restore to a point in time](#back-up-and-restore-to-a-point-in-time). |
| `--archive-every SECONDS` | How often the server copies the log to the archive. The default is 60. |
| `--backups DIR` | The folder of `BACKUP TO 'name'`: the backup goes to DIR/name. Without it, `BACKUP TO` is refused. |
| `--tls-cert FILE`, `--tls-key FILE` | The certificate chain and the key, in PEM. Refer to [Enable TLS](#enable-tls). |
| `--max-connections N` | The maximum number of client sessions at one time. Refer to [Limits](#limits). |
| `--statement-timeout DURATION` | The default `statement_timeout` of each session, for example `30s`. |

### Other server settings

`vok db --help` is the reference for the installed binary. Beyond the settings above:

| Option | Purpose |
| --- | --- |
| `--threads N` or `auto` | Set SQL worker count; auto uses available CPUs. |
| `--quota 10G` | Restrict database file bytes. A write that adds data past it fails with SQLSTATE 53100; reads and deletes continue. |
| `--synchronous-commit off` | Answer a commit before syncing the log; a host crash can lose acknowledged writes. Leave on for durable OLTP. |
| `--socket DIR`, `--bind none` | Use a Unix-domain socket without TCP exposure. |
| `--tls-require yes` | Reject connections that do not use TLS. |
| `--kv-port N` | Redis-compatible commands, keys in DIR/kv, read in SQL through the view `vokdb_kv`. `vok db kv` runs it alone. |
| `--kafka-port N` | Table-backed Kafka-compatible interface. |
| `--http-port N` | HTTP on loopback: health, readiness and metrics under `/-/` ([monitor](#monitor-the-server)), OTLP/HTTP for telemetry under `/v1/`, and the Elasticsearch document and search API ([data guide](https://vok.sh/docs/platform/data#search-with-the-elasticsearch-api)). |
| `--files DIR` | Gate SQL access to local CSV/Parquet files. |
| `--primary HOST:PORT` | Follow a primary in read-only standby mode. |

Authenticate and firewall each enabled protocol listener. Do not expose `--trust-all yes`
on a network: it bypasses password authentication.

## Users, passwords and TLS

### Superuser and roles

- With a server password, a client logs in with SCRAM-SHA-256.
- A user name that is not a role logs in as the superuser, with the server password. **The
  server password grants full administrator access regardless of user name.** Never hand it
  to an application; create a limited role instead.
- A role logs in with its own password.

Make a table, and a role `app` that can read and add rows only:

```sh ops
psql -q -c "CREATE TABLE notes (id int PRIMARY KEY, title text NOT NULL)"
psql -q -c "INSERT INTO notes VALUES (1, 'Buy milk'), (2, 'Write guide')"
psql -q -c "CREATE ROLE app LOGIN PASSWORD 'app-secret'"
psql -q -c "GRANT SELECT, INSERT ON notes TO app"
export APP_PASSWORD='app-secret'
```

Log in as `app`:

```sh ops
PGUSER=app PGPASSWORD="$APP_PASSWORD" psql -At -c "SELECT current_user, count(*) FROM notes GROUP BY 1"
PGUSER=app PGPASSWORD="$APP_PASSWORD" psql -At -c "DELETE FROM notes" 2>&1 || true
PGUSER=app PGPASSWORD=wrong psql -At -c "SELECT 1" 2>&1 | grep -o 'password authentication failed for user "app"'
```

```text output
app|2
ERROR:  permission denied for table notes
password authentication failed for user "app"
```

To change the password of a role, use `ALTER ROLE`:

```sh ops
psql -q -c "ALTER ROLE app PASSWORD 'app-secret-2'"
PGUSER=app PGPASSWORD='app-secret-2' psql -At -c "SELECT 'new password works'"
export APP_PASSWORD='app-secret-2'
```

```text output
new password works
```

To change the superuser password, change `VOKDB_PASSWORD` in the environment file, and restart
the service.

To let a role see only some rows, use row level security. A policy filters each read of the role.
The superuser and the table owner are not filtered. A read through a parent table uses the
policies of the parent. Foreign key checks see all rows.

```sh ops
psql -q -c "CREATE TABLE tasks (id int PRIMARY KEY, owner text NOT NULL)"
psql -q -c "INSERT INTO tasks VALUES (1, 'app'), (2, 'ana')"
psql -q -c "GRANT SELECT ON tasks TO app"
psql -q -c "ALTER TABLE tasks ENABLE ROW LEVEL SECURITY"
psql -q -c "CREATE POLICY own ON tasks USING (owner = current_user)"
PGUSER=app PGPASSWORD="$APP_PASSWORD" psql -At -c "SELECT id, owner FROM tasks"
psql -At -c "SELECT count(*) FROM tasks"
```

```text output
1|app
2
```

### Enable TLS

The server reads the certificate chain and the key in PEM. This example makes a self-signed
certificate for `localhost`. For a server that other machines use, get a certificate from your
certificate authority for the name that clients connect to.

```sh ops requires=openssl
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 365 \
  -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1 \
  -keyout "$VOKDB_HOME/server.key" -out "$VOKDB_HOME/server.pem" 2>/dev/null
chmod 600 "$VOKDB_HOME/server.key"
echo "VOKDB_TLS=--tls-cert $VOKDB_HOME/server.pem --tls-key $VOKDB_HOME/server.key" >> "$VOKDB_HOME/vokdb.env"
systemctl --user restart "$VOKDB_UNIT"
timeout 60 sh -c 'until pg_isready -q; do sleep 1; done'
psql "host=localhost sslmode=verify-full sslrootcert=$VOKDB_HOME/server.pem" -c '\conninfo' | grep -o 'SSL connection (protocol: TLSv1.3'
```

```text output
SSL connection (protocol: TLSv1.3
```

- `sslmode=verify-full` makes psql check the certificate and the host name.
- By default the server also accepts connections without TLS. `--tls-require yes` rejects
  unencrypted clients. [`vok/sql/postgres` supports TLS](data-access.md#other-databases).
  The shell examples here use `psql` for easy protocol inspection.

To replace the certificate (for example, before it expires), replace the two files. New sessions
use the new files. You do not restart the server.

```sh ops requires=openssl
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 365 \
  -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1 \
  -keyout "$VOKDB_HOME/new.key" -out "$VOKDB_HOME/new.pem" 2>/dev/null
mv "$VOKDB_HOME/new.key" "$VOKDB_HOME/server.key"
mv "$VOKDB_HOME/new.pem" "$VOKDB_HOME/server.pem"
psql "host=localhost sslmode=verify-full sslrootcert=$VOKDB_HOME/server.pem" -At -c "SELECT 'new certificate works'"
```

```text output
new certificate works
```

## Connect from clients

Each example connects as `app` and reads the note with id 1, with a parameter.

### psql

```sh ops
PGUSER=app PGPASSWORD="$APP_PASSWORD" psql -At -c "SELECT title FROM notes WHERE id = 1"
```

```text output
Buy milk
```

### Node.js (node-postgres)

Install the driver in your project with `npm install pg`. `connect.mjs`:

```js ops file=connect.mjs
import pg from "pg";
const client = new pg.Client({ host: "127.0.0.1", port: Number(process.env.PGPORT),
  user: "app", password: process.env.APP_PASSWORD, database: "postgres" });
await client.connect();
const result = await client.query("SELECT title FROM notes WHERE id = $1", [1]);
console.log(result.rows[0].title);
await client.end();
```

```sh ops requires=node-postgres
node connect.mjs
```

```text output
Buy milk
```

### Python (psycopg 3)

Install the driver with `pip install "psycopg[binary]"`. `connect.py`:

```python ops file=connect.py
import os, psycopg
with psycopg.connect(host="127.0.0.1", port=os.environ["PGPORT"], user="app",
                     password=os.environ["APP_PASSWORD"], dbname="postgres") as conn:
    print(conn.execute("SELECT title FROM notes WHERE id = %s", (1,)).fetchone()[0])
```

```sh ops requires=psycopg
python3 connect.py
```

```text output
Buy milk
```

### Java (JDBC)

Put the PostgreSQL JDBC driver (`postgresql-42.x.jar`) in `CLASSPATH`. `Connect.java`:

```java ops file=Connect.java
import java.sql.*;

public class Connect {
    public static void main(String[] args) throws Exception {
        String url = "jdbc:postgresql://127.0.0.1:" + System.getenv("PGPORT") + "/postgres";
        try (Connection c = DriverManager.getConnection(url, "app", System.getenv("APP_PASSWORD"));
             PreparedStatement s = c.prepareStatement("SELECT title FROM notes WHERE id = ?")) {
            s.setInt(1, 1);
            try (ResultSet r = s.executeQuery()) { r.next(); System.out.println(r.getString(1)); }
        }
    }
}
```

```sh ops requires=jdbc
java Connect.java
```

```text output
Buy milk
```

### Vok

`vok/sql/postgres` is the PostgreSQL client of the Vok SDK. It supports
certificate-checked TLS with `sslmode=require`, `verify-ca` and `verify-full`; see
[external PostgreSQL configuration](data-access.md#other-databases).
This local example uses the loopback interface without TLS. `notes.vok`:

```typescript vok ops file=notes.vok
import {Option} from "vok/core";
import {parseI64, IntegerParse} from "vok/text";
import * as Pg from "vok/sql/postgres";

function main(): void {
    let port = 5432;
    match (parseI64(sys.environment("PGPORT") ?? "5432")) {
        IntegerParse.ok(n) => { port = n; }
        IntegerParse.invalid(at) => {}
        IntegerParse.overflow(at) => {}
    }
    const password = sys.environment("APP_PASSWORD") ?? "";
    const c = Pg.connect({ host: "127.0.0.1", port: port, user: "app", password: password, database: "postgres" })!;
    const result = c.query("SELECT title FROM notes WHERE id = $1", [Option.some("1")])!;
    console.log(result.rows[0][0] ?? "NULL");
    c.dispose();
}
```

```sh ops
vok notes.vok
```

```text output
Buy milk
```

## Standby replication and failover

A standby uses an empty folder, follows the primary's WAL and serves reads while catching up.
Start this example in a **separate terminal or service** after the primary is ready:

```sh
VOKDB_PASSWORD="$PGPASSWORD" "$VOKDB_HOME/bin/vok" db serve \
  --dir "$VOKDB_HOME/standby" --port 5433 --primary 127.0.0.1:5432
```

A standby is read-only; `SELECT pg_is_in_recovery()` returns `t`. Use `SELECT pg_promote()`
to promote it. Before rerouting writes, isolate the old primary to avoid split brain. Test
failover, lag and reconnection with your actual clients before relying on this in production.

To replicate single tables to or from PostgreSQL, to query another server's tables, or to commit one transaction on
several servers, refer to [Replicate, federate and commit across servers](https://vok.sh/docs/platform/vokdb-replication).

## Serve many databases

`vok db cluster --root ROOT --port PORT` serves separate databases on one port, each in its
own process. It also takes `--bind`, `--socket`, `--password` and `--idle`. This is not a
distributed transaction coordinator: an ACID transaction across independent databases is
not provided by the cluster mode.

## Migrate and check data

`vok db migrate copy|verify|compare|status --source starrocks://USER@HOST:8030/DB ...`
provides separate steps for copying and validating migrated data. Check the source-specific
arguments with `vok db --help`. Coordinate writes while comparing, and keep the source as a
rollback path. For flat files, see [CSV import/export](https://vok.sh/docs/platform/data#import-and-export-csv).

## Verify or salvage a stopped database

After stopping the service, run:

```sh
"$VOKDB_HOME/bin/vok" db verify --dir "$VOKDB_HOME/data"
```

`verify` checks log replay, stray files and constraints without changing the stopped data.
`vok db salvage --dir DIR --keep COPY` copies the damaged database and truncates the log at
the first bad frame. **Salvage can discard transactions.** Preserve the original, backups
and archived WAL before starting; compare the recovered state.
`vok db repair --dir DIR --keep COPY` is for a database that does not open with "multiple live rows of table T have
one canonical primary equality key": it copies the database, ends the older row of each such key and prints the keys.
All three commands refuse a folder still held by an active server.

## Back up and restore to a point in time

A restore to a point in time needs two things:

- A base backup. `BACKUP TO 'folder'` makes one while the server runs. The folder is inside
  the `--backups` folder (here `$VOKDB_HOME/backups`), and it must exist and be empty. Only a
  superuser can run it.
- The log after the backup. The server copies it to the `--archive` folder every
  `--archive-every` seconds. The newest part is still in the database folder.

1. Make a base backup:

   ```sh ops
   mkdir "$VOKDB_HOME/backups/base-1"
   psql -q -c "BACKUP TO 'base-1'"
   ls "$VOKDB_HOME/backups/base-1" | grep -x BACKUP_LABEL
   ```

   ```text output
   BACKUP_LABEL
   ```

   The file `BACKUP_LABEL` shows that the backup is complete.

2. Work continues. Then a mistake deletes every note:

   ```sh ops
   PGUSER=app PGPASSWORD="$APP_PASSWORD" psql -q -c "INSERT INTO notes VALUES (3, 'Call Ana')"
   sleep 1
   export GOOD_TIME="$(date -u '+%Y-%m-%d %H:%M:%S+00')"
   sleep 1
   psql -q -c "DELETE FROM notes"
   ```

3. Stop the server. Restore the backup and the log up to the time before the mistake, into a new
   folder. Give the archive and the database folder to `--logs`.

   ```sh ops
   systemctl --user stop "$VOKDB_UNIT"
   mkdir "$VOKDB_HOME/restored"
   "$VOKDB_HOME/bin/vok" db restore --base "$VOKDB_HOME/backups/base-1" \
     --logs "$VOKDB_HOME/archive,$VOKDB_HOME/data" --to "$VOKDB_HOME/restored" --until "$GOOD_TIME"
   ```

   Without `--until`, the restore replays all of the log.

4. Keep the damaged folder and the old archive. Start the server on the restored folder, with a
   new archive:

   ```sh ops
   mv "$VOKDB_HOME/data" "$VOKDB_HOME/data.before-restore"
   mv "$VOKDB_HOME/restored" "$VOKDB_HOME/data"
   mv "$VOKDB_HOME/archive" "$VOKDB_HOME/archive.before-restore"
   mkdir "$VOKDB_HOME/archive"
   systemctl --user start "$VOKDB_UNIT"
   timeout 60 sh -c 'until pg_isready -q; do sleep 1; done'
   psql -At -c "SELECT id, title FROM notes ORDER BY id"
   ```

   ```text output
   1|Buy milk
   2|Write guide
   3|Call Ana
   ```

5. Make a new base backup now. A restore of the new archive starts from it.

   ```sh ops
   mkdir "$VOKDB_HOME/backups/base-2"
   psql -q -c "BACKUP TO 'base-2'"
   ```

Roles and grants are in the database. Thus the restore also restores them.

## Upgrade the server

- `vok upgrade` installs the newest version into the folder of the `vok` that runs it. The database folder stays.
- A new version opens the database folder of every earlier release ([data safety](https://vok.sh/docs/platform/data-safety)).
  An older version may not open a folder that a newer one wrote. Thus make a base backup before each upgrade. To go
  back, install the old version (`vok upgrade --version VERSION`), and restore that backup, as in
  [Back up and restore](#back-up-and-restore-to-a-point-in-time).
- The upgrade replaces the installed version in one step. The running server keeps the old
  binary until the restart.

```sh ops
mkdir "$VOKDB_HOME/backups/before-upgrade"
psql -q -c "BACKUP TO 'before-upgrade'"
"$VOKDB_HOME/bin/vok" upgrade > /dev/null
systemctl --user restart "$VOKDB_UNIT"
timeout 60 sh -c 'until pg_isready -q; do sleep 1; done'
psql -At -c "SELECT count(*) FROM notes"
```

```text output
3
```

## Monitor the server

These checks work today:

```sh ops
systemctl --user is-active "$VOKDB_UNIT"
pg_isready -q && echo accepting connections
psql -At -c "SELECT pg_is_in_recovery()"
psql -At -c "SHOW statement_timeout"
```

```text output
active
accepting connections
f
30s
```

| Check | What it tells |
| --- | --- |
| `systemctl --user is-active` | The process runs. systemd restarts it after a failure (`Restart=on-failure`). |
| `pg_isready` | The server accepts connections. |
| `SELECT pg_is_in_recovery()` | `t` on a standby, `f` on a primary. |
| `journalctl --user -u $VOKDB_UNIT` | What the server printed. The server prints only errors. |
| `du -s $VOKDB_HOME/data $VOKDB_HOME/archive` | The disk space of the database and of the archive. |

With `--http-port N`, the server answers an operator on loopback under `/-/`:

| Path | Answer |
| --- | --- |
| `/-/healthy` | 200 while the process answers. |
| `/-/ready` | 200 when the engine answers a read and no connection loop started again after a fault in the last 30 s; 503 and the cause otherwise. |
| `/-/metrics` | Every counter and gauge in the Prometheus text format (`vokdb_*`). `vokdb_loop_restarts_total` counts connection loops that the server started again after a fault, and `vokdb_memory_refusals_total` statements that failed as out of memory (53200): alert when either grows. `vokdb_temp_bytes_total` is the bytes statements wrote to disk past their memory. `vokdb_started_ms` is when the server opened its database (ms since 1970), which `pg_postmaster_start_time()` answers. |

The same samples are rows of `pg_stat_vokdb_metrics` (`name`, `kind`, `help`, `labels`, `value`). The current source also implements `pg_stat_vokdb`
and `pg_stat_activity`, `pg_stat_database` and `pg_stat_user_tables` compatible views;
availability and columns vary by the **installed release**. Test these on the running
server before configuring dashboards:

```sql
SELECT vector_searches FROM pg_stat_vokdb;
SELECT pid, usename, state FROM pg_stat_activity;
SELECT relname, rows, segments, runs, next_join FROM pg_stat_vokdb_tables;
```

`pg_stat_vokdb_tables` has a row a table: its rows, segment files, key runs and the join its next checkpoint makes
(empty when it has none to make). A count of runs that only grows means that checkpoints do not run.

`pg_stat_vokdb_memory` says where the memory of the server is, a line a row (`SELECT line FROM pg_stat_vokdb_memory`):
the blocks by size (`block COUNT BYTES SIZE`), the first bytes of some blocks of the largest sizes (`sample HEX`) and
the large blocks. Read it when `memory_resident` of `pg_stat_vokdb` stays near the limit while `cold_held` falls: a
size whose count only grows is what holds the memory. It walks every page, so do not poll it.

## Limits

| Limit | Value today | What happens at the limit |
| --- | --- | --- |
| Client sessions | `--max-connections` (20 in this guide) | The next client gets `FATAL: sorry, too many clients already`. |
| Statement time | `--statement-timeout` (30 s in this guide) is the default `statement_timeout` of each session. `SHOW statement_timeout` shows it. | This guide did not measure it: VokDB has no `pg_sleep` to make a slow statement. |
| Data written by one transaction | No 64 KiB limit: one statement writes a 1 MB value. | The example below writes it. |

```sh ops
for i in $(seq 20); do sleep 4 | psql -q & done
sleep 2
psql -At -c "SELECT 1" 2>&1 | grep -m1 -o 'sorry, too many clients already'
wait
psql -q -c "CREATE TABLE blobs (id int PRIMARY KEY, body text)"
psql -At -c "INSERT INTO blobs VALUES (1, repeat('x', 60000))"
psql -At -c "INSERT INTO blobs VALUES (2, repeat('x', 1000000))"
```

```text output
sorry, too many clients already
INSERT 0 1
INSERT 0 1
```

## Export the data

Export each table as CSV with `\copy`. The CSV has a header line:

```sh ops
psql -q -c "\copy (SELECT * FROM notes ORDER BY id) TO '$VOKDB_HOME/notes.csv' WITH (FORMAT csv, HEADER)"
cat "$VOKDB_HOME/notes.csv"
```

```text output
id,title
1,Buy milk
2,Write guide
3,Call Ana
```

### Client and export compatibility

`pg_dump` is **not a supported backup method**. A checked installation failed
`pg_dump --schema-only` with `schema with OID 13258 does not exist`; another build may fail
at a different catalog query. Use `BACKUP TO` and the WAL archive for recovery and `\copy`
for portable CSV data. PostgreSQL wire support does not imply full catalog/extension support.

Parquet data export is implemented as `COPY ... TO STDOUT (FORMAT parquet)` and
`COPY ... TO FILE (FORMAT parquet)` for supported schemas. See
[file queries](https://vok.sh/docs/platform/data#query-files) and [CSV import/export](https://vok.sh/docs/platform/data#import-and-export-csv).
Parquet files do not replace a full backup of data, schema and roles.

## Troubleshooting

| Symptom | Check | Response |
| --- | --- | --- |
| Clients cannot connect | `systemctl --user status vokdb`, `pg_isready`, listen port and `journalctl --user -u vokdb` | Fix bind, port, permissions or service settings. |
| Password is rejected | `VOKDB_PASSWORD`, `PGUSER`, role verifier | Test the correct role and password, not an unknown name with an admin password. |
| Permission denied | `GRANT`, table owner and RLS policies | Grant only the app's required operations. |
| Too many clients | `--max-connections`, connection pool sizes | Close idle connections; tune tested concurrency limits. |
| Slow or timed-out SQL | `SHOW statement_timeout`, `EXPLAIN`, index usage | Fix the plan or change the timeout deliberately. |
| `pg_dump` or an ORM fails | Unsupported catalogs and SQL functions | Use VokDB backup; validate ORM-generated migrations. |
| Missing or empty statistics | View columns, executable and source revision | Align the deployed binary before relying on these views. |
| Change feed returns `GZ001` | WAL position no longer retained | Resnapshot and resubscribe from a current position. |
| TLS is unavailable | Certificate pair, `--tls-require`, client driver | Enable TLS on the server and configure certificate verification in the client. See [Data access](data-access.md#other-databases). |
| Restore/verify refuses data | The database folder is locked | Stop its owning process, never force a second engine into the directory. |

Run `vok db --help`, `SELECT version()` and a small relevant query against the **installed**
server binary before assuming behavior from source HEAD or documentation.

## Remove the service

```sh ops cleanup
systemctl --user disable --now "$VOKDB_UNIT" 2>/dev/null || true
rm -f ~/.config/systemd/user/$VOKDB_UNIT.service
systemctl --user daemon-reload
```

The data stays in `$VOKDB_HOME`. Remove that folder when you do not need the data.

## How this page is tested

A scenario test reads this page and runs its command blocks in order.

- It runs each block marked `sh ops` in order, with `/bin/sh`, in one scratch folder. A step
  fails when a command in it fails. When an `output` block follows, the step must print exactly
  that text (standard output and standard error).
- It writes each block marked `file=NAME` to the file NAME, as you do.
- It does not run the settings block. It uses its own values: `VOKDB_HOME` in the scratch folder,
  a free `PGPORT`, a random `PGPASSWORD`, and a random `VOKDB_UNIT`.
- The install and upgrade commands (`curl -fsSL https://vok.sh/install ...`, `vok upgrade`) run as written when
  `VOKDB_OPS_RELEASE=published` is set: that is the check of a published release on a clean host.
  Otherwise the suite builds, in its place, the server from the source tree of
  the test, behind a `$VOKDB_HOME/bin/vok` that runs it.
- A block marked `requires=` runs only when that software is on the machine. The suite prints
  each block that it did not run, and why. It skips all steps when `psql`, `pg_isready` or a
  systemd user manager is not available.
- It always runs the block of [Remove the service](#remove-the-service) at the end.
