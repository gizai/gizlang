# Web: one GizApp app on giz and Node

GizApp is one source on every host: the `.giz` framework, native on giz and generated JavaScript (`giz publish --npm`)
on Node. This suite runs the same files of `examples/apps/todo` on each host and loads its page and its add form.

| Retained source | Result it supports |
| --- | --- |
| `run.giz` | The Markdown table it prints: a release build on giz, and `node app.ts` on a copy whose node_modules links to the generated packages. Its add load is one POST of the add form per request. |
| `suite.giz` | The page and add throughput rows of `bench/results/app/hosts.json`. |

```sh
bin/gizlang bench run app/hosts            # measures the rows
bin/gizlang bench record app/hosts         # writes the published file bench/results/app/hosts.json
bin/gizlang bench/app/hosts/run.giz 10 5                # prints the table: 5 runs of 10 s for each load
bin/gizlang bench/app/hosts/run.giz 10 5 giz            # only the giz column (or node)
bin/gizlang bench/app/hosts/run.giz 10 5 "" runs.json   # also writes every run, the commit and the versions
```

Each server runs on one server CPU, with its rows in SQLite and three todos that it added through its own form. The
load comes from the load CPUs (`SERVER_CPUS`, `LOAD_CPUS`). The page gets 50 keep-alive connections on `/`. The add
form gets 50 connections on 5 wrk threads, and each of its runs starts from a fresh copy of the seeded database.
Each load runs five times for 10 s, after a 2 s warm-up whose responses do not count, and the median counts; the table
also shows the lowest and highest run. Throughput is the good responses that completed in the measured time, over that
time as measured. A page response is good only when it is a whole 200 (its Content-Length or chunked framing checked)
that holds the seeded page. A failed connection or a bad response fails the run. After an add run, the page must show
the todos that the run added.
