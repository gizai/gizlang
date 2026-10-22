# A str with lone surrogates (os.fsdecode of bytes that are not UTF-8) crosses to a C module and back unchanged.
import os
import unicodedata

s = os.fsdecode(b"caf\xe9")
back = unicodedata.normalize("NFC", s)
print(repr(back), back == s, len(back), os.fsencode(back))
