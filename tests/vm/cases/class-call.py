# Calls of a class from a hot site: compiled code makes the instance and calls __init__ directly, and still follows a
# changed __init__, a class with its own __new__, keyword and default arguments, and an __init__ that returns a value.
class P:
    def __init__(self, x, y):
        self.x = x
        self.y = y

def make(cls, i):
    return cls(i, i + 1)

total = 0
for i in range(5000):
    p = make(P, i)
    total += p.x + p.y
print(total, type(p).__name__)

def init2(self, x, y):
    self.x = x * 10
    self.y = y
P.__init__ = init2
print(make(P, 3).x)

class Q(P):
    def __new__(cls, x, y):
        o = super().__new__(cls)
        o.tag = "new"
        return o
q = make(Q, 1)
print(q.tag, q.x, q.y)

class D:
    def __init__(self, a, b=7):
        self.s = a + b
def one(i): return D(i)
print(sum(one(i).s for i in range(100)), D(1, b=2).s)

class Bad:
    def __init__(self, x, y):
        if x > 4000:
            return 1
for i in range(5000):
    try:
        make(Bad, i)
    except TypeError as e:
        print("TypeError", e)
        break
