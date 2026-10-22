# Lone surrogates in Python: halves stay two code points (no joining, as in CPython); nothing aborts.
hi, lo = "\ud83d", "\ude00"
s = hi + lo
print(len(s), s == "\U0001F600", repr(s), ascii(s), [hi, lo])
print("".join([hi, lo]) == s, f"{hi}{lo}" == s, s.upper() == s, s.split(lo), s.find(lo))
print(s.encode("utf-8", "surrogatepass"), s.encode("utf-8", "replace"))
try:
    s.encode("utf-8")
except UnicodeEncodeError as e:
    print("UnicodeEncodeError", e.start, e.end)
print(b"\xed\xa0\xbd".decode("utf-8", "surrogatepass") == hi, ascii(b"\xff".decode("utf-8", "surrogateescape")))
