class Counter:
    def __init__(self):
        self.n = 0

    def add(self, k):
        self.n = (self.n + k) % 1000003
        return self.n


def main():
    c = Counter()
    s = 0
    for i in range(30000000):
        s = c.add(i)
    print(s)


main()
