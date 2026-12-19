# VokDB fault gates

Run `bin/vok test db/faults`. The suite builds `db/pg/main.vok` as `vokdb`.
Use the build directory and machine scope required by `AGENTS.md`.
Run `bin/vok tests/db/faults/run.vok --disk` or `--partition` to isolate a failure.

| Gate | Fault | Required result |
| --- | --- | --- |
| Disk full | Four writers fill the existing `--quota` disk. Run with one and four server loops. | Each refusal has an ErrorResponse and no CommandComplete. All acknowledged three-row transactions remain exact. Remove only the filler file. Writes resume within 20 seconds. All rows survive two process restarts. |
| Synchronous partition | Kill a TCP relay during four writers. Keep the primary and standby alive. Select slot 1 with a two-second receipt timeout. | All successful commits already exist on the standby. Each timeout returns `08007` with no CommandComplete. Heal the link and compare exact rows within five seconds. Heal a second cut while COMMIT waits. Restart the standby in isolation and check the exact durable state. Restart both nodes and commit again. |

The quota uses the production storage owner. It returns ENOSPC before a write
exceeds the byte limit. It needs no root privilege. It does not inject partial
kernel writes or delayed fsync errors.

A synchronous timeout reports an unknown outcome. The transaction is durable on
the primary. It can be absent on the standby until the link heals. The oracle
keeps these transactions separate from acknowledged commits.

The PostgreSQL wire reader comes from `tests/db/pg.vok`. Stream copies use the SDK.
The scenario has a 120-second deadline. Startup has a 20-second deadline.
Failures stop the suite's descendants through `tools/harness.vok`.
