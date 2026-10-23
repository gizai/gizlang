# A class call inlines its __init__ in compiled code. A late value of another type leaves compiled code inside the
# __init__ (or inside a call it makes); the call still gives the instance.


class P:
    def __init__(self, a, b=1):
        self.a = a + b
        self.b = scale(a)


def scale(v):
    return v * 2


class R:
    def __init__(self, i, c):
        self.a = i + 1
        self.b = scale(c)


class Q:
    def __init__(self, v):
        other = self
        self = None
        other.v = v


def run(n, late):
    total = 0
    last = None
    for i in range(n):
        p = P(late if i == n - 1 else i)
        total += p.a
        last = p
    return total, type(last).__name__, last.a, last.b


def deep(n, late):
    total = 0
    r = None
    for i in range(n):
        r = R(i, late if i == n - 1 else i)
        total += r.b
    return total, type(r).__name__, r.b


def make(n):
    total = 0
    for i in range(n):
        total += Q(i).v
    return total


print(run(3000, 7))
print(run(3000, 2.5))
print(deep(3000, 0.5))
print(make(3000))
try:
    run(3000, "s")
except TypeError:
    print("TypeError")
total = 0
for i in range(3000):
    p = P(0.25 if i == 2999 else i)
    total += p.a
print(total, type(p).__name__, p.b)
