# len() and range() in hot loops, where compiled code calls them without the native call.
class Box:
    def __init__(self, n):
        self.n = n
    def __len__(self):
        return self.n

def lengths(items):
    total = 0
    for k in range(3000):
        total += len(items[k % len(items)])
    return total

print(lengths([[1, 2], (3,), "abcd", {1: 2}, {5, 6, 7}, range(9), Box(4)]))

def ranges(n):
    total = 0
    for k in range(n):
        for i in range(k % 7):
            total += i
        for i in range(2, k % 5):
            total += i
        for i in range(k % 9, 0, -2):
            total -= i
    return total

print(ranges(5000))

def bad(values):
    out = []
    for v in values:
        try:
            out.append(len(range(v)))
        except TypeError as e:
            out.append(str(e))
    return out

print(bad([3] * 2000 + [2.5, None, "x", 4])[-5:])

def steps(n):
    out = 0
    for k in range(n):
        try:
            out += len(range(0, 10, k % 4))
        except ValueError as e:
            out += 1000
    return out

print(steps(4000))

def nolen(n):
    seen = 0
    text = ""
    for k in range(n):
        try:
            len(k)
        except TypeError as e:
            seen += 1
            text = str(e)
    return seen, text

print(nolen(3000))
