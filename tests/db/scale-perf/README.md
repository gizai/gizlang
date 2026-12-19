# DB scale performance blocker

Run `bin/vok test db/scale-perf`.

The suite starts a fresh PostgreSQL protocol server on an assigned loopback
port. It uses one worker and the unchanged server resource policy. It loads
100 rows in one INSERT into `(bigint, text, double precision, date)`. It checks
the exact count and requires the count to finish in less than 1,000 ms.

This is a small DB-6 reproduction. It is not the requested 1M-row scale gate.
The measured CPU bottleneck is runtime value tracing. Its exact scheduling
trigger still needs isolation. The final suite passed source type checking,
but its executable did not finish linking before the outside-owner stop.
Its runtime verdict is unverified. Do not increase the count bound.

The suite also compares 100 collections of empty integer and SQL statement
vectors. This control passes on the task base. It does not reproduce the
full server's tracing cost.

The suite writes these measurement artifacts in `VOK_BUILD`:

| File | Content |
| --- | --- |
| `q2-layout-perf.txt` | The empty-vector control timings. |
| `q2-copy10000.tsv` | A generated 10k-row fixture with the scale case schema. |

The 10k fixture is generated in Vok. The suite uses the PostgreSQL SDK.
It adds no SQL parser, COPY protocol implementation or resource
policy. Builds and measurement artifacts are not repository inputs.
