# Ints past 48 bits within 64 (a Zobrist hash, a 64-bit mask), at the edges where a result leaves 64 bits.
h = 0
keys = [(i * 0x9E3779B97F4A7C15) & 0x7FFFFFFFFFFFFFFF for i in range(1, 50)]
for k in keys:
    h ^= k
print(h, h & 0xFFFF, h | 1, hex(h >> 7))
m = 2 ** 63 - 1
print(m + 1, m + m, -m - 2, (-m - 1) - 1, m - (-1), (-m - 1) ^ m, m & -m, -1 ^ m)
print(2 ** 62 + 2 ** 62, 2 ** 47 + 2 ** 47, (2 ** 47) - 1 + 1, -(2 ** 47) - 1)
print(m >> 63, (-m) >> 63, (-m) >> 100, m >> 0, (1 << 62) >> 1)
x = 2 ** 60
x += 2 ** 60
x -= 3
print(x, type(x), True ^ (2 ** 50), (2 ** 50) & True)

class Num:
    def __init__(self, v, scale=1):
        self.v = v * scale
    def __add__(self, o):
        return Num(self.v + (o.v if isinstance(o, Num) else o))
    def __radd__(self, o):
        return Num(o + self.v)
    def __sub__(self, o):
        return NotImplemented
    def __rsub__(self, o):
        return Num(o - self.v)
    def __iadd__(self, o):
        self.v += 100 * o
        return self
    def __truediv__(self, o):
        return Num(self.v / o)
    def __repr__(self):
        return f"Num({self.v})"

a = Num(2)
print(a + Num(3), 1 + a, a + 1, 10 - a, a / 4, Num(2, 3), Num(v=1, scale=5))
a += 2
print(a)
try:
    a - 1
except TypeError as e:
    print("TypeError", e)

def f(a, b=2, c=3):
    return a + b * 10 + c * 100
print(f(1), f(1, 5), f(1, 5, 7), f(1, c=9))
try:
    f()
except TypeError as e:
    print("TypeError", e)
# bool & | ^ keep a bool; with an int they give an int.
b = True
for _ in range(3):
    print(b & b, b | False, b ^ b, b & 1, False | 0)
