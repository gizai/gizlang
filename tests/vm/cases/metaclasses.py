# Class creation: metaclasses, __prepare__, __mro_entries__, __class_getitem__, generic aliases, unions,
# annotations and the introspection attributes of functions and classes.
import sys


class Recorder(type):
    log = []

    @classmethod
    def __prepare__(mcs, name, bases, **kw):
        Recorder.log.append(("prepare", name, sorted(kw)))
        return {"order": []}

    def __new__(mcs, name, bases, ns, **kw):
        Recorder.log.append(("new", name, [k for k in ns if not k.startswith("__")]))
        return super().__new__(mcs, name, bases, ns)

    def __call__(cls, *args, **kw):
        Recorder.log.append(("call", cls.__name__, args))
        return super().__call__(*args, **kw)

    @property
    def tag(cls):
        return "tag of " + cls.__name__


class Base(metaclass=Recorder, flag=1):
    x = 1

    def __init_subclass__(cls, **kw):
        Recorder.log.append(("init_subclass", cls.__name__, sorted(kw)))


class Child(Base, extra=2):
    def __init__(self, v):
        self.v = v


c = Child(5)
for entry in Recorder.log:
    print(entry)
print(type(Child) is Recorder, isinstance(Child, Recorder), isinstance(Child, type))
print(Child.tag, c.v, Child.x)


class Sized(type):
    def __instancecheck__(cls, obj):
        return hasattr(obj, "__len__")

    def __subclasscheck__(cls, sub):
        return hasattr(sub, "__len__")


class HasLen(metaclass=Sized):
    pass


print(isinstance([], HasLen), isinstance(3, HasLen), issubclass(dict, HasLen), issubclass(int, HasLen))


class Ordered(dict):
    def __init__(self):
        super().__init__()
        self.names = []

    def __setitem__(self, k, v):
        if not k.startswith("__"):
            self.names.append(k)
        super().__setitem__(k, v)


class OrderedMeta(type):
    @classmethod
    def __prepare__(mcs, name, bases):
        return Ordered()

    def __new__(mcs, name, bases, ns):
        cls = super().__new__(mcs, name, bases, dict(ns))
        cls.names = ns.names
        return cls


class Fields(metaclass=OrderedMeta):
    b = 1
    a = 2

    def m(self):
        return self.a + self.b


print(Fields.names, Fields().m())


class Alias:
    def __init__(self, target):
        self.target = target

    def __mro_entries__(self, bases):
        return (self.target,)


class FromAlias(Alias(dict)):
    pass


print(FromAlias.__bases__ == (dict,), FromAlias.__orig_bases__[0].target is dict, issubclass(FromAlias, dict))


class Box:
    def __class_getitem__(cls, item):
        return ("Box", item)


print(Box[int], Box[int, str])
g = list[int]
print(g, g.__origin__ is list, g.__args__, type(g).__name__, dict[str, list[int]])
print(g([1, 2]), list[int] == list[int], list[int] == list[str])
u = int | str
print(u, u.__args__, int | None, type(u).__name__, (int | str) == (str | int), int | int)
print(isinstance(3, int | str), isinstance(3.5, int | str), isinstance(None, int | None))
print(isinstance("a", (int, (float, str))), issubclass(bool, int | float))


class Annotated:
    a: int
    b: str = "x"

    def method(self, p: int, q: "list[str]" = None) -> bool:
        return True


print(Annotated.__annotations__, Annotated.b, "a" in Annotated.__dict__)
print(Annotated.method.__annotations__)


def plain(a, b=2, *args, c, **kw):
    yield a


print(plain.__annotations__, plain.__defaults__, plain.__module__, plain.__qualname__, Annotated.method.__qualname__)
code = plain.__code__
print(code.co_name, code.co_argcount, code.co_kwonlyargcount, code.co_flags & 0x2C)


async def coro():
    pass


print(coro.__code__.co_flags & 0x80, plain.__code__.co_flags & 0x20)


def outer():
    v = 10

    def inner():
        nonlocal v

    class Local:
        pass

    return inner, Local


inner, Local = outer()
print(inner.__qualname__, Local.__qualname__, Local.__module__, Annotated.__module__)
print([cell.cell_contents for cell in inner.__closure__], plain.__closure__)
print(type(type.__dict__).__name__ in ("dict", "mappingproxy"), Annotated.__doc__)


class Documented:
    """The doc."""


print(Documented.__doc__, Documented.__name__, Documented.__qualname__)
ns = type(sys.implementation)(a=1, b="two")
print(ns, ns.a, ns == type(sys.implementation)(a=1, b="two"))
try:
    raise ValueError("v")
except ValueError as e:
    print(type(e.__traceback__).__name__, e.__traceback__.tb_next, e.__cause__)
print(object.__repr__(c).startswith("<__main__.Child object"), str(ValueError("s")), repr(ValueError("s")))
