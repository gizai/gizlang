def count(n):
    i = 0
    while i < n:
        got = yield i
        if got is not None:
            i = got
        else:
            i += 1
    return "done"


g = count(5)
print(next(g), next(g), g.send(3), next(g))
try:
    next(g)
except StopIteration as e:
    print("stop", e.value)


def guarded(log):
    try:
        for i in range(10):
            try:
                if i == 2:
                    continue
                if i == 4:
                    break
                yield i
            finally:
                log.append(i)
        yield "after"
    except ValueError as e:
        log.append("caught " + str(e))
        yield "handled"
    finally:
        log.append("closed")


log = []
print(list(guarded(log)), log)
log = []
h = guarded(log)
print(next(h), h.throw(ValueError("x")), log)
h.close()
print(log)


def delegate():
    r = yield from count(2)
    yield r
    yield from [7, 8]
    return (yield)


d = delegate()
print([next(d) for _ in range(6)])
try:
    d.send("sent")
except StopIteration as e:
    print("returned", e.value)


def pairs(xs):
    for x in xs:
        yield x, (yield x * 2) or 0


print(list(pairs([1, 2])))
print(sum(x for x in range(10) if x % 3), list(x + y for x in "ab" for y in "cd"))


def early():
    try:
        yield 1
        return 5
    finally:
        print("early finally")


print(list(early()))


class Tick:
    def __await__(self):
        yield


def run(c):
    try:
        while True:
            c.send(None)
    except StopIteration as e:
        return e.value


async def answer(x):
    await Tick()
    return x * 2


async def main():
    total = 0
    for v in [await answer(1), await answer(2)]:
        total += v

    async def agen():
        for i in range(3):
            await Tick()
            yield i

    items = [i async for i in agen()]
    return total, items


print(run(main()))
