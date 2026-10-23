# A break or continue in a loop's else clause belongs to the loop around it. Compiled from the inner loop's header
# (OSR), the `continue` that ends the for-else is a jump to the next instruction (re's _parse_sub has this shape).
def common_prefix(items):
    out = []
    while True:
        prefix = None
        for item in items:
            if not item:
                break
            if prefix is None:
                prefix = item[0]
            elif item[0] != prefix:
                break
        else:
            for item in items:
                del item[0]
            out.append(prefix)
            continue
        break
    return out


def outer_steps(rows):
    seen = []
    for row in rows:
        i = 0
        while i < len(row):
            if row[i] < 0:
                break
            i += 1
        else:
            seen.append(("all", row))
            if len(row) > 2:
                break
            continue
        seen.append(("stop", i))
    return seen


for n in range(3):
    print(common_prefix([[1, 2, 3, n], [1, 2, 4], [1, 2]]), common_prefix([["a"], ["b"]]))
print(outer_steps([[1, -1], [2], [3, 4, 5], [6]]))
