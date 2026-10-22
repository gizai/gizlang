# Polymorphic sites: a base class's method on instances of several subclasses, overridden methods, attributes at one
# place and at different places, a write that adds an attribute, and sites that see more than four classes.
class Base:
    def __init__(self, v):
        self.v = v
        self.n = 0

    def bump(self, k):
        self.n = self.n + k
        return self.n

    def kind(self):
        return 0


class A(Base):
    def kind(self):
        return 1


class B(Base):
    def __init__(self, v):
        self.extra = v * 2
        Base.__init__(self, v)

    def kind(self):
        return 2 + self.extra


class C(Base):
    pass


class D(A):
    def kind(self):
        return self.v % 3


class E(Base):
    def kind(self):
        return 5


def run(objs, rounds):
    total = 0
    for r in range(rounds):
        for o in objs:
            total = total + o.bump(1) + o.kind() + o.v
    return total


objs = [A(1), B(2), C(3), D(4)]
print(run(objs, 3000))
print(run(objs + [E(5), Base(6)], 3000))
print([o.n for o in objs])


class P:
    pass


def fill(o, k):
    o.x = k
    o.y = k + 1
    return o.x + o.y


s = 0
for i in range(6000):
    s += fill(P() if i % 3 else objs[i % 4], i)
print(s)
print(run(objs, 100))
