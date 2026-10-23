# BaseException.add_note keeps notes in __notes__, a list it makes at the first note.
e = ValueError("bad")
print(hasattr(e, "__notes__"))
e.add_note("first")
e.add_note("second")
print(e.__notes__)
try:
    e.add_note(1)
except TypeError as t:
    print("TypeError", t)
e.__notes__ = ()
try:
    e.add_note("x")
except TypeError as t:
    print("TypeError", t)
try:
    try:
        raise KeyError("k")
    except KeyError as k:
        k.add_note("while looking up")
        raise
except KeyError as k:
    print(repr(k), k.__notes__)
