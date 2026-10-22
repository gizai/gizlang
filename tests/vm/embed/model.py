# A Python module that a Gizlang program loads (main.giz).
from dataclasses import dataclass
import json

@dataclass
class Counter:
    start: int = 0
    def add(self, n):
        self.start += n
        return self.start

def summary(items, *, sep=", "):
    return sep.join(f"{k}={v}" for k, v in sorted(items.items()))

def big():
    return 2 ** 62 + 1, 2 ** 70

def broken():
    return {}["missing"]

def encoded(data):
    return json.dumps({"n": len(data), "head": data[:2].hex()}, sort_keys=True).encode()

async def slow(x):
    return x * 2
