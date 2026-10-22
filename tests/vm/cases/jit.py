# Compiled code: constant divisors and floor rules, the int48 edge, invariant loads and guards moved out of loops,
# in-place operators, exits.
def mods(n):
    s = 0
    for i in range(-n, n):
        s += (i * 7919) % 1000003 + i % 3 + i % -7 + i // 7 + i // -3 + (i * 31) % 65536
    return s


print(mods(1000), mods(5000))


def edge(x):
    r = []
    for i in range(4):
        r.append(x + i)
        r.append(x * 2)
        r.append(-x - i)
    return r


print(edge(140737488355326), edge(-140737488355327))


class Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y

    def norm(self):
        return self.x * self.x + self.y * self.y


def walk(p, n):
    s = 0
    for i in range(n):
        s = (s + p.x * i + p.y) % 1000003
        p.x += 1
    return s


p = Point(3, 4)
print(walk(p, 3000), p.x)
p.y = 1.5
print(walk(p, 3000))


def norms(ps):
    t = 0
    for q in ps:
        t += q.norm()
    return t


ps = [Point(i, i + 1) for i in range(2000)]
print(norms(ps))
ps.append(Point(0.5, 2))
print(norms(ps))


def vectors(n):
    v = [1.0, 2.0, 3.0]
    for i in range(n):
        v[0] -= v[1] * 0.001
        v[1] += v[2] * 0.002
        v[2] *= 0.9999
    return v


print(vectors(3000))
