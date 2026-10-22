# Closures, nonlocal and global, lambdas, defaults, *args and **kwargs, keyword arguments.
def make_counter():
    c = 0

    def inc():
        nonlocal c
        c += 1
        return c
    return inc


c1 = make_counter()
c1()
print(c1(), make_counter()())
fns = [lambda i=i: i for i in range(3)]
late = [lambda: i for i in range(3)]
print([f() for f in fns], [f() for f in late])
total = 0


def add_global(n):
    global total
    total += n


add_global(5)
add_global(6)
print(total)


def f(a, b=2, *args, c=3, **kw):
    return (a, b, args, c, sorted(kw.items()))


print(f(1), f(1, 5, 6, 7), f(1, c=9, z=1), f(*[1, 2, 3], **{"c": 4, "q": 5}), f(b=1, a=0))


def adder(a):
    return lambda b: lambda c: a + b + c


print(adder(1)(2)(3), (lambda *a, **k: (a, k))(1, x=2))


def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)


print(fib(20))


def deco(fn):
    def wrapper(*a, **k):
        return ("wrapped", fn(*a, **k))
    return wrapper


@deco
def greet(name, greeting="hi"):
    return f"{greeting} {name}"


print(greet("bob"), greet("amy", greeting="yo"), greet.__name__)


def outer():
    x = "outer"

    def inner():
        return x
    x = "changed"
    return inner()


print(outer(), sorted([3, 1, 2], key=lambda v: -v), list(map(lambda p: p[0] * p[1], [(1, 2), (3, 4)])))
memo = {}


def mfib(n):
    if n in memo:
        return memo[n]
    r = n if n < 2 else mfib(n - 1) + mfib(n - 2)
    memo[n] = r
    return r


print(mfib(90))
print("done")
