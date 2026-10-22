# Int ranges: a range's counter is bounded by its count, loop values start bounded by guards on what they hold on
# entry, and a sum or a remainder that stays small needs no checks. Each call below breaks one assumption of the code
# the first call made.
def run(start, stop, step, k):
    s = start
    for i in range(0, stop, step):
        s = (s + i * k) % 1000003
    return s

print(run(0, 300000, 1, 7))
print(run(-5, 300000, 1, 7))
print(run(2 ** 40, 300000, 1, 7))
print(run(0, 900000, 3, 7))
print(run(5, -300000, -1, 7))
print(run(3, 300000, 1, 100000))
print(run(0, 2 ** 46, 2 ** 44, 7))

t = 0
for i in range(200000):
    t = (t + i * 13) % 999983
print(t)

big = 2 ** 45
for i in range(200000):
    big = (big + i) // 3 + big % 7
print(big)

u = 0
for i in range(5, 200005):
    u = (u - i * 11) % 1009
print(u)
