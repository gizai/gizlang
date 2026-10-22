# Modules and packages beside the program: absolute, relative and from imports, sys.modules, errors.
import sys
import modpkg
import modpkg.inner.deep as deep
from modpkg.inner import Child
from modpkg import base as b2

print(modpkg.NAME, modpkg.Base().who(), Child().who(), modpkg.base.count, b2 is modpkg.base)
print(deep.VALUE, deep.__name__, deep.__package__)
print(modpkg.__package__, modpkg.inner.__package__, "modpkg.inner.deep" in sys.modules)
print(modpkg.__file__.endswith("modpkg/__init__.py"), len(modpkg.__path__))
import modpkg.base
print(modpkg.base is sys.modules["modpkg.base"])
try:
    import modpkg.missing
except ModuleNotFoundError as e:
    print("ModuleNotFoundError", e)
try:
    from modpkg import nothing
except ImportError as e:
    print(type(e).__name__, str(e).split(" (")[0])
try:
    import nosuchmodule
except ImportError as e:
    print(type(e).__name__, e)
