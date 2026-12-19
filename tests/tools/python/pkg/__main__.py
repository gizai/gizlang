# Run by `vok run --python -m pkg` (run.vok).
import os
import sys

import __main__

print(os.path.basename(sys.argv[0]), sys.argv[1:], __main__.__spec__.name, __name__)
