# sys.stdout.write takes the text as its one argument, called on the stream or through a saved reference.
import sys

n = sys.stdout.write("out\n")
print(n)
w = sys.stdout.write
w("saved\n")
sys.stdout.flush()
sys.stderr.write("")
print(sys.stdout.__enter__() is sys.stdout, sys.stdout.fileno(), sys.stderr.fileno(), sys.stdout.writable(),
      sys.stdout.readable(), sys.stdout.encoding, isinstance(sys.stdout.isatty(), bool))
