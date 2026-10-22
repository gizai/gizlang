# super(...).m(...) from hot sites finds the method with no super object: it still follows several subclasses, a
# method changed after warm-up, a rebound super, a class as the second argument and attributes that are not
# functions. Calls that leave out parameters with defaults compile too, and follow a changed __defaults__, and so do
# classmethods called on a class.
class Base:
    def __init__(self, x):
        super().__init__()
        self.x = x
    def value(self, k=1):
        return self.x * k

class Left(Base):
    def __init__(self, x):
        super(Left, self).__init__(x + 1)
    def value(self, k=2):
        return super().value(k) + 1

class Right(Base):
    def value(self, k=3):
        return super(Right, self).value() + k

class Both(Left):
    pass

objs = [Left(1), Right(2), Both(3)]
total = 0
for i in range(3000):
    o = objs[i % 3]
    total += o.value()
print(total)

def changed(self, k=1):
    return -self.x
Base.value = changed
print([o.value() for o in objs])

class Tag:
    @staticmethod
    def kind():
        return "static"
    @property
    def name(self):
        return "prop"
    @classmethod
    def made(cls):
        return cls.__name__

class Sub(Tag):
    def kind(self):
        return super().kind() + "!"
    def made2(self):
        return super().made()
    @classmethod
    def made3(cls):
        return super(Sub, cls).made()

s = Sub()
out = []
for i in range(2000):
    out = [s.kind(), s.made2(), Sub.made3()]
print(out)
try:
    super(Sub, s).missing()
except AttributeError as e:
    print(e)

def call_up(o):
    return super(Left, o).value()
print(sum(call_up(objs[0]) for i in range(2000)))
real = super
class Fake:
    def value(self):
        return "fake"
def fake(t, o):
    return Fake()
super = fake
print(call_up(objs[0]))
super = real
print(call_up(objs[0]))

def scale(x, by=2, plus=0):
    return x * by + plus
n = 0
for i in range(5000):
    n += scale(i) + scale(i, 3)
print(n)
scale.__defaults__ = (10, 1)
print(scale(1), scale(1, 2))

class Point:
    def __init__(self, x, y=7):
        self.x = x
        self.y = y
m = 0
for i in range(5000):
    m += Point(i).y
print(m, Point(1, 2).y)

# Classmethods called on classes: two classes of the same attribute names, a subclass, and a change after warm-up.
class S1:
    @classmethod
    def pick(cls, a, b):
        return cls.__name__ + str(a + b)
class S2:
    @classmethod
    def pick(cls, a, b):
        return cls.__name__ + str(a * b)
class S3(S1):
    pass
picks = []
for i in range(3000):
    picks = [S1.pick(i, 1), S2.pick(i, 2), S3.pick(i, 3)]
print(picks)
S1.pick = classmethod(lambda cls, a, b: "new " + cls.__name__)
print(S1.pick(1, 2), S3.pick(1, 2), S2.pick(1, 2))
