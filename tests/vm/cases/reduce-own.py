import math
import pickle


# object.__reduce_ex__ calls a class's own __reduce__.
class Reduced:
    def __reduce__(self):
        return (Reduced, ())


print(Reduced().__reduce_ex__(5)[0] is Reduced)
# A builtin function pickles by its name.
print(pickle.loads(pickle.dumps(len)) is len, pickle.loads(pickle.dumps(math.sqrt)) is math.sqrt)
