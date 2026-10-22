"""The VM's own accelerators and paths: _json, _abc, await in a hot loop, getattr defaults, namespace packages."""
import abc
import json
import sys

print(__doc__.split(":")[0])

# json through the VM's _json: the encoder's options and scanstring.
data = {"b": [1, 2.5, None, True, False], "a": "xé\U0001f600\n\"", 3: "int key", 1.5: "float", None: "none"}
print(json.dumps(data))
print(json.dumps(data, ensure_ascii=False))
print(json.dumps({"z": 1, "a": [1, {"q": ()}], "m": {}}, sort_keys=True, indent=2))
print(json.dumps([1, [2, [3, []]]], indent="\t", separators=(",", ": ")))
print(json.dumps({"k": float("inf"), "n": float("nan")}))
try:
    json.dumps([float("nan")], allow_nan=False)
except ValueError as e:
    print("ValueError", e)
try:
    json.dumps({(1, 2): 3})
except TypeError as e:
    print("TypeError", e)
print(json.dumps({(1, 2): 3, "ok": 1}, skipkeys=True))
circular = []
circular.append(circular)
try:
    json.dumps(circular)
except ValueError as e:
    print("ValueError", e)
print(json.dumps({"set": {1}}, default=sorted))
print(json.loads('{"a": "\\u00e9\\ud83d\\ude00\\n\\t\\"\\/", "b": [1, 2.5, null, true]}'))
for bad in ['"abc', '"a\\x"', '"\\u12G4"', '"a\x01b"']:
    try:
        json.loads(bad)
    except json.JSONDecodeError as e:
        print("JSONDecodeError", e.msg, e.pos)
print(json.loads('"a\x01b"', strict=False) == "a\x01b")

# abc through the VM's _abc.
class Base(abc.ABC):
    @abc.abstractmethod
    def run(self): ...

class Impl(Base):
    def run(self):
        return 1

class Other:
    pass

Base.register(Other)
print(sorted(Base.__abstractmethods__), isinstance(Impl(), Base), isinstance(Other(), Base), issubclass(int, Base))
try:
    Base()
except TypeError as e:
    print("TypeError", str(e).split(" with")[0])

# await of coroutines that end at once, in a compiled loop: the native stack stays put.
async def one(i):
    return i

async def many():
    total = 0
    for i in range(300):
        total += await one(i)
    return total

def native_depth():
    n = 0
    def down(k):
        nonlocal n
        n = k
        sorted([1, 2], key=lambda x: down(k + 1))
    try:
        down(0)
    except RecursionError:
        pass
    return n

before = native_depth()
try:
    many().send(None)
except StopIteration as e:
    print(e.value)
# The awaits leave the native stack as it was (a stress exit changes the depth a little; a leak halves it).
print(native_depth() >= before // 2)

# getattr with a default and hasattr make no error, and still run __getattr__.
class Lazy:
    def __getattr__(self, name):
        if name == "dynamic":
            return 7
        raise AttributeError(name)

lazy = Lazy()
print(getattr(lazy, "dynamic", 0), getattr(lazy, "missing", 0), hasattr(lazy, "dynamic"), hasattr(lazy, "missing"))
print(getattr({}, "nothing", "d"), hasattr([], "append"), hasattr(1, "nope"), {}.__class__.__name__)

# A namespace package: a folder without __init__.py. (CPython -I leaves the script folder out of sys.path.)
import os
here = os.path.dirname(os.path.abspath(__file__))
if all(os.path.abspath(p or ".") != here for p in sys.path):
    sys.path.insert(0, here)
import nspkg.part
print(nspkg.part.VALUE, nspkg.__file__, len(list(nspkg.__path__)), nspkg.part.__doc__)


# isinstance, getattr, hasattr and dict.get, which compiled code calls without a native call.
class Probe:
    x = 1

    @property
    def bad(self):
        raise ValueError("bad")


def probe(o, d):
    n = 0
    for i in range(300):
        n += isinstance(o, (int, Probe)) + hasattr(o, "x") + getattr(o, "y", 2) + d.get("k", 0) + d.get("z", 5)
        n += d.get("q") is None
    return n


def strict(o):
    for i in range(300):
        try:
            getattr(o, "y")
        except AttributeError as e:
            r = str(e)
        try:
            hasattr(o, "bad")
        except ValueError as e:
            r = r + " / " + str(e)
    return r


print(probe(Probe(), {"k": 3}), strict(Probe()))
