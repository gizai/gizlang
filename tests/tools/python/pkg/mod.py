# Run by `vok run --python -m pkg.mod` (run.vok): __main__ with its file in sys.argv[0] and its spec, run once.
import os
import sys

import __main__

print(os.path.basename(sys.argv[0]), sys.argv[1:], __main__.__spec__.name, __name__)
