a = [0, 1, 2, 3, 4]
a[:] = a[2:] + a[:2]
print(a)
b = [0, 1, 2, 3, 4]
b[1:4] = b[3:4] + b[1:3]
print(b)

class Holder:
    def __getitem__(self, index):
        return [8, 9]
    def __setitem__(self, index, values):
        print("holder:", values)

h = Holder()
h[:] = h[1:] + h[:1]
