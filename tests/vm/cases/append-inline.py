# Compiled appends store in place while the list has room and grow it through the runtime when full.
def build(n):
    out = []
    for i in range(n):
        out.append(i * 2)
    return out
s = 0
for r in range(300):
    a = build(1000 + r)
    s += len(a) + a[-1]
print(s)
sq = [x * x for x in range(20000) if x % 3 == 0]
print(len(sq), sq[-1], sum(sq))
class L(list):
    pass
l = L()
for i in range(5000):
    l.append(i)
print(len(l), l[-1])
