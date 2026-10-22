# sys.executable runs Python again: -c, -m with stdin, and the exit status of SystemExit.
import subprocess
import sys

r = subprocess.run([sys.executable, "-c", "import sys; print('child', sys.argv)", "x"], capture_output=True, text=True)
print(r.returncode, r.stdout.strip())
r = subprocess.run([sys.executable, "-m", "json.tool", "--compact"], input='{"a": [1, 2]}', capture_output=True,
                   text=True)
print(r.returncode, r.stdout.strip())
print(subprocess.run([sys.executable, "-I", "-c", "raise SystemExit(3)"]).returncode)
