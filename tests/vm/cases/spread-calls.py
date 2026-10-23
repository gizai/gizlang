# Spread calls in hot code, also inside inlined functions: tuples, lists, generators, **kwargs, a throwing iterator.
def add3(a, b, c=10):
    return a + b + c


def kw(a, b=0, **rest):
    return a + b + len(rest)


def gen(n):
    for i in range(n):
        yield i


def via(t):
    return add3(*t)


def named(i, d):
    return kw(i, **d)


total = 0
for i in range(5000):
    t = (i, i % 7, 3)
    total += via(t) + add3(*t[:2]) + named(i, {"b": 2, "z": 1}) + kw(*t[:1], *gen(1), **{}) + max(*t)
print(total)


class Plot:
    def plot(self, x, y, r, g, b):
        return x + y + r + g + b


p = Plot()
acc = 0
for i in range(3000):
    colour = (i % 3, 1, 2.5)
    acc += p.plot(i, 2, *colour)
print(acc)


def bad():
    yield 1
    raise ValueError("stop")


caught = 0
for i in range(3000):
    try:
        add3(*(bad() if i % 1000 == 0 else [1, 2, 3]))
    except ValueError as e:
        caught += 1
print(caught)
