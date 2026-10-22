fn main() {
    let mut x: u64 = 88172645463325252; let mut sum: u64 = 0;
    for _ in 0..std::hint::black_box(300000000u64) { x ^= x << 13; x ^= x >> 7; x ^= x << 17; sum = sum.wrapping_add(x & 1023); }
    println!("{}", sum);
}
