# Generators: functions with yield, yield from, send, throw, close, and generator expressions.
def count(n):
    i = 0
    while i < n:
        yield i
        i += 1
    return "done"

print(list(count(5)))
g = count(2)
print(next(g), next(g))
try:
    next(g)
except StopIteration as e:
    print("stop", e.value)
print(next(g, "default"))


def echo():
    got = yield "start"
    while True:
        got = yield got * 2

e = echo()
print(e.send(None), e.send(3), e.send(10))


def inner():
    yield 1
    yield 2
    return "inner-done"

def outer():
    r = yield from inner()
    print("inner returned", r)
    yield 3

print(list(outer()))

def chain(*its):
    for it in its:
        yield from it

print(list(chain([1, 2], (3, 4), range(5, 7))))


def guarded():
    try:
        yield 1
        yield 2
    except ValueError as e:
        print("caught", e)
        yield 99
    finally:
        print("cleanup")

g = guarded()
print(next(g))
print(g.throw(ValueError("boom")))
g.close()
print("closed")

def closable():
    try:
        yield 1
    except GeneratorExit:
        print("exit seen")
        raise

g = closable()
next(g)
g.close()
g.close()


def kept():
    x = 1
    try:
        x = yield 5
    except KeyError:
        print("x is still", x)
        yield x

g = kept()
print(next(g), g.throw(KeyError("k")))


# Generator expressions run lazily.
def noisy(xs):
    for x in xs:
        print("produce", x)
        yield x

ge = (x * 10 for x in noisy([1, 2, 3]))
print("made")
print(next(ge))
print(list(ge))
print(next((i for i in range(10**12) if i * i > 50)))

# Consumers take all of a generator expression.
print(sum(x * x for x in range(10)))
print(sorted((x % 3, x) for x in range(6)))
print(tuple(i for i in range(4) if i % 2))
print(",".join(str(i) for i in range(5)))
print(max(len(w) for w in ["a", "abc", "ab"]), min(x for x in [3, 1, 2]))
print(dict((i, i * i) for i in range(3)))
print(sorted(set(x % 4 for x in range(10))))
print(any(x > 2 for x in [1, 2, 3, 4]), all(x > 0 for x in [1, 2]))

def shadow():
    sum = lambda it: type(it).__name__
    return sum(x for x in range(3))

print(shadow())

k = 1
ge = (x + k for x in range(3))
k = 100
print(list(ge))
print(list(list(y for y in range(x)) for x in range(4)))
fs = list(lambda: x for x in range(3))
print([f() for f in fs])
pairs = ((a, b) for a in range(3) for b in range(a))
print(list(pairs))


def once():
    yield 1

g = once()
print(type(g).__name__, iter(g) is g)
for v in g:
    print("v", v)
print(list(g))

def squares(n):
    for i in range(n):
        yield i * i

print(sum(squares(100000)))

def tree(n):
    if n > 0:
        yield from tree(n - 1)
        yield n
        yield from tree(n - 1)

print(list(tree(3)))

def early():
    try:
        yield 1
        return 5
    finally:
        print("finally early")

g = early()
print(next(g))
try:
    next(g)
except StopIteration as e:
    print("value", e.value)

try:
    once().send(5)
except TypeError as e:
    print("TypeError", e)

def selfref():
    yield next(me)

me = selfref()
try:
    next(me)
except ValueError as e:
    print("ValueError", e)


class Box:
    def __init__(self, items):
        self.items = items

    def __iter__(self):
        for item in self.items:
            yield item * 2

print(list(Box([1, 2, 3])), [x for x in Box([4])])
