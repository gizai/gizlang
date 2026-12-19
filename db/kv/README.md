# VokDB KV

VokDB's key-value server speaks RESP 2 and 3, the Redis protocol. It is an engine of its own, built for keys: it
shares no storage with the SQL engine, and SQL reads its keys through the server (see [SQL](#sql)).

## Contents

- [Run it](#run-it)
- [Files](#files)
- [Shards](#shards)
- [Storage](#storage)
- [Memory](#memory)
- [Logins](#logins)
- [SQL](#sql)
- [Commands](#commands)
- [In a process](#in-a-process)
- [Typed state](#typed-state)

## Run it

```sh
vok db kv --port 6379 --dir data --appendfsync everysec
vokdb pg --kv-port 6379                     # the same server inside a SQL server, in DIR/kv
```

`vok db kv` takes the arguments as `redis-server` spells them: `--port`, `--bind`, `--databases`, `--requirepass`,
`--dir` (none: nothing persists), `--appendfsync always|everysec|no`, `--threads N` (`--io-threads` is the same; 0 is
one per CPU), `--maxmemory` (`100mb`, `4gb`) and `--maxmemory-policy noeviction|allkeys-random|allkeys-lru|
volatile-random|volatile-lru|volatile-ttl`. TERM and INT write what is due, sync and stop.

## Files

| File | Holds |
| --- | --- |
| `server.vok` | The shards' loops: connections, the command pass, transactions, WATCH, pub/sub, blocking commands, logins, the tick |
| `hop.vok` | What shards send each other, and the merge of commands that run on every shard |
| `space.vok` | One shard's key space: find, read and write a key; expiry; recovery |
| `store.vok` | One shard's storage: the log of records and its hash index |
| `data.vok` | The container structures and their one encoding (log image and DUMP) |
| `strings.vok`, `collections.vok`, `streams.vok`, `hll.vok` | The command families |
| `commands.vok` | The command table, as COMMAND reports it |
| `resp.vok` | The protocol: parse a request, write a reply |
| `scripts.vok`, `json.vok` | Lua scripts and functions, and JSON documents on `vok/json` (RFC 9535 JSONPath) |
| `tracking.vok` | Client-side caching (CLIENT TRACKING) |
| `search.vok`, `query.vok`, `aggregate.vok` | The secondary indexes (FT.*): indexing and scoring, the query language, FT.AGGREGATE |
| `table.vok` | The rows that SQL reads (`vokdb_kv()`) |
| `local.vok` | The store in a process: ordered keys, commits with conditions, revisions, changes |
| `state.vok` | `vok db state`: the command line of a typed state store (`vok/state`) |
| `main.vok` | `vok db kv` |

## Shards

The server runs one shard a thread, as many as the CPUs unless `--threads` says. Each shard is a loop over its own
connections, as Redis runs one thread over epoll, and every shard listens on the port (`SO_REUSEPORT`), so the kernel
spreads connections over them. A shard owns the keys whose hash slot (CRC16, as Redis Cluster) falls to it.

- A command on another shard's keys goes there in one batch a pass, with the other commands of the pass for that
  shard, and the answer comes back the same way. A client's answers keep the order of its commands.
- MGET, MSET, DEL, EXISTS and TOUCH split by shard. KEYS, SCAN, DBSIZE, FLUSHALL, PUBLISH, INFO and the client list run
  on every shard and merge.
- A command or a MULTI on the keys of several shards holds the server's one cross lock, pauses those shards and runs
  whole. WATCH registers with the shard that owns the key.
- A store keeps the shard count it was written with (`dir/shards`): a restart with another `--threads` keeps it, so each
  key stays with the shard that logged it.

## Storage

A shard's store is a log of records and a hash index over it (`store.vok`). A string key is one record; a read is one
index probe and one record. A segment in memory is the same bytes as its file. Containers live in pools by kind, and
each change of one is an effect record in the log.

- A pass is everything a shard finds ready until nothing is. Its records go to the log in one write before any reply
  of the pass leaves, as Redis writes its AOF before a turn's replies.
- `appendfsync always` holds the replies until a sync covers the write. The sync runs beside the loop, and the next
  one covers every pass since, so one sync serves all the clients that wrote meanwhile. `everysec` syncs on the tick,
  at most a second later; `no` leaves the sync to the kernel.
- Compaction moves the live records out of mostly dead segments on the tick, a few MB at a time, and drops the emptied
  files after the next sync.
- A new segment file's folder entry is synced when the file is made, so a power cut keeps the file of a synced pass.
- A restart reads the segment files back in log order and replays the effect records; a torn pass at the end is cut.
- Expired keys go on access and in a sampled cycle on the tick, as in Redis.

## Memory

- With `--dir` and no `--maxmemory`, a shard keeps written segments resident up to its share of three quarters of the
  memory the machine (or the process limit) gives. Past it, the least read segments give their memory back and their
  reads go to the file, one pread a key. A segment read often comes back in place of cooler ones. A restart keeps to
  the budget too: it checks and replays one segment at a time. A large machine keeps everything in memory; a small one
  still serves every key. The keys' index always stays in memory.
- `--maxmemory` sets that budget. Without `--dir` it is the key space's limit: `noeviction` refuses writes past it
  (`OOM`), and the other policies evict keys.
- A new segment is a quarter of the live bytes, from 1 MB to 64 MB, and compaction keeps the log under about twice
  the live bytes: a small key space keeps a small log and restarts fast, and a large one rolls rarely.
- The index grows by moving a few slots each insert, so it never stops a pass to rehash.

## Logins

The server logs in by the SQL roles, with the rules of the SQL port:

- `AUTH user password` and `HELLO 3 AUTH user password` check the role's password (`acl.vok` `passwordLogin`).
  `AUTH password` (the user `default`) checks the server password (`--requirepass`, or the SQL server's).
- Without a server password every client is trusted, as the bootstrap superuser until it logs in as a role.
- A role may do what the grants of the view `vokdb_kv` give it: SELECT reads; SELECT, INSERT, UPDATE and DELETE write.
  CONFIG, CLIENT and the other administration commands need a superuser. For example,
  `GRANT SELECT ON vokdb_kv TO reader`.

## SQL

In a SQL server (`vokdb pg --kv-port`) the view `vokdb_kv` has a row for each key: `db`, `key`, `type`, `value` (a
string's value, a container's contents as JSON), `count` and `expires`. The rows are read from the running shards when
the query runs (`table.vok`), so the KV server stays the one owner of its keys. The function under the view,
`vokdb_kv()`, is a superuser's; the view's grants open it to other roles.

```sql
SELECT key, value FROM vokdb_kv WHERE type = 'hash' ORDER BY key;
```

## Commands

Strings, bitmaps with BITFIELD, HyperLogLog, lists, hashes with field expiry (HEXPIRE, HTTL, HPERSIST and the rest of
Redis 7.4's family), sets, sorted sets, geo, streams with consumer groups, JSON documents (RedisJSON 2's JSON.* with
JSONPath), secondary indexes (RediSearch 2's FT.* but FT.SUG*), keys, SORT, SCAN, transactions (MULTI, EXEC, WATCH),
Lua scripts (EVAL, EVALSHA, EVAL_RO, SCRIPT) and functions (FUNCTION, FCALL, FCALL_RO), blocking commands, pub/sub
(and sharded pub/sub), client-side caching (CLIENT TRACKING, with BCAST, OPTIN, OPTOUT, NOLOOP and REDIRECT), DUMP and
RESTORE, CLIENT, CONFIG, COMMAND and INFO.

Scripts run on `vokvm/lua` (`db/kv/scripts.vok` adds the `redis` library: call, pcall, error_reply, status_reply,
sha1hex). A script is atomic: with more than one shard it takes the cross lock, and the first command on another
shard's keys pauses that shard until the script ends, so a script may name keys it did not declare in KEYS, as on one
Redis server. Globals are read-only, as in Redis 7. A library of functions (FUNCTION LOAD) is a chunk that calls
`redis.register_function`; it runs again before each FCALL, so a function is a closure of that run. Every shard loads
the libraries, and they are saved beside the log (`shard-N/functions`, the payload of FUNCTION DUMP).

A tracking client's reads note their keys on the keys' shards (`tracking.vok`); a write of a noted key sends the
client one invalidation through its own shard: a RESP3 push, or a `__redis__:invalidate` message to its REDIRECT
client. BCAST prefixes are held on every shard.

With more than one shard, a SORT pattern (BY, GET) must name keys of the sorted key's slot, as in Redis Cluster: put
the sorted key's `{hash tag}` in the pattern. A field expiry is stored with its hash: DUMP, COPY, RENAME and a restart
keep it.

An index (`search.vok`) covers the hashes or JSON documents of database 0 under its prefixes. Each shard indexes its own
keys as it notes their writes. Text is split and stemmed by VokDB's analyzer (`model/core/analyzer.vok`): a word finds
its other forms, synonyms (FT.SYNUPDATE) widen it, and results are scored by TFIDF (the default), TFIDF.DOCNORM, BM25
(`model/core/inverted.vok`), DISMAX or DOCSCORE. Tags and terms have postings; numeric, geo and vector fields are read per
document (KNN and vector ranges are exact, with `db/core/vector.vok`'s distances). The query language
(`query.vok`) is RediSearch's: prefixes, suffixes, infixes, fuzzy and wildcard words, phrases with SLOP, tags, ranges,
`ismissing`, attributes and parameters. FT.AGGREGATE (`aggregate.vok`) runs LOAD, GROUPBY with its reducers, APPLY,
FILTER, SORTBY and LIMIT, with cursors (FT.CURSOR). A command on the indexes runs on every shard, each answers its
part (a search its first OFFSET + NUM results with their sort keys, an aggregation its rows), and the client's shard
merges them. The definitions, synonyms, aliases, dictionaries and settings are saved beside the log
(`shard-N/indexes`) and the indexes are built again over the recovered keys; FLUSHALL drops them, as in RediSearch.
PHONETIC fields, GEOSHAPE queries and suggestions (FT.SUG*) are not supported.

## In a process

`local.vok` (`vokdb/kv/local`) is the same key space and log without the server: one task of a program owns a store,
in a folder or in memory, and reads and writes byte keys in byte order. The Redis-protocol server and it share every
storage mechanism: records, the checksummed pass, recovery, compaction, the memory budget and `Store.flush`.

- A commit is writes and deletes with a condition each: `expect` N holds when the key has not changed after revision
  N (0: the key is absent), so the one revision a reader read at guards every key it read. The conditions are checked
  first, and the commit is all or nothing: its records end in one checksummed pass, so a cut tail drops it whole.
- Each commit gets the next revision. A key's record keeps the revision of its last write in its first 8 bytes, and
  database 1 keeps the store's (written once a flush), so both survive a restart.
- `apply` runs a commit in memory; `flush` makes every applied commit durable with one write and one sync a file
  (group commit). `commit` is both. A new segment's folder entry is synced with the first flush of its records.
- `range(prefix)` walks the keys in byte order: they are packed in one buffer beside the hash index, 8 bytes a key past
  its own; keys created or deleted since wait in two short sorted lists until a merge packs them in.
- `changes(prefix, after)` gives each key changed after a revision once, at its last change, with its value now. The
  last 1,024 changes are kept, as keys only. A reader behind them, or one from before a restart, gets the prefix's
  current keys (`reset`) and goes on from their revision.
- At most `budget` bytes of the log stay in memory (4 MB unless `open` says), from the open on: the newest segment and
  the most read ones. A settings store of 10,000 objects of 160 bytes on one core (`bench/db/kv/state.vok FOLDER
  BUDGET`, best of 3): a 2.1 MB log in 2.4 MB of segments after open and recovery (5.2 ms), a get in 0.51 us (2.1 us
  read as its type), a range of 100 in 23 us, a checked patch in 4.4 us before its sync. With a budget of 0 only the
  newest segment (0.26 MB) stays: open in 5.5 ms (each segment is read once), a get in 1.8 us (one pread), a range of
  100 in 146 us. The process then holds 5.2 MB: 2.6 MB of code, 1.2 MB of runtime and 1.4 MB of store (its index 0.27 MB,
  its keys 0.29 MB, its newest segment 0.26 MB).

## Typed state

Typed values at paths (settings, preferences, configuration) are the SDK's `vok/state`
([LANGUAGE](../../../vok/docs/reference/language.md#voklangstate)). A store keeps them in a medium the program picks: one TOML
file (`vok/state` `tomlFile`), or this engine's log through `medium(kv)` of `local.vok`, which gives each commit its
own durable record and keeps the changes after a revision for watchers. A small image links `vok/state` and
`vok/toml` alone; the log medium adds this package.

`state.vok` (`vokdb/kv/state`) is the command line of a served store, `vok db state`: `get`, `list`, `set`, `patch`,
`delete`, `edit` (in `$VISUAL` or `$EDITOR`, put back on the condition that no one changed the value meanwhile), `watch`
and `serve DIR` (a store on the log that keeps any JSON).

```sh
vok db state --socket /run/settings.sock set display/monitor/del-a12f '{"scale":1.25,"refresh":{"kind":"auto"},"hdr":false}'
vok db state --socket /run/settings.sock patch display/monitor/del-a12f '{"scale":1.5}'
vok db state --socket /run/settings.sock watch display/
```
