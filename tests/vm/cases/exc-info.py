# sys.exception() and sys.exc_info() name the exception a handler caught: in the handler, in what it calls, in a nested
# handler, and None again after it. unittest counts failures and errors by them.
import sys
def name():
    e = sys.exception()
    return None if e is None else type(e).__name__
try:
    1 / 0
except ZeroDivisionError:
    print(sys.exc_info()[0].__name__, name())
    try:
        {}["k"]
    except KeyError:
        print(name())
    print(name())
print(name(), sys.exc_info())

