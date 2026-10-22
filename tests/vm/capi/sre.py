# re on the VM's own _sre (pysre over gizlang:regex's sreRun): what CPython 3.15 prints for each line.
import re

p = re.compile(r"^/items/(?P<id>[0-9]+)(?:/(?P<rest>.*))?$")
m = p.match("/items/42/a/b")
print(m, m.group(), m.group(1), m["id"], m.group("rest"), m.groups(), m.groupdict(), m.span(2), m.start("id"), m.end())
print(m.lastindex, m.lastgroup, m.regs, m.pos, m.endpos, m.re is p, bool(m))
print(p.match("/items/x"), p.fullmatch("/items/7"), p.search("x/items/7"))
print(re.findall(r"\d+", "a1b22c333"), re.findall(r"(\w)(\d)", "a1 b2"), re.findall(r"(\w)=", "a= b="))
print([x.span() for x in re.finditer(r"o", "foo boo")], re.split(r"[,;]\s*", "a, b;c"), re.split(r"(,)", "a,b", maxsplit=1))
print(re.sub(r"(\w+)@(\w+)", r"\2 at \1", "joe@home x@y"), re.subn("a", "b", "aaa", count=2))
print(re.sub(r"\d", lambda m: str(int(m.group()) * 2), "a1b2"), re.sub("", "-", "ab"), re.sub(r"x*", "-", "abxd"))
print(re.match("(?i)hello", "HeLLo world").group(), re.search("^b", "a\nb", re.M).span(), re.match(".", "\n", re.S))
print(re.match(rb"(\d+)-(\d+)", b"12-34").groups(), re.sub(rb"a", b"b", b"aXa"), re.compile("é+").search("caféé").span())
print(re.escape("a.b*c"), re.fullmatch(r"[a-f0-9]{4}", "beef"), re.match(r"(a)|(b)", "b").groups("-"))
print(repr(re.compile("ab")), repr(re.compile("ab", re.I | re.M)), re.compile("x") == re.compile("x"))
s = re.compile(r"\w+").scanner("hi there")
print(s.search().group(), s.search().group(), s.search())
print(re.match(r"(?P<a>x)(?P=a)", "xx").group(), re.match(r"a{2,3}?", "aaaa").group(), re.match(r"(?=ab)a", "ab").end())
print(re.match(r"(\w+) (\w+)", "Isaac Newton").expand(r"\2, \1"), re.Pattern[str], type(m).__name__, type(p).__name__)
try:
    m.group(5)
except IndexError as e:
    print("IndexError", e)
try:
    p.match(b"/items/1")
except TypeError as e:
    print("TypeError", e)
