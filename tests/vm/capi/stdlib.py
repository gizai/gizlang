# CPython's C modules through the bridge (vm/pycapi.giz): values cross by copy, objects by handle.
import binascii
print(binascii.hexlify(b"abc"), binascii.crc32(b"hello"), binascii.unhexlify("6869"))
import _struct
print(_struct.pack("<iH", 7, 3), _struct.unpack("<i", b"\x07\x00\x00\x00"), _struct.calcsize("<qd"))
s = _struct.Struct("<q")
print(s.size, s.pack(5), s.format, type(s).__name__)
print(list(s.iter_unpack(b"\x01" + b"\x00" * 7 + b"\x02" + b"\x00" * 7)))
import _json
print(_json.encode_basestring_ascii("hé"), _json.encode_basestring("a\"b"))
print(_json.scanstring('"abc" tail', 1))
class Thing:
    def __init__(self, n):
        self.n = n
    def __repr__(self):
        return f"Thing({self.n})"
import array
a = array.array("i", [3, 1, 2])
a.append(9)
print(a, len(a), a[0], a.tolist(), sum(a))
try:
    _struct.pack("<i", "x")
except Exception as e:
    print(type(e).__name__, e)
import _random
r = _random.Random(42)
print(r.random() < 1.0, r.getrandbits(8) < 256)
import math, _datetime
d = _datetime.date(2026, 10, 20)
print(d, d.weekday(), d.isoformat(), d.replace(day=1), d - _datetime.timedelta(days=1))
print(_datetime.timedelta(hours=1, minutes=30).total_seconds())
