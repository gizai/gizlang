class Special(list):
    def __add__(self, other):
        return ["added"]
    def __mul__(self, n):
        return ["multiplied"]
    def __rmul__(self, n):
        return ["reflected"]

def once(x):
    return x + [9], x * 3, 3 * x

for i in range(500):
    out = once(Special([1, 2]))
print(out)
print([1, 2] + [3], [1, 2] * 3)
