# Arithmetic dunders of each operator in hot code, compiled to the class's method: -, *, /, //, %, **, @, & | ^ << >>,
# a reflected one, NotImplemented, and a class whose method is replaced later.
class V:
    def __init__(self, x):
        self.x = x

    def __add__(self, o):
        return V(self.x + o.x)

    def __sub__(self, o):
        return V(self.x - o.x)

    def __mul__(self, o):
        return V(self.x * o) if isinstance(o, int) else NotImplemented

    def __rmul__(self, o):
        return V(self.x * o * 10)

    def __truediv__(self, o):
        return V(self.x / o.x)

    def __floordiv__(self, o):
        return V(self.x // o.x)

    def __mod__(self, o):
        return V(self.x % o.x)

    def __pow__(self, o):
        return V(self.x ** o.x)

    def __matmul__(self, o):
        return V(self.x * o.x + 1)

    def __and__(self, o):
        return V(self.x & o.x)

    def __or__(self, o):
        return V(self.x | o.x)

    def __xor__(self, o):
        return V(self.x ^ o.x)

    def __lshift__(self, o):
        return V(self.x << o.x)

    def __rshift__(self, o):
        return V(self.x >> o.x)


def ops(a, b, k):
    return [(a + b).x, (a - b).x, (a * k).x, (k * a).x, (a / b).x, (a // b).x, (a % b).x, (a ** b).x, (a @ b).x,
            (a & b).x, (a | b).x, (a ^ b).x, (a << b).x, (a >> b).x]


total = [0] * 14
for i in range(3000):
    r = ops(V(i + 10), V(i % 3 + 1), i % 4)
    for k in range(14):
        total[k] += r[k]
    if i == 2000:
        V.__sub__ = lambda self, o: V(self.x - 2 * o.x)
print([int(t) for t in total])
