count = 0


class Base:
    def __init__(self):
        global count
        count += 1

    def who(self):
        return __name__
