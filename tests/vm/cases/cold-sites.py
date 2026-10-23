# An attribute access compiled before it ran exits once; the next compile embeds it.
class P:
    def __init__(self, x, y):
        self.x = x
        self.y = y

for r in range(3):
    pts = []
    for i in range(20000):
        pts.append(P(i, i * 2))
    s = 0
    for p in pts:
        s += p.x + p.y
    print(s)
