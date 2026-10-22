struct Point { x: i64, y: i64, label: String }
fn main() {
    let mut points: Vec<Point> = Vec::new();
    for i in 0..std::hint::black_box(3000000i64) { points.push(Point { x: i, y: i % 7, label: "p".to_string() }); }
    let mut total = 0i64;
    for _ in 0..10 { for p in &points { total += p.x * p.y + p.label.len() as i64; } }
    println!("{}", total);
}
