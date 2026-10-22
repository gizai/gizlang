# Weak references: the referent, the callback after the collection that frees it, equality and hashing, and the weak
# dictionaries built on them. The VM scans its stacks conservatively, so a stale word may keep one object a while:
# each check counts 100 objects and asks that most die and that every kept one stays.
import gc
import weakref


class Node:
    def __init__(self, name):
        self.name = name

    def __repr__(self):
        return f'Node({self.name})'


a = Node('a')
r = weakref.ref(a, lambda ref: None)
print(r() is a, r().name, r.__callback__ is not None, weakref.ref(a) == weakref.ref(a))
print(hash(r) == hash(a), str(r).startswith('<weakref at'), r() is a)

calls = []


def temporaries(n):
    return [weakref.ref(Node(i), lambda ref: calls.append(ref() is None)) for i in range(n)]


kept = [Node(f'kept{i}') for i in range(10)]
refs = temporaries(100) + [weakref.ref(k) for k in kept]
gc.collect()
dead = sum(1 for x in refs[:100] if x() is None)
print(dead > 90, all(x() is k for x, k in zip(refs[100:], kept)), len(calls) == dead, all(calls))
print(any(str(x).endswith('; dead>') for x in refs[:100]))

values = weakref.WeakValueDictionary()
keys = weakref.WeakKeyDictionary()


def fill(n):
    for i in range(n):
        node = Node(i)
        values[i] = node
        keys[node] = i
    for k in kept:
        values[k.name] = k
        keys[k] = k.name


fill(100)
gc.collect()
print(len(values) < 20, len(keys) < 20, all(values[k.name] is k and keys[k] == k.name for k in kept))


def cycles(n):
    out = []
    for i in range(n):
        c = Node(i)
        c.me = c
        out.append(weakref.ref(c))
    return out


crs = cycles(100)
gc.collect()
print(sum(1 for x in crs if x() is None) > 90)
