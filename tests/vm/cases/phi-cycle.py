# A loop that rotates many ints and swaps two floats: its header phis form cycles, some in stack slots (vm/gen.giz phiMoves).
def rotate(n):
    a, b, c, d, e, f, g, h, i, j, k, l = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
    x, y = 0.5, 1.5
    for _ in range(n):
        a, b, c, d, e, f, g, h, i, j, k, l = b, c, d, e, f, g, h, i, j, k, l, a
        x, y = y, x
    return [a, b, c, d, e, f, g, h, i, j, k, l], x, y


for n in (5, 1000, 1001, 100003):
    print(n, rotate(n))
