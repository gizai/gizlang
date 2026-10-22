# try, except, else, finally, raise, exception classes and messages.
def f(x):
    if x > 2:
        raise ValueError(f"too big: {x}")
    return x


for v in [1, 3]:
    try:
        print("ok", f(v))
    except ValueError as e:
        print("caught", type(e).__name__, e, e.args)
    else:
        print("else", v)
    finally:
        print("finally", v)


def g():
    try:
        return "try"
    finally:
        print("cleanup")


print(g())


class MyError(Exception):
    def __init__(self, code):
        super().__init__(f"code {code}")
        self.code = code


try:
    raise MyError(7)
except Exception as e:
    print(type(e).__name__, e.code, str(e), isinstance(e, MyError), repr(e))
for thunk in [lambda: 1 / 0, lambda: [][1], lambda: {}["k"], lambda: None.x, lambda: int("x"), lambda: undefined_name, lambda: "a" + 1, lambda: 1 % 0]:
    try:
        thunk()
    except Exception as e:
        print(type(e).__name__, e)
try:
    try:
        raise KeyError("inner")
    finally:
        print("inner finally")
except LookupError as e:
    print("outer", repr(e))
try:
    try:
        raise ValueError("a")
    except ValueError as e:
        raise TypeError("b") from e
except TypeError as e:
    print(e, repr(e.__cause__))
try:
    raise
except RuntimeError as e:
    print("bare", e)


def deep(n):
    return 0 if n == 0 else 1 + deep(n - 1)


print(deep(900))
try:
    def r():
        r()
    r()
except RecursionError as e:
    print("recursion", e)
try:
    assert 1 == 2, "nope"
except AssertionError as e:
    print("assert", e)
with_log = []


class Ctx:
    def __enter__(self):
        with_log.append("enter")
        return self

    def __exit__(self, t, v, tb):
        with_log.append(("exit", t.__name__ if t else None))
        return True


with Ctx():
    raise ValueError("swallowed")
with Ctx() as c:
    pass
print(with_log)
print("done")
