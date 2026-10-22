# PEP 695 type parameters and type aliases, _typing's TypeVar and friends, Union[...] and __import__.
from _typing import TypeVar, ParamSpec, TypeVarTuple, TypeAliasType

def first[T](items: list[T]) -> T:
    return items[0]

print(first([3, 4]), first.__type_params__, first.__name__, first.__qualname__)

def many[T, *Ts, **P]() -> T:
    return 1

print(many.__type_params__, many.__qualname__, many())
print(type(many.__type_params__[0]).__name__, type(many.__type_params__[1]).__name__, type(many.__type_params__[2]).__name__)

def bounded[N: int, S: (str, bytes)](n: N, s: S) -> None:
    pass

n, s = bounded.__type_params__
print(n.__bound__, s.__constraints__, n.__name__)

type Alias = list[int]
print(Alias.__name__, Alias.__value__, type(Alias).__name__)
type Pair[K] = tuple[K, K]
print(Pair.__type_params__, Pair.__value__)

T = TypeVar("T")
U = TypeVar("U", bound=int, covariant=True)
print(T, U, U.__bound__, T.__constraints__)
print(int | str == (str | int), type(None) | int)

os = __import__("math")
print(os.floor(2.5), __import__("math", fromlist=["pi"]).pi > 3)
