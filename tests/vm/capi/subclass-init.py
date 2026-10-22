# A Python subclass of a C type (io.TextIOWrapper) with its own __init__: the type's __new__ makes the object, and the
# C __init__ runs only when super().__init__ reaches it, with the arguments it is given.
import io


class Buffer(io.TextIOWrapper):
    def __init__(self, initial_value="", newline="\n"):
        print("init runs")
        super().__init__(io.BufferedWriter(io.BytesIO(initial_value.encode())), "utf-8", newline=newline)

    def getvalue(self):
        self.flush()
        return self.buffer.raw.getvalue().decode("utf-8")


b = Buffer()
b.write("hi\n")
print(repr(b.getvalue()), b.encoding, isinstance(b, io.TextIOWrapper))


class Plain(io.TextIOWrapper):
    pass


p = Plain(io.BytesIO(b"x\ny\n"), "utf-8")
print(p.readline(), end="")
print(io.TextIOWrapper(io.BytesIO(b"z\n")).read(), end="")


class Writer(io.BufferedIOBase):
    def __init__(self, sink, label):
        self.sink = sink
        self.label = label

    def writable(self):
        return True

    def write(self, b):
        self.sink.append(bytes(b))
        return len(b)


sink = []
w = Writer(sink, "w")
w.write(b"ab")
print(w.label, sink, w.writable(), w.closed)


class Closing(io.BufferedIOBase):
    def close(self):
        print("close runs")
        super().close()

    def __repr__(self):
        return "<Closing>"


with Closing() as c:
    print("open", c.closed)
print("closed", c.closed, repr(c))
