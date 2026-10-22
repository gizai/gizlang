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
