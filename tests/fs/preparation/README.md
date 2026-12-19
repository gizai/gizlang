# Common-cut lifecycle preparation

`run.vok` specifies the real acceptance scenario with three processes.

> **Note:** Its source passed the V6 source-only gate. Runtime acceptance waits for the shared final
> batch. This is a local controlled TCP fixture, not WAN or provider power-loss proof.

## Lifecycle journal and capture

- The common lifecycle journal records capture begin, indexed root pages, bounded staging purge and completion.
- The capture manifest is an immutable managed Catalog in the same semantic snapshot as FS and Object.
- Preparation examines at most 32 indexed roots in each step, also staging that a GC mark excludes.
- Publication pauses while that source cut is captured. Metadata reads continue.
- The root-neutral `Op.access` updates atime and revision, so reads with a due relatime keep their
  timestamp semantics. It cannot change the immutable root membership.
- Backup pages use the existing BACKUP pin authority again. Page IDs hash the whole archive ID, so a
  release by prefix cannot affect a different archive.
- A migration uses the same captured catalog, and transfers at most four roots in each call, before
  the existing joint-voter transition can finish.
- Snapshots without the optional capture extension stay readable, with the same canonical wire bytes.

## APIs

| API | Behavior |
| --- | --- |
| `Client.prepareGC(id, count)`, `Client.prepareBackup(id, count)` | The bounded preparation APIs. Their durable cursor survives snapshot, restart and leadership changes. When a completed ID is used again after its exact cut changes, the service refuses. |
| `Client.cancelCapture()` | Releases the publication pause. It keeps the backup page pins that are already committed. |
| `Client.unpin("backup:" + id)` | Releases the page pins of that archive. |
| `beginGC()` | A convenience for the whole operation, over bounded preparation steps. |
| `backup()` | Still returns one authenticated bundle, with an admission limit of 32 MiB. Its final snapshot encoding and byte collection are work for the whole operation. |

- A staging record larger than 32 roots is readable as legacy state, but refuses bounded purge. It
  needs explicit normalization, or the legacy fence path for the whole manifest.
- This profile does not claim a streaming archive or bounded snapshot recovery.

## Collection

- Collection keeps one native unsorted `InventoryCursor` for each node.
- Each new authenticated page does exactly one `Entries.read(count)`, with a count of at most 32.
- A traversal worker owns the native directory handle, and returns only observed identities. The worker never authorizes or deletes bytes.
- Before it deletes, the Volume actor validates the current term, the applied cut, the generation,
  exclusive-root admission and the retained roots. It services no reentrant inbox while it waits for a page or completes a removal.
- Only the last exact page result can replay, after the same current fence check.
- Cursor tokens expire after 30 seconds idle. A stale, expired or restarted cursor needs a restart with an empty token.
- EOF is different from an empty accepted page.
- Directory changes have native iterator semantics. A sweep can conservatively leave garbage behind.
- The fixture permits at most four new fenced sweeps before it needs the exact closure of the
  abandoned replica. It asserts retained-root safety and physical examination bounds on every page of every sweep.
- After the sweep of each node, authenticated direct immutable reads verify every retained identity
  on that node. Another surviving replica cannot hide the deletion of a required retained copy.

## Coverage

The scenario asserts:

- bounded first pages;
- publication refusal;
- leader and snapshot recovery;
- exact collection retry;
- invalidation by new staging;
- survival of retained roots;
- reclamation of an abandoned replica;
- continuation of a paged backup.

`../capture.test.vok` covers durable cursor round trips, excluded-stage work, Catalog COW, stage purge
bounds, separation of backup identities and migration cuts.
