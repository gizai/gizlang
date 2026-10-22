fn main() {
    let mut text = String::new();
    for i in 0..std::hint::black_box(200000) { text.push_str(&i.to_string()); text.push(','); }
    println!("{}", text.len());
}
