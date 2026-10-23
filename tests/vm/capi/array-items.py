# array.array items read and written in hot loops (compiled code's direct path), and the cases it leaves to CPython.
import array


class Sub(array.array):
    pass


def fill(a, n, v):
    for i in range(n):
        a[i] = v + i % 7
    return a


def total(a, n):
    s = 0
    for i in range(n):
        s += a[i] + a[-1 - i]
    return s


b = fill(array.array('B', [0] * 4000), 4000, 1)
d = fill(array.array('d', [0.0] * 4000), 4000, 0.5)
print(total(b, 4000), total(d, 4000))
print(sum(total(fill(Sub('i', [0] * 300), 300, 3), 300) for _ in range(20)))
# A list at the same sites: they leave the array path.
print(total(fill([0] * 3000, 3000, 2), 3000))
for bad in (300, -1, 2.5):
    try:
        fill(array.array('B', [0] * 10), 3, bad)
    except (OverflowError, TypeError) as e:
        print(type(e).__name__, e)
try:
    b[4000] = 1
except IndexError as e:
    print("IndexError", e)
try:
    print(b[-4001])
except IndexError as e:
    print("IndexError", e)
print(b[:5].tolist(), d[-2:].tolist())
