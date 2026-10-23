# An operator's method is inlined in compiled code. A late operand of another class leaves compiled code inside it:
# a NotImplemented there still tries the reflected method, and an error there still raises.


class V:
    kind = 0

    def __init__(self, x, y):
        self.x = x
        self.y = y

    def __sub__(self, o):
        return V(self.x - o.x, self.y - o.y)

    def __add__(self, o):
        if o.kind == 1:
            return NotImplemented
        return V(self.x + o.x, self.y + o.y)

    def __truediv__(self, k):
        return V(self.x / k, self.y / k)


class W:
    kind = 1

    def __init__(self, x):
        self.x = x
        self.y = x

    def __radd__(self, o):
        return o.x * 100 + self.x


def run(n, late):
    a = V(1, 2)
    t = 0
    for i in range(n):
        b = V(i, i + 1) if i < n - 1 else late
        d = a - b
        s = a + b
        t += d.x + d.y + (s if isinstance(s, int) else s.x + s.y)
    return t


def grow(n, late):
    s = V(0, 0)
    for i in range(n):
        s += V(1, 2) if i < n - 1 else late
    return s if isinstance(s, int) else (s.x, s.y)


def halves(n, late):
    t = 0.0
    for i in range(n):
        h = V(i, 2 * i) / (2 if i < n - 1 else late)
        t += h.x + h.y
    return t


print(run(3000, V(0, 0)))
print(run(3000, W(5)))
try:
    run(3000, V("s", 1))
except TypeError:
    print("TypeError")
print(grow(3000, V(10, 20)))
print(grow(3000, W(7)))
print(halves(3000, 0.5))
