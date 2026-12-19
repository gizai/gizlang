# Full-text search against Tantivy

`suite.vok` measures VokDB's BM25 search (`match()`, [data guide](https://vok.sh/docs/platform/data)) against
[Tantivy](https://github.com/quickwit-oss/tantivy), a Rust search library in the design of Lucene. The values are in
`bench/results/db/search.json` (`bin/vok bench show db/search`).

```sh
bin/vok bench run db/search --size quick    # 20,000 documents; the standard size is 200,000, full 1,000,000
bin/vok bench/db/search/run.vok DIR N       # VokDB alone; writes DIR/docs-N.jsonl, queries.txt and phrases.txt
```

- `run.vok` makes the corpus and the queries from a fixed seed, so every machine and engine reads the same ones, and
  measures VokDB through SQL on one connection.
- `tantivy/` reads the same three files; it runs the phrases as phrase queries. The suite builds it with `cargo` when `cargo` is on the PATH.
- Both engines run each query once to warm and once timed, on one thread, top 10 by BM25.
- The core row runs the exact queries on the in-memory index of the same documents (`Search.memory`), with no SQL
  statement. That is the work Tantivy's exact row measures. At 200,000 documents on the bench host's CPUs
  (2026-10-29), it was 0.030 ms (p99 0.160 ms) against Tantivy's 0.022 ms. It was 0.027 ms before the paged index
  (5bb6bb49): the blocks are now bit packed and decoded as they are read.
- An exact query finds any of its words; a typeahead query needs every word, in both engines.
- The typeahead query of VokDB also reaches typos (one edit in a word of 4 letters, two in 8) and the other keyboard
  layout. Tantivy's typeahead query takes the cut word as a prefix only, with no score of its own for each prefix
  term. Thus VokDB does more work for each typeahead query.

## Analysis (2026-10-29)

- At the start, a typeahead query took 6.0 ms at 20,000 documents. Each query read every row of every part (the live
  mask, the statistics, the operators). It also measured the edit distance to each term of the first letter's span
  with a new table. Now:
  - A part whose rows are all visible, with no writes of the transaction, uses the index's own counts and reads no row.
  - The distance is measured by columns of the term's letters. The sorted terms share prefixes, so the next term
    measures only past the letters it shares, and a prefix past the typo limit skips every term that starts with it.
- What is left of an exact query is mostly the path of a SQL statement (bind, plan, the stored-query step), not the
  search. The search itself (`fieldHits`) is about an eighth of the time of a query.
- The index is one layout of pages (5bb6bb49). At 200,000 documents it holds 95 MB resident, where the vectors before
  it held 206 MB. Its 8 segments hold 37 MB on disk. A cold open with a 4 MB budget held 3 MB of them and answered the
  queries in 0.67 ms p50. A merge of the 8 indexes took 0.58 s, and a build of the same rows 3.2 s.
- Phrases: the run quotes the first two words of each document. Their p99 was 1.3 s while a phrase of two frequent
  words read the text of each row that holds both words and tokenized it again. The index now keeps the positions
  (layout version 2). A phrase's words are required words of the scorer, which passes the blocks that cannot enter the
  top 10 and reads the positions only of the rows that would. Until it holds 10 rows, a row is checked for the phrase
  before it is scored. At 200,000 documents (2026-10-30) the core phrase row took 0.15 ms p50 and 6.4 ms p99, Tantivy's
  0.051 ms and 17.8 ms, with the same hits. Through SQL it took 0.32 and 7.6 ms before that change; at 1,000,000, 0.96
  and 35 ms (0.72 and 34 ms in the core).
