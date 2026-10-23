# isinstance with the class read from a global, in hot code: the exact class, a subclass, a tuple, a metaclass check,
# and the global rebound to another class; then "%" formats of one value.
class A:
    pass


class B(A):
    pass


class Meta(type):
    def __instancecheck__(cls, v):
        return v == 7


class Any(metaclass=Meta):
    pass


def check(v):
    return (isinstance(v, A), isinstance(v, B), isinstance(v, (int, B)), isinstance(v, Any))


counts = [0, 0, 0, 0]
for i in range(3000):
    v = A() if i % 3 == 0 else B() if i % 3 == 1 else 7
    r = check(v)
    for k in range(4):
        counts[k] += 1 if r[k] else 0
    if i == 2000:
        A = B
print(counts)
s = 0
for i in range(2000):
    s += len("v%s" % i) + len("%d!" % i)
print(s, "%5d|%-4s|%+d|%.2s|%s|%d" % (42, "ab", 3, "xyz", None, True))
