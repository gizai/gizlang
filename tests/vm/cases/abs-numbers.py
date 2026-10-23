# abs() in hot code: ints, the least int48 and past it, floats, -0.0, nan, inf, bools and a class with __abs__.
import math


class V:
    def __init__(self, n):
        self.n = n

    def __abs__(self):
        return self.n * 2


def f(x):
    return abs(x)


total = 0
ftotal = 0.0
for i in range(6000):
    total += f(i - 3000) + f(-(2 ** 47) + (i % 3)) + f(True) + f(V(i % 5))
    ftotal += f((i - 3000) * 0.5)
print(total, ftotal)
print(f(-(2 ** 47)), f(-(2 ** 47) - 1), f(-(2 ** 80)), f(-0.0), math.copysign(1.0, f(-0.0)), f(0.0))
print(f(float("-inf")), math.isnan(f(float("nan"))), f(-3), f(-2.5), type(f(-3)).__name__, type(f(False)).__name__)
