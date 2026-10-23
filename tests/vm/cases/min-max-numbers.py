# min and max of two arguments at a compiled site: ints, floats, both mixed (the argument itself comes back), ties,
# NaN, and values that are not numbers.
nan = float("nan")
pairs = [(1, 2), (2, 1), (1, 1.0), (1.0, 1), (2.5, -3), (-0.0, 0.0), (0.0, -0.0), (nan, 1.0), (1.0, nan), (3, nan),
         ("a", "b"), ((1, 2), (1, 3)), (True, 2), (1 << 50, 1 << 49)]
r = None
for _ in range(2000):
    r = [(min(a, b), max(a, b)) for a, b in pairs]
for (a, b), (lo, hi) in zip(pairs, r):
    print(repr(a), repr(b), repr(lo), type(lo).__name__, repr(hi), type(hi).__name__)
def clamp(v):
    return max(0, min(255, int(v * 255)))
print([clamp(v) for v in (-1.0, 0.0, 0.5, 1.0, 2.0)])
try:
    min(1, "x")
except TypeError as e:
    print("TypeError", e)
