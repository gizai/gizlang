# str.encode and bytes.decode take any codec of the registry, not only UTF-8, ASCII and Latin-1.
text = "héllo €"
for enc in ("utf-16", "utf-16-le", "UTF-16-BE", "utf-32", "utf_32_le", "cp1252", "iso8859-15"):
    data = text.encode(enc)
    print(enc, data.hex(), data.decode(enc) == text, bytearray(data).decode(enc) == text)
print("€".encode("cp1252", errors="strict"), "Ā".encode("cp1252", "replace"))
try:
    "Ā".encode("cp1252")
except UnicodeEncodeError as e:
    print("UnicodeEncodeError", e.encoding, e.start, e.end)
try:
    "x".encode("no-such-codec")
except LookupError as e:
    print("LookupError", e)
try:
    "x".encode("hex")
except LookupError as e:
    print("LookupError", e)
try:
    b"\x00".decode("utf-16")
except UnicodeDecodeError as e:
    print("UnicodeDecodeError", e.reason)
e = UnicodeEncodeError("charmap", "x€", 1, 2, "r")
print(e.args, e.encoding, e.object, e.start, e.end, e.reason)
print(e, "|", UnicodeEncodeError("ascii", "ab", 0, 2, "r"))
print(UnicodeDecodeError("utf-8", bytearray(b"\xff"), 0, 1, "bad"), UnicodeDecodeError("utf-8", b"ab", 0, 1, "x").object)
print(UnicodeTranslateError("\U0001f600", 0, 1, "t"), UnicodeTranslateError("x", 0, 1, "t").encoding)
try:
    UnicodeEncodeError("ascii", "x", 0)
except TypeError as t:
    print("TypeError", t)
try:
    "é".encode("ascii")
except UnicodeEncodeError as u:
    print(u.args, u)
