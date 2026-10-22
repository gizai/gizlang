z = complex(1, 2)
w = 3 - 4j
print(z, w, z + w, z * w, z / w, -z, abs(w), z.conjugate())
print(z == complex('1+2j'), 2j ** 2, complex(2.5), 1j, hash(complex(3, 0)) == hash(3))
print(z.real, z.imag, (1 + 0j) == 1, complex(' (1-2.5j) '), bool(0j))
