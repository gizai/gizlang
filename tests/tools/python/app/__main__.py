# Run by `vok run --python app` and from a zip of this folder (run.vok).
import os
import sys

import __main__

print(os.path.basename(sys.argv[0]), sys.argv[1:], __main__.__spec__.name, __name__)
