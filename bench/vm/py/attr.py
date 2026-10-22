class Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y


def main():
    p = Point(3, 4)
    s = 0
    for i in range(30000000):
        s = (s + p.x * i + p.y) % 1000003
    print(s)


main()
