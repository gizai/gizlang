# The CPython test host of cpython.giz: `ENGINE cpython_case.py LIB MODULE` runs test.MODULE of the checkout's LIB with
# unittest, one line per test: "pass ID", "fail ID<TAB>last line", "skip ID<TAB>reason". A module that cannot load
# prints "load<TAB>error".
import sys
sys.path.insert(0, sys.argv[1])
import unittest

class Lines(unittest.TestResult):
    def addSuccess(self, test):
        print("pass", test.id(), flush=True)

    def addFailure(self, test, err):
        print("fail", test.id() + "\t" + last(self._exc_info_to_string(err, test)), flush=True)

    def addError(self, test, err):
        print("fail", test.id() + "\t" + last(self._exc_info_to_string(err, test)), flush=True)

    def addSkip(self, test, reason):
        print("skip", test.id() + "\t" + str(reason)[:160], flush=True)

    def addExpectedFailure(self, test, err):
        print("pass", test.id(), flush=True)

    def addUnexpectedSuccess(self, test):
        print("fail", test.id() + "\tunexpected success", flush=True)

def last(text):
    lines = [l for l in text.strip().splitlines() if l.strip()]
    return lines[-1][:160] if lines else "?"

try:
    suite = unittest.defaultTestLoader.loadTestsFromName("test." + sys.argv[2])
except BaseException as e:
    print("load\t" + type(e).__name__ + ": " + str(e)[:160], flush=True)
    raise SystemExit(0)
suite.run(Lines())
