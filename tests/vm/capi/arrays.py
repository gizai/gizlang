import array

a = array.array('B', [0] * 6)
a[2] = 255
a[-1] = 7
print(a[2], a[-1], len(a), list(a), sum(a))
print(a)
print(a[1:4], a[::2].tolist())
for code in "bBhHiI":
    try:
        array.array(code, [1 << 40])
    except OverflowError as e:
        print(code, "OverflowError", e)
    try:
        array.array(code, [-(1 << 40)])
    except OverflowError as e:
        print(code, "OverflowError", e)
try:
    a[0] = 256
except OverflowError as e:
    print("OverflowError", e)
for code, v in (("b", 200), ("b", -200), ("H", 70000), ("H", -1), ("I", 1 << 33), ("L", -1), ("q", -5)):
    try:
        print(array.array(code, [v]))
    except OverflowError as e:
        print(code, v, "OverflowError", e)
try:
    a[0] = 1.5
except TypeError as e:
    print("TypeError", e)
try:
    a[9] = 1
except IndexError as e:
    print("IndexError", e)
try:
    print(a[9])
except IndexError as e:
    print("IndexError", e)
try:
    array.array('z')
except ValueError as e:
    print("ValueError", e)
d = array.array('d', [1, 2.5])
d.append(3)
d.extend([4, 5])
print(d, len(d))
f = array.array('f', [0.1, 1.5])
print(f[0], f[1])
e = array.array('i')
print(e, len(e))
b = array.array('h', range(5))
b[1:3] = array.array('h', [9, 9, 9])
print(b)
total = 0
for i in range(10000):
    a[i % 6] = i & 255
    total += a[(i + 3) % 6]
print(total)
for code, vals in (("b", [-128, 127]), ("h", [-32768, 32767]), ("H", [65535]), ("i", [-2**31, 2**31 - 1]),
                   ("I", [2**32 - 1]), ("l", [-2**40]), ("q", [2**62]), ("Q", [2**63]), ("f", [0.5, 3]),
                   ("d", [-1e300, 2])):
    x = array.array(code, [0] * len(vals))
    for j, v in enumerate(vals):
        x[j] = v
    print(code, [x[j] for j in range(len(vals))], x.tolist() == [x[-len(vals) + j] for j in range(len(vals))])


class Sub(array.array):
    pass


s = Sub('i', [1, 2, 3])
s[0] = -9
s.append(4)
s[3] += 1
print(s[0], s[3], len(s), s)
w = array.array('i', [1, 2, 3])
it = iter(w)
print(next(it), type(it).__name__)
w.append(4)
print(list(it), list(it), sum(w))
w.append(5)
print(list(it))
it = iter(w)
next(it)
f, args, index = it.__reduce__()
print(f is iter, args[0] is w, index, list(iter(array.array('w', 'hi'))), list(array.array('Q', [2**63])))
