# reversed(range(...)) and ranges with a negative step, hot enough to compile.
def walk(n, step):
    total = 0
    count = 0
    for i in reversed(range(0, n, step)):
        total = total * 3 + i
        count += 1
    for i in range(n, -n, -step):
        total = total * 7 + i
        count += 1
    return total % 1000003, count


def kept(n):
    # The iterator is used after the loop: it stays an iterator.
    r = reversed(range(n))
    first = next(r, None)
    return first, list(r)[:2]


def big():
    return list(reversed(range(10 ** 20, 10 ** 20 + 3)))


out = []
for k in range(3000):
    out.append(walk(k % 13, 1 + k % 4))
print(out[-5:])
print(sum(t for t, c in out), sum(c for t, c in out))
print(kept(5), kept(0))
print(big())
print(list(reversed(range(10, 0, -3))), list(reversed(range(0))))
