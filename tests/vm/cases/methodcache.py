class A:
    def m(self): return "A"
class B(A): pass
b = B(); out = [b.m()]
A.m = lambda self: "A2"; out.append(b.m())
B.m = lambda self: "B"; out.append(b.m())
del B.m; out.append(b.m())
b.m = lambda: "own"; out.append(b.m())
del b.m; out.append(b.m())
class M(type):
    def hello(cls): return "meta " + cls.__name__
class C(metaclass=M):
    def greet(self): return "inst"
out += [C.hello(), C().greet(), A.m(b), [1].copy(), "a,b".split(",")]
setattr(A, "m", lambda self: "A3"); out.append(b.m())
print(out)
