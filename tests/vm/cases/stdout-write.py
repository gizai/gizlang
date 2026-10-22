# sys.stdout.write takes the text as its one argument, called on the stream or through a saved reference.
import sys

n = sys.stdout.write("out\n")
print(n)
w = sys.stdout.write
w("saved\n")
sys.stdout.flush()
sys.stderr.write("")
