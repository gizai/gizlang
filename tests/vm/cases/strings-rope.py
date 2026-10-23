# Long concatenations are ropes: every str operation reads the same text as a flat string.
import re, json
s = ""
for i in range(3000):
    s += chr(97 + i % 26)
print("append", len(s), ord(s[2999]), s.find("xyz"), s[100:110], s[-1])
p = ""
for i in range(500):
    p = str(i % 10) + p
print("prepend", len(p), p[:12], p.endswith("3210"), p.rfind("98"))
t = s + s
print("equal", t == s * 2, len(t), t.startswith(s), t.upper()[:5], hash(t) == hash(s * 2))
d = {s: 1}
print("keys", d["".join([s])], s in d, {t: 2}[s + s])
print("methods", len(t.split("z")), len(t.replace("a", "")), t.count("abc"), len(t.strip()), t.index("zab"))
print("re", len(re.findall("abc", t)), re.search("(y)(z)a", s).span(), len(re.sub("[aeiou]", "", t)))
print("json", len(json.loads("[" + ",".join(str(i) for i in range(300)) + "]")), len(json.dumps(s)))
print("encode", len(s.encode()), s.isalpha(), s.islower(), "%s|%s" % (s[:3], p[:3]), f"{s[-3:]}")
