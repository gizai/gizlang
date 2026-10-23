# A script's loops compile one by one from their headers (OSR): each graph stops where its outermost loop ends, and
# the next loop compiles with its own feedback. Nested loops, while-else and a raise after a loop keep their meaning.
class P:
    def __init__(self, x):
        self.x = x
        self.y = x * 2


pts = []
for i in range(20000):
    pts.append(P(i))
total = 0
for p in pts:
    total += p.x + p.y
words = 0
i = 0
while i < 300:
    j = 0
    while j < 100:
        if j == i % 7:
            break
        words += j
        j += 1
    else:
        words -= 1
    i += 1
s = ""
for i in range(5000):
    s += str(i % 10)
try:
    for i in range(4000):
        if i == 3999:
            raise ValueError("late %d" % i)
except ValueError as e:
    print(e)
print(total, words, len(s), s[-4:])
