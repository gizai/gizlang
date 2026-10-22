# The VM's native modules: what CPython 3.15 prints for each line.
import math, itertools, sys, time, _random

print(math.sqrt(16), math.floor(-2.5), math.gcd(12, 18), math.factorial(20), math.isqrt(10**20 + 1))
print(math.comb(10, 3), math.perm(5, 2), math.fsum([0.1] * 10), math.log(8, 2), math.pi)
def arity(*a):
    try:
        math.sqrt(*a)
    except TypeError as e:
        return str(e)
print(arity(), arity(1, 2))
print(list(itertools.islice(itertools.count(5, 2), 4)), list(itertools.chain([1], (2, 3))))
print(list(itertools.permutations("abc", 2))[:3], list(itertools.combinations(range(4), 2))[-1], list(itertools.product("ab", repeat=2)))
print([(k, len(list(g))) for k, g in itertools.groupby("aaabcc")], list(itertools.accumulate([1, 2, 3, 4])))
print(sys.version_info[0], sys.maxsize)
print(time.time() > 1.7e9, isinstance(time.perf_counter(), float))
print(_random.Random(42).random())
import _struct, binascii, errno, _collections, posix
print(_struct.pack("<hI", -2, 7), _struct.unpack(">Hq", b"\x01\x02" + b"\xff" * 8), _struct.calcsize("@bi"), _struct.unpack("<d", _struct.pack("<d", 1.5)))
print(binascii.hexlify(b"\x00\xffA"), binascii.unhexlify("6869"), binascii.b2a_base64(b"hi"), binascii.crc32(b"hello"))
d = _collections.deque([1, 2, 3], maxlen=3); d.append(4); d.appendleft(0)
print(repr(d), d.popleft(), d.pop(), len(d))
dd = _collections.defaultdict(list); dd["a"].append(1)
print(dd, errno.ENOENT, errno.errorcode[17])
print(posix.stat(".").st_mode & 0o170000 == 0o040000, len(posix.urandom(4)), "PATH" in [k.decode() for k in posix.environ])
try:
    posix.stat("/nonexistent-gizlang")
except FileNotFoundError as e:
    print(type(e).__name__, e.errno)
import json
print(json.loads('{"a": "x\\u00e9\\ud83d\\ude00\\n", "b": [1, 2.5, null]}'), json.dumps({"k": "é\n\"q"}), json.dumps("é", ensure_ascii=False))
try:
    json.loads('"abc')
except json.JSONDecodeError as e:
    print(e)
