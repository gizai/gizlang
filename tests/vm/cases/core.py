# The core language and builtins: what CPython 3.15 prints for each line.
def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a
print(fib(10), fib(100))

xs = [x * x for x in range(6) if x % 2 == 0]
print(xs, sum(xs), len(xs))

d = {"a": 1, "b": 2}
d["c"] = 3
print(d, list(d.items())[-1], "b" in d)
print(sorted({3, 1, 2}), 2 in {1, 2}, frozenset([1]) == {1})


class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} makes a sound"


class Dog(Animal):
    def speak(self):
        return super().speak() + " (woof)"


print(Dog("Rex").speak(), isinstance(Dog("a"), Animal), Dog.__mro__[1].__name__)


def gen(n):
    for i in range(n):
        yield i * 10


print(list(gen(4)))

try:
    1 / 0
except ZeroDivisionError as e:
    print("caught", type(e).__name__, e)


def counter():
    n = 0

    def inc():
        nonlocal n
        n += 1
        return n
    return inc


c = counter()
c()
print(c())
print(f"{3.14159:.2f} {255:x} {'hi':>5}|", repr("a'b"), 7 // 2, -7 // 2, 2 ** 100)

match (1, 2):
    case (1, y):
        print("matched", y)

print(1.0 / 3, 0.1 + 0.2, 1e20, 1e16, float("inf"))
print(divmod(-7, 2), round(2.5), round(3.5), abs(-3), max([1, 5, 3]), min(4, 2))
print(" ".join(["a", "b"]), "Hello".upper(), "a,b,,c".split(","), "  x ".strip())
print(b"ab" + b"c", bytes([65, 66]), "é".encode())
# The inline int and float operators (py.giz R_FAST) at their edges: past 2^46 the int is a big one.
a = 70368744177663
print(a + 1, -a - 2, a * a, (-a - 1) // -1, -7 // 2, -7 % 2, 7 % -2, 3.5 + 1, 1 < 2.5, 0.0 or "z", float("nan") and "nan")
xs = [1, 2, 3]; xs[1] += 5; print(xs, xs[-1], (4, 5)[1])
# Module globals and for loops read inline (py.giz loadGlobalFast, forNextFast): a shadowed, deleted or new name and a growing list.
out = []
for k in range(4):
    if k == 1: len = lambda x: -1
    if k == 2: del len
    out.append(len("ab"))
x = 1
for k in range(3):
    out.append(x)
    if k == 0: del x
    if k == 1: x = 5
    try: x
    except NameError: x = 9
xs = [1, 2, 3]
for v in xs:
    if v < 3: xs.append(v * 10)
    out.append(v)
for v in range(10, 0, -3): out.append(v)
for v in range(2**50, 2**50 + 2): out.append(v)
print(out)
# A def is called directly by its name (script.giz defName, guessedCall) until the name holds another function.
def f(x): return x + 1
def call(): return f(1)
r = [call()]
def f(x): return x + 2
r.append(call())
g = f
f = lambda x: x * 10
r.append(call())
def outer():
    def f(a, b=5): return a + b
    return f(1), f(1, 2)
r.append(outer())
try: f(1, 2, 3)
except TypeError as e: r.append("TypeError")
print(r)


class P:
    def __init__(self, x):
        self.x = x

class Q:
    def __init__(self, x):
        self.x = x

def rd(o):
    return o.x

def wr(o, v):
    o.x = v

out = []
a = P(1); b = Q(2)
for i in range(3):
    out.append(rd(a)); out.append(rd(b))
wr(a, 5); wr(b, 6); out.append(rd(a) + rd(b))
P.x = property(lambda self: 100)
out.append(rd(a)); out.append(rd(b))
try:
    wr(a, 7)
except AttributeError:
    out.append("ro")
del P.x
out.append(rd(a))
a.__class__ = Q
out.append(rd(a))
def sa(self, k, v):
    object.__setattr__(self, k, v * 10)
Q.__setattr__ = sa
wr(b, 3); out.append(rd(b))
del b.x
try:
    rd(b)
except AttributeError:
    out.append("gone")
c = P(1)
def grow(o):
    o.y = 4
grow(c); grow(P(2)); out.append(c.y)
c.z = 1; d = P(3); grow(d); out.append(d.y)
print(out)


class A:
    def m(self, x):
        return ("A", x)
    def n(self):
        return "An"
class B(A):
    def m(self, x):
        return ("B", x)
def go(o, x):
    return o.m(x)
out = []
a = A(); b = B()
for i in range(2):
    out.append(go(a, i)); out.append(go(b, i))
A.m = lambda self, x: ("patched", x)
out.append(go(a, 9))
a.m = lambda x: ("own", x)
out.append(go(a, 8))
del a.m
out.append(go(a, 7))
del B.m
out.append(go(b, 6))
class C:
    def m(self, x):
        raise ValueError(x)
try:
    go(C(), "boom")
except ValueError as e:
    out.append(str(e))
out.append(go(C.__new__(B), 1))
out.append([1, 2].index(2))
out.append(go(a, 5))
print(out)


class S(str):
    pass
out = []
out.append(",".join([]))
out.append(",".join(["a"]))
out.append("é".join(["a", "b", "c"]))
out.append("-".join(["x", "ü", S("sub")]))
out.append(f"{-5}:{2**50}:{'ä'}{7}")
out.append(f"{3:>4}|{'q'!r}|{12345678901234}")
s = ""
for i in range(5):
    s += str(i - 2)
out.append(s)
t = "ab" + "€" + "c" * 3
out.append(t + str(len(t)))
try:
    ",".join(["a", 1])
except TypeError as e:
    out.append(str(e))
l = []
for i in range(3):
    l.append(i * i)
class L(list):
    def append(self, v):
        list.append(self, v * 10)
m = L()
for i in range(3):
    m.append(i)
out.append(l); out.append(m)
d = {}
for i in range(6):
    d["k" + str(i % 3)] = d.get("k" + str(i % 3), 0) + i
out.append(d)
print(out)


d = {"a": 1, 2: "two", True: "t"}
out = [d.get("a"), d.get("z"), d.get("z", 9), d.get(1), d[2], d.get(2, 0)]
d[1] = "one"; d["b"] = d.get("b", 0) + 5; d[3] = d.get(3, [])
out.append(d)
class D(dict):
    def __missing__(self, k): return "miss"
    def get(self, k, v=None): return ("sub", k)
e = D(); e["q"] = 1
out += [e["nope"], e.get("q"), e.get("q", 2)]
try:
    d["nope"]
except KeyError as x:
    out.append(repr(x))
class G:
    def get(self, k, v=0): return ("G", k, v)
out += [G().get(1), G().get(1, 2)]
print(out)


big = 70368744177663
out = [big + 1, -big - 2, big * 2, 46341 * 46341, 2147483648 * 3, -7 // 2, 7 // -2, -7 % 3, 7 % -3, 5 // 1, 0 % 5]
try:
    1 // 0
except ZeroDivisionError as x:
    out.append(type(x).__name__)
try:
    1 % 0
except ZeroDivisionError as x:
    out.append(type(x).__name__)
out += [1 < 2.5, 2 == 2.0, True + 1, True == 1, 3 != 3, -1 <= -1, 5 > big]
class I(int):
    def __add__(self, o): return "I+"
    def __lt__(self, o): return "I<"
out += [I(1) + 2, I(1) < 2, I(3) * 2]
n = 0
for v in [0, 1, None, [], "", "x", 0.0, -3, big + 1]:
    if v:
        n += 1
out.append(n)
print(out)


class P:
    def m(self): return "P"
    def two(self, a, b): return a - b
class Q:
    def m(self): return "Q"
    def two(self, a, b): return b - a
class R(P):
    def boom(self): raise ValueError("r")
out = []
for o in [P(), Q(), R(), P()]:
    out += [o.m(), o.two(5, 2)]
r = R()
P.m = lambda self: "patched"
out += [r.m(), P().m()]
r.m = lambda: "own"
out.append(r.m())
try:
    r.boom()
except ValueError as x:
    out.append(str(x))
class S:
    @staticmethod
    def m(a): return ("static", a)
    @classmethod
    def two(cls, a, b): return (cls.__name__, a + b)
out += [S().m(1), S().two(1, 2)]
print(out)


# Classes made in a loop beside garbage: each object keeps its class and its k through the collections (under
# --gc-stress one at each allocation, so a few hundred rounds are enough).
def make(k):
    class K:
        def __init__(self): self.v = k
        def m(self): return self.v + k
    return K()
out = []
for k in range(300):
    o = make(k)
    if k % 100 == 0:
        out.append((o.v, o.m()))
    junk = [[j] for j in range(20)]
print(out)


nan = float("nan")
f = 0.0
for i in range(4):
    f += 0.1
print([1.5 + 2.25, 0.1 * 3, 2.0 - 0.5, f, nan == nan, nan != nan, nan < 1.0, -0.0 == 0.0, 1.0 < 2, 2.5 >= 2.5,
       bool(0.0), bool(-0.0), bool(nan), 1e308 * 10, 3.0 * 2])


class A0:
    pass
class A1:
    def __init__(self, x): self.x = x
class A2(A1):
    def __init__(self, x, y): super().__init__(x); self.y = y
class Bad:
    def __init__(self): return 5
class New:
    def __new__(cls, x): return ("new", x)
class Meta(type):
    def __call__(cls, *a): return ("meta", a)
class M(metaclass=Meta):
    pass
class L(list):
    pass
class E(Exception):
    pass
class Fail:
    def __init__(self, x): raise ValueError(x)
class Callable:
    def __call__(self, a, b): return a * b
out = [type(A0()).__name__, A1(3).x, (A2(1, 2).x, A2(1, 2).y), New(4), M(1, 2), L([1, 2]) + [3], repr(E("e")), Callable()(6, 7),
       len([1, 2]), int("12"), max(3, 9)]
try:
    Bad()
except TypeError as x:
    out.append(str(x))
try:
    Fail("f")
except ValueError as x:
    out.append(str(x))
def factory():
    class A1:
        def __init__(self, x): self.x = -x
    return A1
out += [factory()(5).x, A1(5).x]
print(out)


class GA:
    def m(self): return "real"
    def __getattribute__(self, k):
        if k == "m":
            return lambda: "hooked"
        return object.__getattribute__(self, k)
class Base:
    def m(self, a): return ("base", a)
class Kid(Base):
    def m(self, a): return ("kid", super().m(a))
print([GA().m(), GA().m(), Kid().m(1), Kid().m(2)])


xs = [5, -3, 5, 0, 70368744177663, -70368744177664, 2]
ys = list(xs); ys.sort(reverse=True)
zs = [3, 1, 2 ** 60, -2 ** 60, 2]; zs.sort()
print([sorted(xs), ys, zs, sorted([2, 1.5, True, 0]), sorted([3, 1, 2], key=lambda v: -v), sorted([1, 1, 0], reverse=True)])

# str search on one-byte strings (the byte path) and wide ones
s = ",".join(f"{i}:{i * 2}" for i in range(50))
print(s.count("1"), s.count(""), s.count("1", 5, 40), s.find("4:8"), s.rfind("4"), s.find(""), s.rfind(""), s.find("zz"))
print(s.index("10:"), s.rindex("1"), "é,é".count("é"), "aé".find("é"), "x".rfind("", 0, 1))
try:
    s.index("zz")
except ValueError as e:
    print("ValueError", e)

# int lanes (script.giz): a function's int locals as machine integers, falling back to the generic value
def lanes(x):
    n = 1
    i = 0
    while i < 70:
        n = n * 3 + i
        i += 1
    a = 0
    while a > -20:
        a = a - 7
    s = 0
    for v in [1, 2.5, 3]:
        s = s + v
    y = 2 ** 40
    y = y * 1000
    return n, a // 3, a % -3, x // -4, x % -7, s, y
def unbound(f):
    if f:
        z = 1
    k = 5
    k += 2
    del k
    return z
print(lanes(17), lanes(-17))
for f in [True, False]:
    try:
        print(unbound(f))
    except UnboundLocalError as e:
        print("UnboundLocalError", e)
# A for loop counts a range it iterates itself; an iterator someone else holds keeps its items left.
it = iter(range(5))
for x in it:
    if x == 2:
        break
total = 0
for i in range(10, -3, -3):
    total = total * 7 + i
for i in range(2**50, 2**50 + 2):
    total += i
print(list(it), total, i)

# A function body is one typed region (docs/guides/javascript-python.md): if/elif/else, while True with break and continue, a return
# inside a for, a walrus test, a name that changes type (deopt mid-loop), an int that outgrows its lane, NaN as true,
# and a nonlocal name kept in its cell.
def region_acc(n):
    s = 0
    i = 0
    while i < n:
        if i % 3 == 0:
            s += i
        elif i % 5 == 1:
            s -= 1
        else:
            s += 2
        i += 1
    return s


def region_float(n):
    x = 0.0
    k = 0
    while True:
        k += 1
        if k > n:
            break
        if k % 2 == 0:
            continue
        x += 1.0 / k
    return x


def region_early(n):
    t = 0
    for i in range(n):
        t += i * i
        if t > 1000:
            return t
    return -t


def region_grow(n):
    v = 1
    i = 0
    while i < n:
        v = v * 3
        i += 1
    return v


def region_walrus(xs):
    total = 0
    it = iter(xs)
    while (v := next(it, None)) is not None:
        total += v
    return total


def region_deopt(n):
    s = 0
    i = 0
    while i < n:
        s = s + i
        if i == 5:
            s = str(s)
            return s + "!"
        i += 1
    return s


def region_nan():
    x = float("nan")
    c = 0
    if x:
        c += 1
    if not x:
        c += 10
    return c


def region_cell():
    n = 0

    def inc():
        nonlocal n
        n += 1
        return n
    inc()
    return inc(), n


print([region_acc(20), region_float(9), region_early(50), region_early(3), region_grow(40), region_walrus([1, 2, 3, 4.5]),
       region_deopt(10), region_deopt(3), region_nan(), region_cell()])


# The module body is a typed region too: its loop globals are names of the region, stored back before any call that
# may read or rebind them (peek and bump below), and a loop in it that outgrows a small int keeps CPython's result.
def module_peek():
    return module_total


def module_bump():
    global module_total
    module_total = module_total + 1000


module_total = 0
module_k = 0
module_seen = []
while module_k < 20:
    module_total = module_total + module_k
    if module_k == 10:
        module_seen.append(module_peek())
        module_bump()
    module_k += 1
module_x = 0.5
module_i = 0
while module_i < 5:
    module_x = module_x * 2.0 + module_i
    module_i += 1
module_n = 1
module_j = 0
while module_j < 60:
    module_n = module_n * 3
    module_j += 1
module_p = [3, 1, 2]
module_f = 0
module_q = module_p[0]
while module_q:
    module_a = 0
    module_b = module_q - 1
    while module_a < module_b:
        module_p[module_a], module_p[module_b] = module_p[module_b], module_p[module_a]
        module_a += 1
        module_b -= 1
    module_q = module_q - 1
    module_f += 1
print([module_total, module_k, module_seen, module_x, module_n, module_p, module_f])


# Integers in a typed region are 62 bits wide: a sum past 2^46 stays on machine values and is boxed (a BigInt) only when
# stored back, and a result past 2^62 or 2^63 leaves the region with CPython's exact value.
def wide_sum(n):
    s = 0
    for k in range(n):
        s = s + k * 1000003
    return s


def wide_cross(step, n):
    s = 1
    i = 0
    while i < n:
        s = s + step
        i += 1
    return s


def wide_mul(n):
    p = 1
    i = 0
    while i < n:
        p = p * 7 - i
        i += 1
    return p


def wide_div(n):
    s = -(1 << 61)
    i = 0
    while i < n:
        s = s - (1 << 60)
        i += 1
    return s // 3, s % 1000, s // -1


wide_total = 0
wide_k = 0
while wide_k < 3000:
    wide_total = wide_total + wide_k * 30000000000
    wide_k += 1
print([wide_sum(40000), wide_cross(1 << 60, 5), wide_cross(-(1 << 62), 3), wide_cross((1 << 61) + 5, 9), wide_mul(30),
       wide_div(4), wide_total])


# A tuple assignment of as many targets as items runs without the tuple, in CPython's order: every item first, left to
# right, then every target, left to right (a failing target leaves the later ones unset).
def swap_order():
    log = []
    xs = [1, 2, 3]

    def item(n):
        log.append(("get", n))
        return n * 10

    class Cell:
        def __setitem__(self, k, v):
            log.append(("set", k, v))
            if k == 1:
                raise KeyError(k)
    c = Cell()
    try:
        c[0], c[1], c[2] = item(1), item(2), item(3)
    except KeyError:
        log.append("stopped")
    xs[0], xs[2] = xs[2], xs[0]
    a, (b, c2), [d, e] = 1, (2, 3), (4, 5)
    a, b = b, a
    return log, xs, (a, b, c2, d, e)


print(swap_order())

# escape: a module global no function or class names stays in the region across a generic call
esc_a = 0
esc_b = 0
esc_seen = []
def esc_peek():
    return esc_b
for esc_i in range(5):
    esc_a += esc_i
    esc_b += 2
    esc_seen.append(esc_peek())
    print(esc_a, esc_seen[-1])
