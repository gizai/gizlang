# One operator site whose left operand is an instance of two classes calls each class's own method; a third class, a
# number, NotImplemented and a class whose method changes later still give Python's answers. isinstance of an exact
# class, a base class, a tuple and a non-object is right at a site the JIT compiled.
class V:
    def __init__(self, x): self.x = x
    def __sub__(self, o): return V(self.x - o.x)
    def __repr__(self): return f"V({self.x})"
class P:
    def __init__(self, x): self.x = x
    def __sub__(self, o): return V(self.x - o.x) if isinstance(o, P) else P(self.x - o.x)
    def __repr__(self): return f"P({self.x})"
class Q(V):
    pass
class N:
    def __sub__(self, o): return NotImplemented
    def __rsub__(self, o): return "rsub"
def sub(a, b): return a - b
out = []
for i in range(2000):
    out.append(sub(V(i), V(1)))
    out.append(sub(P(i), V(2)))
    out.append(sub(P(i), P(3)))
print(out[-3:], len(out))
print(sub(Q(5), V(1)), sub(7, 2), sub(2.5, 1), sub(N(), 1) if False else sub(3, N()))
V.__sub__ = lambda self, o: "changed"
print(sub(V(1), V(2)), sub(P(4), V(1)))
def kinds(v):
    return (isinstance(v, V), isinstance(v, P), isinstance(v, (int, P)), isinstance(v, object))
r = None
for i in range(3000):
    r = kinds(V(i)) + kinds(P(i)) + kinds(Q(i))
print(r, kinds(3), kinds(None), kinds("s"))
