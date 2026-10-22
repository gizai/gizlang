# OSError(...) called from Python: errno picks the subclass, and the fields come from the arguments.
e = OSError(2, "No such file", "a.txt")
print(type(e).__name__, e.errno, e.strerror, e.filename, e.args)
print(type(OSError("plain")).__name__, OSError("plain").args)


class Mine(OSError):
    pass


m = Mine(13, "denied")
print(type(m).__name__, m.errno, m.strerror, isinstance(m, OSError))
f = FileNotFoundError("gone")
print(type(f).__name__, f.args, f.errno)
try:
    raise PermissionError(13, "no")
except OSError as x:
    print(type(x).__name__, x.errno)
