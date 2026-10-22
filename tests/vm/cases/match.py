# The match statement: literal, capture, wildcard, value, sequence, mapping, class, or and as patterns, guards.
import sys

class Point:
    __match_args__ = ("x", "y")
    def __init__(self, x, y):
        self.x = x
        self.y = y

class Color:
    RED = 1
    GREEN = 2

def describe(v):
    match v:
        case 0:
            return "zero"
        case 1 | 2 | 3:
            return "small"
        case "hi" | "hello" as greeting:
            return f"greeting {greeting}"
        case None:
            return "none"
        case True:
            return "true"
        case Color.GREEN:
            return "never"
        case [x, y]:
            return f"pair {x} {y}"
        case [first, *rest] if len(rest) > 2:
            return f"long {first} {rest}"
        case (a, b, *_):
            return f"seq {a} {b}"
        case {"type": "point", "x": px, **others}:
            return f"map {px} {others}"
        case {"k": [1, inner]}:
            return f"nested {inner}"
        case Point(0, 0):
            return "origin"
        case Point(x=0, y=yy):
            return f"on y {yy}"
        case Point(xx, yy) if xx == yy:
            return f"diagonal {xx}"
        case Point():
            return "point"
        case int(n) if n < 0:
            return f"negative {n}"
        case str() as s:
            return f"str {s}"
        case float(f):
            return f"float {f}"
        case _:
            return "other"

for v in [0, 2, "hi", None, True, [1, 2], [1, 2, 3, 4], (5, 6, 7), {"type": "point", "x": 3, "z": 9},
          {"k": [1, 8]}, Point(0, 0), Point(0, 5), Point(4, 4), Point(1, 2), -7, "text", 1.5, {1}, b"x"]:
    print(describe(v))

match = 5
case = [1]
print(match, case)
match (1, 2):
    case (x, y):
        print("tuple", x, y)

def outer():
    return inner()

def inner():
    f = sys._getframe(1)
    return f.f_code.co_name, sys._getframe().f_code.co_name, sys._getframemodulename(0), f.f_back.f_code.co_name

print(outer())
print(sys._getframe().f_globals["__name__"])

import _weakref
class Thing:
    pass
t = Thing()
r = _weakref.ref(t)
print(r() is t, r == _weakref.ref(t), hash(r) == hash(t), type(r).__name__)
import gc
print(gc.collect(), gc.isenabled())
