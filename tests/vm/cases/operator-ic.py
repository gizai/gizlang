# Operator sites on class instances stay right as compiled code caches the method: NotImplemented falls through to the
# right operand's method, a changed method takes effect, and mixed classes at one site work.
class V:
    def __init__(self, x): self.x = x
    def __add__(self, o):
        if isinstance(o, V): return V(self.x + o.x)
        return NotImplemented
    def __mul__(self, k): return V(self.x * k)

class W:
    def __init__(self, x): self.x = x
    def __radd__(self, o): return W(o.x * 1000 + self.x)
    def __add__(self, o): return W(self.x - o.x)

def add(a, b): return a + b
def mul(a, k): return a * k

total = 0
for i in range(3000):
    total += add(V(i), V(1)).x + mul(V(i), 2).x
print(total)
print(add(V(2), W(3)).x, add(W(5), V(1)).x)
V.__add__ = lambda self, o: V(self.x * 10 + o.x)
print(add(V(4), V(2)).x)
try:
    add(object(), 3)
except TypeError as e:
    print("TypeError", e)
