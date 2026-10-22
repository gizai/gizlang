# sys.exit raises SystemExit: try/except and finally see it, and code follows CPython.
import sys

try:
    sys.exit(2)
except SystemExit as e:
    print("caught", e.code, e.args)
try:
    try:
        sys.exit("bye")
    finally:
        print("finally ran")
except SystemExit as e:
    print("text", e.code)
try:
    exit()
except SystemExit as e:
    print("bare", e.code, e.args)
print(SystemExit(1, 2).code, SystemExit().code, isinstance(SystemExit(0), Exception))


class Quit(SystemExit):
    pass


try:
    raise Quit(5)
except SystemExit as e:
    print(type(e).__name__, e.code)
print("end")
sys.exit(0)
