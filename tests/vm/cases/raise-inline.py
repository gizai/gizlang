# A function with a raise is inlined in compiled code; a late raise there keeps its traceback and its cause.


class Table:
    def __init__(self):
        self.items = [1, 2, 3, None]

    def find(self, i):
        t = self.items[i]
        if t is None:
            raise KeyError("missing %d" % i)
        return t

    def wrapped(self, i):
        try:
            return self.find(i)
        except KeyError as e:
            raise ValueError("wrapped") from e


def run(tab, n, bad):
    total = 0
    for k in range(n):
        total += tab.find(bad if k == n - 1 else k % 3)
    return total


def run2(tab, n):
    total = 0
    for k in range(n):
        total += tab.wrapped(3 if k == n - 1 else k % 3)
    return total


def lines(tb):
    out = []
    while tb is not None:
        out.append((tb.tb_frame.f_code.co_name, tb.tb_lineno))
        tb = tb.tb_next
    return out


tab = Table()
print(run(tab, 3000, 0))
try:
    run(tab, 3000, 3)
except KeyError as e:
    print("KeyError", e, lines(e.__traceback__))
try:
    run2(tab, 3000)
except ValueError as e:
    print("ValueError", e, type(e.__cause__).__name__, e.__cause__, lines(e.__traceback__))


def again(tab):
    try:
        return tab.find(3)
    except KeyError:
        raise


try:
    again(tab)
except KeyError as e:
    print("again", lines(e.__traceback__))
