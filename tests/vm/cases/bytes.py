# bytes, bytearray and memoryview; str.encode, bytes.decode; int.to_bytes and int.from_bytes.
b = b"hello world"
print(b, len(b), b[0], b[-1], b[1:5], b[::-1], b[::2])
print(b"a\x00\xff'" , b'"', b"'\"", rb"\x41", b"ab" b"cd")
print(b == b"hello world", b < b"help", b + b"!", b * 2, 3 * b"ab", b"" == bytes())
print(hash(b"abc") == hash(b"abc"), hash(b""), b"lo" in b, 111 in b, 200 in b)
print(b.split(), b.split(b"o"), b.upper(), b.replace(b"l", b"L"), b.find(b"wor"), b.find(111), b.count(b"l"))
print(b.startswith(b"he"), b.endswith((b"x", b"ld")), b.strip(b"hd"), b.partition(b" "), b"-".join([b"a", b"b", bytearray(b"c")]))
print(b.decode(), b"caf\xc3\xa9".decode("utf-8"), "café".encode(), "café".encode("latin-1"), "abc".encode("ascii"))
print(b.hex(), bytes.fromhex("de ad be ef"), b"\x00\x01".hex(":"), list(b"abc"), bytes([1, 2, 255]), bytes(3))
print(bytes("hi", "utf-8"), b"x".isascii(), b"abc".isalpha(), b"123".isdigit(), b"  x ".rstrip())
try:
    b"\xff".decode()
except UnicodeDecodeError as e:
    print(type(e).__name__, e.start, e.end, e.reason, e)
try:
    "é".encode("ascii")
except UnicodeEncodeError as e:
    print(type(e).__name__, e)
print(b"\xff\xfe".decode("utf-8", "replace"), b"a\xffb".decode("ascii", "ignore"), b"\xff".decode("latin-1"))
try:
    b"x" + "y"
except TypeError as e:
    print("TypeError")
a = bytearray(b"abc")
a.append(100)
a += b"ef"
a.extend([103, 104])
a[0] = 65
a[1:3] = b"XYZ"
print(a, len(a), a.pop(), a, bytes(a), a == b"AXYZdefg")
del a[0]
del a[0:2]
print(a, a.copy(), a.decode(), bytearray(3), bytearray("é", "utf-8"))
a.insert(0, 33)
a.reverse()
a.remove(100)
print(a, a[0], a[1:3], a.upper(), a.find(b"f"))
try:
    hash(bytearray())
except TypeError as e:
    print(e)
m = memoryview(b"abcdef")
print(len(m), m[0], bytes(m[1:3]), m.tobytes(), m.tolist()[:2], m.nbytes, m.readonly)
print((1024).to_bytes(2, "big"), (1024).to_bytes(2, "little"), (-1).to_bytes(2, "big", signed=True), (255).to_bytes())
print(int.from_bytes(b"\x04\x00", "big"), int.from_bytes(b"\x04\x00", "little"), int.from_bytes(b"\xff\xff", "big", signed=True))
print(int.from_bytes(b"\x01" * 12, "big"), (2**80).to_bytes(11, "big"))
try:
    (256).to_bytes(1, "big")
except OverflowError as e:
    print(e)
print(repr(b"it's"), repr(bytearray(b"\n\t")), str(b"x"), f"{b'z'}")
print(isinstance(b, bytes), type(a).__name__, type(m).__name__, issubclass(UnicodeDecodeError, ValueError))
print(issubclass(BrokenPipeError, OSError), issubclass(ExceptionGroup, Exception), issubclass(TimeoutError, OSError))
d = {b"k": 1}
print(d[b"k"], sorted([b"b", b"a", b"c"]), max(b"az"), sum(b"\x01\x02"))
print("a\"b", 'c\'d', "e\\f", len("\\"), b"a\"b")
