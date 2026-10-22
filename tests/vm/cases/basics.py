# Numbers, strings, lists, tuples, dicts and sets, and print's formats.
print(1 + 2, 7 / 2, 7 // 2, -7 // 2, 7 % 3, -7 % 3, 2 ** 10, 0.1 + 0.2, 1e16, 1e-5, 1 / 3, 10 / 5, -0.0)
print(10 >> 1, 5 & 3, 5 | 3, 5 ^ 3, ~5, 1 << 40, abs(-4), divmod(17, 5), divmod(-17, 5), round(2.5), round(3.5), round(2.675, 2))
print(True + 1, True and 0, None or "x", not [], 3 if [] else 4, 1 < 2 < 3, 1 < 2 > 3, 0 == False, 1.0 == 1)
print(type(1), type(1.0), type("s"), type([]), type(()), type({}), type(None), type(True), type(len))
s = "héllo wörld"
print(len(s), s.upper(), s.find("w"), s[1:4], s[::-1], s.split(), s[0], s[-1], s.replace("l", "L", 2), s.count("l"))
print("a,b,,c".split(","), " x ".strip() + "|", "-".join(["a", "b"]), "ab" * 3, "Title case".title(), "x".center(5, "*"))
print(f"{3.14159:.2f} {255:x} {255:#o} {'hi':>5}|{'hi':<5}|{'hi':^6}| {1234567:,} {0.5:.1%} {42:08.3f} {7:+d}")
print("%s and %d and %.3f and %r and %5s|%-5s|" % ("str", 42, 3.14159, "q", "r", "l"), "%x" % 255, "%%")
print("{} {} {name}".format(1, "two", name="three"), "{0}{1}{0}".format("a", "b"), "{:>4}|".format(7))
print(str(12), int("42"), int("ff", 16), int(3.9), int(-3.9), float("2.5"), float(3), str(1.0), repr("a'b"), repr('a"b'))
a = [3, 1, 2]
a.append(4)
a.extend([5, 6])
a.insert(0, 0)
print(a, len(a), a.pop(), a.pop(0), sorted(a), sorted(a, reverse=True), a.index(2), 2 in a, a[1:3], a[-2:], a[::2])
a.sort()
a.reverse()
print(a, a + [9], a * 2, [x * x for x in range(6) if x % 2], list(range(10, 0, -3)), list(reversed([1, 2, 3])))
t = (1, "two", 3.0)
x, y, z = t
first, *mid, last = [1, 2, 3, 4, 5]
print(t, x, y, z, first, mid, last, t[1:], (1,), (), t.index("two"), t.count(1), len(t))
d = {"a": 1, "b": 2}
d["c"] = 3
del d["a"]
print(d, d.get("a"), d.get("a", 0), list(d.keys()), list(d.values()), list(d.items()), "b" in d, len(d))
print({k: v * 2 for k, v in d.items()}, dict(zip("xyz", [1, 2, 3])), dict(a=1, b=2), d.pop("b"), d, d.setdefault("q", []))
st = {3, 1, 2, 3}
st.add(4)
st.discard(1)
print(st, len(st), 2 in st, st | {9}, st & {2, 3}, st - {2}, {x % 3 for x in range(10)}, set(), frozenset([1]))
print(list(enumerate("ab")), list(zip([1, 2], "xy")), list(map(str, [1, 2])), list(filter(None, [0, 1, 2])), sum([1, 2, 3]), min("bca"), max([1, 5, 3]))
print(any([0, 1]), all([1, 0]), isinstance(1, int), isinstance(True, int), isinstance("s", (int, str)), callable(len), hash(1) == hash(1.0))
print(chr(65), ord("A"), hex(255), oct(8), bin(5), [1, 2] == [1, 2], (1, 2) < (1, 3), "abc" < "abd", None is None)
out = []
for i in range(3):
    for j in range(3):
        if j == 1:
            continue
        if i == 2:
            break
        out.append((i, j))
    else:
        out.append("no break")
n = 0
while n < 3:
    n += 1
else:
    out.append("while done")
print(out, n)
print([[1, 2], [3, [4, [5]]]], {"k": [1, {"n": None}]}, [None, True, False, 1.5, "s", 's"q', "s'q"])
g = (x * 2 for x in range(3))
print(list(g), sum(x for x in range(5)), sorted("bca"), sorted([(2, "b"), (1, "a")]), sorted(["bb", "a", "ccc"], key=len))
print(1e300 * 1e10, -1e300 * 1e10, float("nan"), 2 ** 0.5, 10 ** -2, 3 * 1.1, 1.1 + 2.2, 100.0, 1e22, 123456789012.0)
print("done")
print(list(reversed(range(10, 0, -3))), list(reversed(range(0))), list(reversed(range(1, 10, 4))), sum(i * j for j in range(3) for i in reversed(range(100))))
