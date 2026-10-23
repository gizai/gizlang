#pragma once
#include <string>
#include <stdexcept>
namespace demo {
struct Vec2 { double x; double y; };
Vec2 add(Vec2 a, Vec2 b);
std::string greet(const std::string &name);
int divide(int a, int b);
int twice(int a) noexcept;
class Counter {
public:
    explicit Counter(int start);
    void add(int n);
    int value() const;
    std::string label() const;
    static Counter zero();
private:
    int count;
};
}
