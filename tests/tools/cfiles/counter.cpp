#include "counter.hpp"
namespace demo {
Vec2 add(Vec2 a, Vec2 b) { return Vec2{a.x + b.x, a.y + b.y}; }
std::string greet(const std::string &name) { return "hello, " + name; }
int divide(int a, int b) { if (b == 0) throw std::invalid_argument("divide by zero"); return a / b; }
int twice(int a) noexcept { return a * 2; }
Counter::Counter(int start) : count(start) {}
void Counter::add(int n) { count += n; }
int Counter::value() const { return count; }
std::string Counter::label() const { return "count " + std::to_string(count); }
Counter Counter::zero() { return Counter(0); }
}
