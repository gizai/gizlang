# The random module draws CPython's numbers from a seed (MT19937).
import random

random.seed(1)
print([random.random() for _ in range(5)])
print([random.randrange(10) for _ in range(10)])
print(random.randrange(9223372036854775807))
print(random.randrange(3, 100, 7), random.randrange(100, 3, -7), random.randint(1, 6))
print(random.getrandbits(5), random.getrandbits(40), random.getrandbits(100), random.getrandbits(0))
xs = list(range(10))
random.shuffle(xs)
print(xs)
print(random.choice("abcdef"), random.choice([1, 2, 3]), random.choice(range(50)), random.choice((7, 8)))
print(random.uniform(1.0, 2.0))
print(random.randrange(-10**20, 10**20))
random.seed(12345678901234567890)
print(random.random())
random.seed(0)
print(random.random())
random.seed(-5)
print(random.random())
random.seed(1234)
total = 0
for i in range(10000):
    total += random.randrange(1000)
print(total)
try:
    random.randrange(0)
except ValueError as e:
    print(e)
try:
    random.randrange(5, 5)
except ValueError as e:
    print(e)
try:
    random.choice([])
except IndexError as e:
    print(e)
