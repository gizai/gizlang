# int() reads bytes and bytearray as text in base 10, as subprocess output often is.
print(int(b"123"), int(bytearray(b" -7\n")), int(b"ff", 16))
try:
    int(b"x")
except ValueError:
    print("ValueError")
