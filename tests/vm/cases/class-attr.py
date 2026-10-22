# Reads of class attributes and isinstance from hot code: the cached read follows a reassigned attribute, and
# attributes that bind (staticmethod, classmethod, descriptors, metaclass attributes) keep their meaning.
class Direction:
    NONE = 0
    FORWARD = 1

class Desc:
    def __get__(self, obj, owner): return "got " + owner.__name__

class Meta(type):
    tag = "meta"

class K(metaclass=Meta):
    one = 1

class C:
    d = Desc()
    @staticmethod
    def s(x): return x + 1
    @classmethod
    def c(cls): return cls.__name__
    plain = 5

class Sub(C): pass

def read(i):
    return Direction.FORWARD + C.plain + C.s(i) + len(C.c()) + K.one + len(K.tag)

total = 0
for i in range(3000):
    total += read(i)
    if i == 2000:
        Direction.FORWARD = 100
        C.plain = 50
print(total, C.d, Sub.d, Sub.c(), K.tag)

def kinds(xs):
    n = 0
    for x in xs:
        if isinstance(x, C): n += 1
        if isinstance(x, (int, str)): n += 10
    return n
print(kinds([C(), Sub(), 1, "a", 2.5, None] * 500))
try:
    isinstance(1, 2)
except TypeError as e:
    print("TypeError", e)

# A method descriptor of a built-in type binds by __get__, as attrs binds object.__setattr__ to each Attribute.
class Frozen:
    pass
f = Frozen()
bound = object.__setattr__.__get__(f)
bound("name", "set")
print(f.name, object.__setattr__.__get__(None, Frozen) is object.__setattr__)
