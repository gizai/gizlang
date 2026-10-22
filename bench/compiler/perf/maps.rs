use std::collections::HashMap;
fn main() {
    let mut ints: HashMap<i64, i64> = HashMap::new();
    for i in 0..std::hint::black_box(1000000i64) { ints.insert(i * 7, i); }
    let mut hits = 0i64;
    for i in 0..2000000i64 { if ints.contains_key(&i) { hits += 1; } }
    let mut words: HashMap<String, i64> = HashMap::new();
    for i in 0..300000i64 { words.insert(format!("w{}", i % 100000), i); }
    let mut sum = 0i64;
    for i in 0..100000i64 { sum += *words.get(&format!("w{}", i)).unwrap_or(&0); }
    println!("{}", hits + sum + words.len() as i64);
}
