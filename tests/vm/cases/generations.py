# Old objects that take young values across many minor collections: each store must mark its card, or a later
# read finds a freed object (--gc-stress checks each minor collection).
import gc


class Box:
    pass


def gen():
    acc = []
    while True:
        x = yield len(acc)
        acc.append([x, str(x)])


def counter():
    seen = []

    def add(v):
        seen.append(v)
        return len(seen)

    return add


old_list = [None] * 64
old_dict = {}
old_box = Box()
g = gen()
next(g)
add = counter()
last = None
gc.collect()  # all of the above is old now

for i in range(8000):
    young = [i, str(i)]
    old_list[i % 64] = young
    old_dict[i % 97] = (i, young)
    old_box.last = {"i": i}
    setattr(old_box, "a" + str(i % 7), young)
    Box.shared = young
    last = young
    if i % 1000 == 0:
        g.send(i)
        add([i, str(i)])
        old_list.insert(0, ["in", i])
        old_list.pop()

print(sum(v[0] for v in old_list if v[0] != "in"), len(old_list))
print(sum(int(v[1][1]) for v in old_dict.values()))
print(old_box.last, Box.shared, last, [getattr(old_box, "a" + str(k))[1] for k in range(7)])
print(g.send(-1), add(["end"]))
gc.collect()
print(old_list[0], old_dict[0][1], old_box.a0)
