# Classes, inheritance, super, properties, static and class methods, dunder methods and attribute access.
class Animal:
    count = 0

    def __init__(self, name):
        self.name = name
        Animal.count += 1

    def speak(self):
        return f"{self.name} makes a sound"

    def __repr__(self):
        return f"Animal({self.name!r})"

    @property
    def upper(self):
        return self.name.upper()

    @upper.setter
    def upper(self, v):
        self.name = v.lower()

    @staticmethod
    def kind():
        return "animal"

    @classmethod
    def create(cls, n):
        return cls(n)


class Dog(Animal):
    def __init__(self, name, breed):
        super().__init__(name)
        self.breed = breed

    def speak(self):
        return super().speak() + " (woof)"


d = Dog("Rex", "lab")
print(d.speak(), d.upper, isinstance(d, Dog), isinstance(d, Animal), Animal.count, d, Dog.kind(), d.kind())
d.upper = "MAX"
print(d.name, str(d), repr(d), type(Animal.create("Pup")).__name__, Animal.count, type(d) is Dog, Dog.__name__, Dog.__mro__)
print(issubclass(Dog, Animal), hasattr(d, "breed"), getattr(d, "missing", "dflt"), d.__dict__, Dog.__bases__)
setattr(d, "extra", 5)
print(d.extra, vars(d)["extra"])


class Vec:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __add__(self, o):
        return Vec(self.x + o.x, self.y + o.y)

    def __mul__(self, k):
        return Vec(self.x * k, self.y * k)

    def __eq__(self, o):
        return isinstance(o, Vec) and self.x == o.x and self.y == o.y

    def __hash__(self):
        return hash((self.x, self.y))

    def __len__(self):
        return 2

    def __getitem__(self, i):
        return (self.x, self.y)[i]

    def __iter__(self):
        yield_list = [self.x, self.y]
        return iter(yield_list)

    def __repr__(self):
        return f"Vec({self.x}, {self.y})"

    def __lt__(self, o):
        return (self.x, self.y) < (o.x, o.y)

    def __bool__(self):
        return bool(self.x or self.y)

    def __contains__(self, v):
        return v in (self.x, self.y)


v = Vec(1, 2) + Vec(3, 4) * 2
print(v, v == Vec(7, 10), v != Vec(0, 0), len(v), v[0], list(v), sorted([Vec(2, 1), Vec(1, 5)]), bool(Vec(0, 0)), 7 in v, {v: 1}[Vec(7, 10)])


class Base:
    def hello(self):
        return "base"


class Mixin:
    def hello(self):
        return "mixin+" + super().hello()


class Both(Mixin, Base):
    pass


print(Both().hello(), [c.__name__ for c in Both.__mro__])


class Slotted:
    __slots__ = ("a",)

    def __init__(self):
        self.a = 1


class WithGetattr:
    def __getattr__(self, name):
        return "dyn_" + name


print(Slotted().a, WithGetattr().anything)


class Shape:
    def area(self):
        return 0

    def describe(self):
        return f"{type(self).__name__} with area {self.area()}"


class Square(Shape):
    def __init__(self, s):
        self.s = s

    def area(self):
        return self.s * self.s


for s in [Square(3), Shape()]:
    print(s.describe())
counter = 0
for i in range(1000):
    sq = Square(i)
    counter += sq.area() % 7
print(counter)
print("done")

# iter() returns __iter__'s own result; iter(callable, sentinel)
class Countdown:
    def __init__(self, n):
        self.n = n
    def __iter__(self):
        return self
    def __next__(self):
        if self.n == 0:
            raise StopIteration
        self.n -= 1
        return self.n
cd = Countdown(3)
print(iter(cd) is cd, list(cd))
vals = [5, 4, 0, 9]
print(list(iter(lambda: vals.pop(0), 0)), vals)

# __dict__ and globals() write through to their owner
class Bag:
    pass
bag = Bag()
bag.__dict__['x'] = 1
bag.__dict__.update(y=2)
vars(bag).pop('x')
print(bag.y, hasattr(bag, 'x'), sorted(vars(bag)))
TEMP_NAME = 7
print(globals().pop('TEMP_NAME'), 'TEMP_NAME' in globals())
globals()['MADE_NAME'] = 8
print(MADE_NAME)
# x - 1 calls __sub__, not __add__ with -1.
class Shift:
    def __add__(self, n): return f'add {n}'
    def __sub__(self, n): return f'sub {n}'
print(Shift() - 1, Shift() + 1, Shift() - 0)
