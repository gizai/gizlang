# A hot truth test that saw only bools meets other values; map guards of several classes on one object.
class Flag:
    def __init__(self, v):
        self.v = v

    def __bool__(self):
        global calls
        calls += 1
        return self.v


class A:
    def __init__(self):
        self.x = True
        self.y = 1


class B:
    def __init__(self):
        self.y = 2
        self.x = False


class C(A):
    pass


def test(v):
    if v:
        return 1
    return 0


def pick(o):
    # Reads of x and y on objects of three maps: the second guard is the first's.
    n = 0
    if o.x:
        n += o.y
    if o.y > 1 and not o.x:
        n += 10
    return n


calls = 0
total = 0
for i in range(5000):
    total += test(i % 3 == 0)
for v in [[], [0], "", "a", 0.0, 2.5, None, 0, 7, Flag(True), Flag(False), (), {}, {1: 2}]:
    total = total * 2 + test(v)
print(total, calls)
objs = [A(), B(), C()]
s = 0
for i in range(6000):
    s += pick(objs[i % 3])
print(s)
objs[0].x = []
objs[1].x = Flag(True)
print(sum(pick(o) for o in objs), calls)
