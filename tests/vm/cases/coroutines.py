# async def and await, driven by send and throw as an event loop drives them.
class Future:
    def __init__(self, result=None):
        self.result = result

    def __await__(self):
        yield self
        return self.result


async def leaf(x):
    v = await Future(x * 2)
    return v + 1


async def mid(n):
    total = 0
    for i in range(n):
        total += await leaf(i)
    return total


def run(coro):
    steps = 0
    try:
        while True:
            coro.send(None)
            steps += 1
    except StopIteration as e:
        return e.value, steps


print(run(mid(5)))
print(run(mid(300)))


async def guarded():
    try:
        await Future()
    except ValueError as e:
        return "caught " + str(e)


c = guarded()
c.send(None)
try:
    c.throw(ValueError("boom"))
except StopIteration as e:
    print(e.value)

log = []


async def inner():
    try:
        await Future()
    finally:
        log.append("inner finally")


async def outer():
    try:
        await inner()
    except KeyError:
        log.append("outer caught")
    return 7


c = outer()
c.send(None)
try:
    c.throw(KeyError("k"))
except StopIteration as e:
    print(e.value, log)

c = mid(1)
print(type(c).__name__)
c.close()


async def bad():
    await 3


try:
    bad().send(None)
except TypeError as e:
    print(e)


async def ticks(n):
    for i in range(n):
        await Future()
        yield i * 10
    return


async def consume(n):
    out = []
    async for v in ticks(n):
        out.append(v)
    else:
        out.append("else")
    return out


print(run(consume(3)))


class Resource:
    def __init__(self, log):
        self.log = log

    async def __aenter__(self):
        await Future()
        self.log.append("enter")
        return self

    async def __aexit__(self, t, e, tb):
        self.log.append("exit " + (t.__name__ if t else "None"))
        return t is KeyError


async def use():
    log = []
    async with Resource(log) as r:
        log.append("body")
    async with Resource(log):
        raise KeyError("swallowed")
    try:
        async with Resource(log):
            raise ValueError("kept")
    except ValueError as e:
        log.append("caught " + str(e))
    return log


print(run(use()))


async def gen2():
    try:
        yield 1
        yield 2
    finally:
        print("gen2 finally")


async def steps():
    g = gen2()
    a = await g.__anext__()
    b = await g.asend(None)
    await g.aclose()
    try:
        await g.__anext__()
    except StopAsyncIteration:
        return a, b, "stopped"


print(run(steps()))
g = gen2()
print(type(g).__name__, g.__aiter__() is g)
