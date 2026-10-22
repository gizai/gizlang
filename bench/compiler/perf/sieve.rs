fn main() {
    let n: usize = std::hint::black_box(20000000);
    let mut prime: Vec<bool> = Vec::new();
    for _ in 0..=n { prime.push(true); }
    let mut count = 0i64;
    for i in 2..=n { if prime[i] { count += 1; let mut j = i * i; while j <= n { prime[j] = false; j += i; } } }
    println!("{}", count);
}
