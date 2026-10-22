s = 0
for i in range(100000000):
    s = (s + i * 7) % 1000003
print(s)
