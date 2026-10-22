# Sets: CPython's table order (PYTHONHASHSEED=0 for str), pops, the operators and methods, frozenset, in-place ops.
s = set()
for i in range(40):
    s.add(i * 7 % 23 - 11)
print(s, len(s))
s.discard(3)
s.remove(-11)
for i in range(5):
    s.add(i * 64)
print(s)
print([s.pop() for _ in range(6)], s)
words = {"apple", "banana", "cherry", "date", "elderberry", "fig", "grape"}
print(words)
print({"é", "ü", "日本", "x"}, {(1, 2), (2, 1), (0, 0), ("a", 1)}, {1.5, 2.25, -0.5, 1e100, 3.0})
a = {1, 2, 3, 4, 5, 100, 1000}
b = {4, 5, 6, 7, 1000, 2000}
print(a | b, a & b, a - b, b - a, a ^ b)
print(a.union([9, 8], (7,)), a.intersection(b, {5, 1000}), a.difference([1, 2], {3}), a.symmetric_difference([1, 50]))
print(a <= b, {4, 5} < b, b >= {6}, b > b, a == {5, 4, 3, 2, 1, 100, 1000}, a != b)
print(a.issubset(range(2000)), a.issuperset([1, 2]), a.isdisjoint([7, 8]), a.isdisjoint(b))
c = set(a)
c |= {77, 78}
c &= {1, 2, 77, 1000, 5000}
print(c)
c ^= {2, 3}
c -= {1}
print(c)
alias = c
c |= {9}
print(alias is c, alias)
d = set(range(50))
d.difference_update(range(0, 50, 3))
d.intersection_update(range(10, 40))
d.symmetric_difference_update({11, 12, 99})
print(d)
d.update({1: "x", 2: "y"}, "ab")
print(len(d), 1 in d, "a" in d, 13 in d)
f = frozenset([3, 1, 2])
print(f, frozenset(), frozenset(f) is f, {f, frozenset([1, 2, 3])}, f | {9}, {9} | f, hash(f) == hash(frozenset({1, 2, 3})))
print({frozenset([1]): "one"}[frozenset([1])], {1, 2} in {frozenset([1, 2])})
print(hash(1), hash(-1), hash(True), hash(None) == hash(None), hash((1, 2)) == hash((1, 2)), hash(1.0), hash(-2.0))
class MySet(set):
    pass
m = MySet([3, 1])
print(m, MySet(), type(m | {2}).__name__, sorted(m))
big = set()
for i in range(1000):
    big.add(i * i % 9973)
for i in range(0, 1000, 2):
    big.discard(i * i % 9973)
print(len(big), sum(big), list(big)[:10])
e = {1, 2, 3}
try:
    for x in e:
        e.add(x + 10)
except RuntimeError as err:
    print("RuntimeError:", err)
try:
    set().pop()
except KeyError as err:
    print("KeyError:", err)
try:
    {[1]}
except TypeError as err:
    print("TypeError:", err)
nums = [5, 3, 5, 1, 3, 9]
print(sorted(set(nums)), {x for x in nums if x > 2}, set("mississippi") == {"m", "i", "s", "p"})
l = [1, 2]
l *= 3
print(l)
dd = {"a": 1}
dd |= {"b": 2}
dd |= [("c", 3)]
print(dd)
