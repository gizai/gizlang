# math functions of one float, with their domain and range errors.
import math

for name in ["lgamma", "gamma", "erf", "erfc", "asinh", "acosh", "atanh"]:
    f = getattr(math, name)
    out = []
    for x in [0.5, 1.0, 2.5, 10.0, -0.5, -2.0, 0.0, 1e308, float("inf"), float("-inf"), 0.99]:
        try:
            out.append(round(f(x), 12))
        except (ValueError, OverflowError) as e:
            out.append(type(e).__name__)
    print(name, out)
