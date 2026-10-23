# re's positions, scanners and empty matches on gizlang:regex's Python mode: what CPython prints for each line.
import re


def show(pattern, text, flags=0, how="search"):
    m = getattr(re.compile(pattern, flags), how)(text)
    if m is None:
        print(pattern, how, None)
    else:
        print(pattern, how, m.span(), m.groups(), m.lastindex)


# Characters above U+FFFF count as one.
show(r"😀+(.)", "a😀😀b")
show(r"(?<=😀)x", "😀x")
print(re.findall(r".", "a😀b"), re.sub(r"😀", "-", "x😀y😀"), re.split(r"(?<=😀)", "a😀b"))
print(re.compile(r"b").search("a😀b", 2), re.compile(r"😀").search("a😀b", 0, 1))
# pos and endpos, scanners and empty matches.
p = re.compile(r"\w+")
print(p.search("ab cd", 1).span(), p.search("ab cd", 0, 1).span(), p.match("ab cd", 3).span(), p.fullmatch("abc", 0, 2))
print(re.compile(r"$").search("ab", 0, 1).span(), re.compile(r"(?<=a)b").search("ab", 1).span())
print(re.findall(r"\b|x", "ab x"), re.sub(r"a*", "-", "baaac"), [m.span() for m in re.finditer(r"a*?", "aa")])
print(re.split(r"\b", "a b"), re.findall(r"(a)|(b)", "ab"), re.findall(rb"\d", b"a1b2"))
print(re.sub(r"(?P<w>\w+)", r"<\g<w>>", "hi yo"), re.subn(r"(?<=a)", "|", "aaa"))
# A long text runs in a loop, not a recursion.
print(len(re.match(r"(?:a|b)*c", "ab" * 50000 + "c").group()), len(re.match(r"(a)*", "a" * 100000).group()))
print(re.match(r"(?:(a)|b)*?c", "ab" * 5000 + "c").span())
