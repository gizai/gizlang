// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The same work as bench/db/search/run.vok on Tantivy: index DIR/docs-N.jsonl (one segment, as a checkpoint makes),
// then run each query of DIR/queries.txt once to warm and once timed, top 10 by BM25, on one thread. The typeahead
// queries cut the last word to 4 letters and take it as a prefix (a regex term query), as VokDB's typeahead does
// without its typos, initials and other layout. The phrases of DIR/phrases.txt (two quoted words) are phrase queries.
// Arguments: DIR N.
use std::time::Instant;
use tantivy::collector::TopDocs;
use tantivy::query::{BooleanQuery, Occur, PhraseQuery, Query, RegexQuery, TermQuery};
use tantivy::schema::{IndexRecordOption, Schema, INDEXED, STORED, TEXT};
use tantivy::{doc, Index, Term};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let (dir, n) = (&args[1], &args[2]);
    let mut builder = Schema::builder();
    let id = builder.add_u64_field("id", INDEXED | STORED);
    let body = builder.add_text_field("body", TEXT);
    let index = Index::create_in_ram(builder.build());
    let text = std::fs::read_to_string(format!("{dir}/docs-{n}.jsonl")).unwrap();
    let t0 = Instant::now();
    let mut writer = index.writer_with_num_threads(1, 1_000_000_000).unwrap();
    for line in text.lines() {
        let v: serde_json::Value = serde_json::from_str(line).unwrap();
        writer.add_document(doc!(id => v["id"].as_u64().unwrap(), body => v["body"].as_str().unwrap())).unwrap();
    }
    writer.commit().unwrap();
    let reader = index.reader().unwrap();
    let searcher = reader.searcher();
    println!("tantivy index {:.3} s segments {}", t0.elapsed().as_secs_f64(), searcher.segment_readers().len());
    let read = |name: &str| -> Vec<String> {
        std::fs::read_to_string(format!("{dir}/{name}")).unwrap().lines().map(String::from).collect()
    };
    let queries = read("queries.txt");
    let phrases = read("phrases.txt");
    let make = |q: &str, kind: &str| -> Box<dyn Query> {
        let words: Vec<&str> = q.trim_matches('"').split(' ').collect();
        if kind == "phrase" {
            return Box::new(PhraseQuery::new(words.iter().map(|w| Term::from_field_text(body, w)).collect()));
        }
        let typed = kind == "typeahead";
        // As VokDB reads them: an exact query finds any word, a typeahead query every word.
        let occur = if typed { Occur::Must } else { Occur::Should };
        let mut parts: Vec<(Occur, Box<dyn Query>)> = Vec::new();
        for (k, w) in words.iter().enumerate() {
            if typed && k == words.len() - 1 {
                let cut = &w[..w.len().min(4)];
                parts.push((occur, Box::new(RegexQuery::from_pattern(&format!("{cut}.*"), body).unwrap())));
            } else {
                let term = Term::from_field_text(body, w);
                parts.push((occur, Box::new(TermQuery::new(term, IndexRecordOption::WithFreqs))));
            }
        }
        Box::new(BooleanQuery::new(parts))
    };
    let top = TopDocs::with_limit(10).order_by_score();
    for (name, list) in [("exact", &queries), ("typeahead", &queries), ("phrase", &phrases)] {
        for q in list { searcher.search(&*make(q, name), &top).unwrap(); }
        let mut took: Vec<f64> = Vec::new();
        let mut hits = 0;
        let a = Instant::now();
        for q in list {
            let s = Instant::now();
            hits += searcher.search(&*make(q, name), &top).unwrap().len();
            took.push(s.elapsed().as_secs_f64() * 1e3);
        }
        let all = a.elapsed().as_secs_f64();
        took.sort_by(|x, y| x.partial_cmp(y).unwrap());
        let p = |q: f64| took[(q * (took.len() - 1) as f64) as usize];
        println!(
            "tantivy {name} p50 {:.6} ms p99 {:.6} ms qps1 {} hits {hits}",
            p(0.5), p(0.99), (list.len() as f64 / all) as i64
        );
    }
}
