# Python ints past 48 bits: arithmetic, division, powers, shifts, bitwise, conversions, hashes and comparisons.
a = 2 ** 100
b = -(3 ** 70) + 12345
print(a, b, a + b, a - b, a * b, -a, abs(b))
print(a // 7, a % 7, b // 7, b % 7, b // -1000000007, b % -1000000007, divmod(a, b), divmod(b, 97))
print(a / 3, b / a, 10 ** 30 / 7, (2 ** 1100) // (2 ** 1000), 2 ** 64 - 1, (2 ** 64) >> 3, -(2 ** 70) >> 5)
print(a & b, a | b, a ^ b, ~a, b & 0xFFFF, (1 << 200) | 1, 7 << 60)
print(pow(3, 200, 10 ** 9 + 7), pow(-7, 123, 1000), pow(2, 0), pow(10, 25), (-2) ** 63, 2 ** -2)
x = 1
for i in range(1, 30):
    x *= i
print(x, len(str(x)), x.bit_length(), hex(x), oct(-x), bin(2 ** 70 + 5))
print(int("123456789012345678901234567890"), int("-0x" + "f" * 20, 16), int(1e30), int(-2.5e20), float(2 ** 80), float(-(3 ** 50)))
print(2 ** 53 + 1 == 2.0 ** 53, 2 ** 53 == 2.0 ** 53, 2 ** 100 > 1e30, -(2 ** 100) < -1e31, 10 ** 20 == 10 ** 20, 2 ** 64 != 2 ** 64 + 1)
print(hash(2 ** 61 - 1), hash(2 ** 61), hash(-(2 ** 70)), hash(10 ** 30), hash(1.5), hash((1, 2)), hash("abc"), hash(frozenset([1, 2])))
print(sorted([10 ** 20, -5, 2 ** 70, 3.5, -(10 ** 25)]), max(2 ** 90, 2 ** 89), min([3 ** 40, 2 ** 64]))
print({2 ** 64: "big", 18446744073709551616: "same"}, 2 ** 64 in {2 ** 64}, (2 ** 64, 1) == (18446744073709551616, 1))
import math
print(math.factorial(30), math.gcd(2 ** 80, 6 ** 40), math.comb(100, 50), math.perm(30, 20), math.lcm(2 ** 40, 3 ** 30))
n = 0
for i in range(100):
    n = n * 31 + i
print(n, n % 1000003, str(n)[:10], repr(-n)[:12])
print(140737488355327 + 1, -140737488355328 - 1, 140737488355328 // -1, -(-140737488355328), 2 ** 47, -(2 ** 47))
print(int(str(7 ** 200)) == 7 ** 200, 12345678901234567890 * 98765432109876543210)
try:
    float(10 ** 400)
except OverflowError as e:
    print("OverflowError:", e)
try:
    (2 ** 64) // 0
except ZeroDivisionError as e:
    print("ZeroDivisionError:", e)
try:
    str(10 ** 5000)
except ValueError as e:
    print("ValueError:", str(e)[:40])

# range with big bounds
big = range(1 << 70, (1 << 70) + 10, 3)
print(len(big), list(big), big[1], big[-1], (1 << 70) + 3 in big, (1 << 70) + 4 in big)
print(next(iter(range(1 << 1000))) == 0, len(range(-(1 << 65), 0, 1 << 63)))
