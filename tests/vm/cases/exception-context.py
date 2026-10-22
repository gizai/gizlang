# An exception raised while another is handled keeps it as __context__; `from` sets __cause__ and hides the context.
def implicit():
    try:
        {}["k"]
    except KeyError:
        raise ValueError("bad")


def explicit():
    try:
        {}["k"]
    except KeyError as exc:
        raise ValueError("bad") from exc


def hidden():
    try:
        {}["k"]
    except KeyError:
        raise ValueError("bad") from None


def native():
    try:
        raise TypeError("first")
    except TypeError:
        [][1]


for f in (implicit, explicit, hidden, native):
    try:
        f()
    except Exception as e:
        print(f.__name__, type(e).__name__, type(e.__context__).__name__, type(e.__cause__).__name__,
              e.__suppress_context__)
try:
    raise ValueError("plain")
except ValueError as e:
    print(e.__context__, e.__cause__, e.__suppress_context__)
try:
    try:
        raise KeyError("a")
    except KeyError as a:
        try:
            raise ValueError("b")
        except ValueError as b:
            raise a
except KeyError as e:
    print(type(e.__context__).__name__, e.__context__.__context__)
