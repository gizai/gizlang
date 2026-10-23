# Many instances of a Python subclass of a C type (array.array), made and dropped while C looks attributes up on them
# (copy, pickle's __reduce_ex__) and VM exceptions cross to C: each C object gives its handle back when it is freed.
import array
import copy
import gc


class Tagged(array.array):
    def __init__(self, typecode, values, tag=None):
        self.tag = tag


total = 0
for i in range(1000):
    a = Tagged("b", [i % 100, 1], tag=i)
    b = copy.copy(a)
    total += b[0] + len(a.__reduce_ex__(2)) + (a.tag or 0)
    try:
        getattr(a, "missing")
    except AttributeError:
        total += 1
    if i % 250 == 0:
        gc.collect()
print(total, type(b).__name__, a.tag, list(b))
