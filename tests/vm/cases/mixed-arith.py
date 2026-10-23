# One arithmetic site that sees ints, floats and both mixed stays exact for each kind: int op int is an int (and
# grows past 48 bits), true division always gives a float, and dividing by zero raises.
def op(a, b):
    return (a + b, a - b, a * b, a / b if b != 0 else None)

values = [3, 2.5, -7, 0.25, 1 << 46, 10.0, 1, 0]
out = []
for _ in range(300):
    for a in values:
        for b in values:
            out.append(op(a, b))
print(len(out))
for t in out[:64]:
    print(t)
print([type(x).__name__ for x in op(3, 4)], [type(x).__name__ for x in op(3, 4.0)])
print(op(1 << 46, 1 << 46))

def div(a, b):
    return a / b

for k in range(500):
    div(k + 1, 2)
    div(k + 0.5, 2)
try:
    div(1, 0)
except ZeroDivisionError as e:
    print("ZeroDivisionError", e)
try:
    div(1.5, 0)
except ZeroDivisionError as e:
    print("ZeroDivisionError", e)

def acc(xs):
    total = 0
    for x in xs:
        total = total + x
        total += 1
    return total

print(acc([1, 2.5, 3] * 200), acc([1, 2, 3] * 200), acc([0.5] * 7))
