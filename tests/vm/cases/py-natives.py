# Hot calls of module functions, int(), min, max, list.append, list.pop and a list subclass run with no native
# call in compiled code: they still raise as the natives do, and follow a module attribute changed after warm-up.
import math

def roots(n):
    t = 0.0
    for i in range(n):
        t += math.sqrt(i) + math.sqrt(i * 0.5)
    return t
print(round(roots(3000), 6))
try:
    math.sqrt(-1)
except ValueError as e:
    print("ValueError", e)
def root(v):
    return math.sqrt(v)
for i in range(3000):
    root(i)
for v in [-4.0, float("nan"), 2 ** 70, True]:
    try:
        print(root(v))
    except (ValueError, TypeError) as e:
        print(type(e).__name__, e)
real = math.sqrt
math.sqrt = lambda v: "fake"
print(root(9))
math.sqrt = real
print(root(9))

class Stack(list):
    pass

def churn(s, n):
    total = 0
    for i in range(n):
        s.append(i)
        s.append(i + 1)
        total += s.pop()
    return total
print(churn([], 3000), churn(Stack(), 3000))
def drain(s):
    out = []
    while True:
        try:
            out.append(s.pop())
        except IndexError as e:
            return len(out), str(e)
for i in range(300):
    r = drain(list(range(10)))
print(r, drain(Stack([1, 2])))

def ints(vs):
    out = 0
    for v in vs:
        out += int(v) + int(3)
    return out
print(ints([1.9, -2.5, 7] * 1000))
for v in ["12", True, 2.0 ** 70, float("inf"), "x"]:
    try:
        print(ints([v]))
    except (ValueError, OverflowError) as e:
        print(type(e).__name__, e)

def front(s, i):
    out = []
    while s:
        out.append(s.pop(0) + s.pop(-1) if len(s) > 1 else s.pop(i))
    return out
for k in range(500):
    r = front(list(range(9)), 0)
print(r, front(Stack([5]), -1))
try:
    front([1], 3)
except IndexError as e:
    print(e)

def stacks(n):
    out = None
    for i in range(n):
        out = Stack()
        out.append(i)
    return out
print(type(stacks(3000)).__name__, stacks(5))
def stack_init(self, *items):
    list.__init__(self, ["init"])
Stack.__init__ = stack_init
print(stacks(5))

def clamp(vs):
    t = 0
    for v in vs:
        t += max(0, min(255, v)) + min(v, v) + max(3, 3)
    return t
print(clamp(list(range(-300, 600)) * 3), clamp([1.5, True]), min(2, 1.0), max(1, 1.0))
