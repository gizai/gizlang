import json

def hidden():
    # The nested mean must not shadow the exported module-level mean.
    def mean(values: str) -> str:
        return "not a module function"
    return mean("x")

def mean(values: list[float]) -> float:
    return sum(values) / len(values)

def double_it(n: int) -> int:
    return n * 2

def json_length(payload: str) -> int:
    return len(json.loads(payload))

FACTOR: int = 10

