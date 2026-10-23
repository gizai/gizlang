# re's constructs on gizlang:regex's Python mode: what CPython prints for each line.
import re


def show(pattern, text, flags=0, how="search"):
    m = getattr(re.compile(pattern, flags), how)(text)
    if m is None:
        print(pattern, how, None)
    else:
        print(pattern, how, m.span(), m.groups(), m.lastindex)


# Repeats keep their captures and stop after an empty iteration.
show(r"(?:(a)|b)+", "ab")
show(r"(a|)*", "aa")
show(r"(a*)*b", "aab")
show(r"(?:(a)|(b)|())*", "abx")
show(r"(ab)*?c", "ababc")
show(r"(a){2,3}?", "aaaa", how="match")
show(r"(a)+?(b)", "aaab")
show(r"(?:x|(y))*z", "xyxz")
# Single-character repeats: greedy, lazy with a bound, possessive.
show(r"a{2,4}?b", "aaaab")
show(r"<.*?>", "<a><b>")
show(r"a*+a", "aaa")
show(r"a++b", "aab")
show(r"(?:ab)*+ab", "abab")
show(r"(?:a|ab)++c", "ababc")
show(r"(?>a|ab)c", "abc")
show(r"(?>ab|a)c", "abc")
# Assertions.
show(r"(?<=ab)c", "abc")
show(r"(?<!a)b", "ab cb")
show(r"(?=(\w+))\w", "hello")
show(r"foo(?!bar)", "foobar foobaz")
show(r"(?<=(a))b", "ab")
# Conditionals and references.
show(r"(<)?\w+(?(1)>)", "<a> b")
show(r"(<)?\w+(?(1)>|!)", "x! <y>")
show(r"(a)?(?(1)b|c)", "c")
show(r"(\w)\1", "abccd")
show(r"(?i)(a)\1", "aA")
show(r"(a)|\1b", "b")
show(r"(?P<x>ab)(?P=x)", "abab")
# Positions, words and lines.
show(r"\bfoo\b", "a foo b")
show(r"\Bo", "foo")
show(r"^b", "a\nb", re.M)
show(r"a$", "a\n")
show(r"a\Z", "a\n")
show(r"\Aa", "ba")
show(r"\w+", "naïve café")
show(r"\w+", "naïve", re.A)
show(r"\d+", "x٣٤y")
show(r"\s+", "a b")
# Case-insensitive.
show(r"straße", "STRASSE straße", re.I)
show(r"[a-z]+", "ABC", re.I)
show(r"ǆ", "ǅ", re.I)
show(r"[^a]", "A", re.I)
show(rb"(?i)abc", b"xABC")
show(rb"(?L)abc", b"xABC")
# Branches, sets and prefixes.
show(r"cat|dog|bird", "a bird")
show(r"[0-9a-fA-F]+", "zz 1aF")
show(r"[^\W\d]+", "12abc")
show(r"x[Ā-Ȁ]", "xĀ")
show(r".", "\n")
show(r".", "\n", re.S)
show(r"abc", "xxabcx", how="fullmatch")
show(r"a*?", "aaa", how="fullmatch")
show(r"(a|ab)(c|bcd)(d*)", "abcd", how="fullmatch")
