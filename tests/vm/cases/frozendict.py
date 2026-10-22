# frozendict (3.15, PEP 814); the expected output is written by hand (the reference CPython is 3.12).
fd = frozendict(a=1, b=2)
print(fd, len(fd), fd['a'], 'b' in fd, list(fd), fd.get('z', 0))
print(fd == {'a': 1, 'b': 2}, hash(fd) == hash(frozendict({'b': 2, 'a': 1})))
print(fd | {'c': 3}, frozendict(), frozendict.fromkeys('xy', 0))
try:
    fd['a'] = 5
except TypeError:
    print('immutable')
print({fd: 'key'}[frozendict(a=1, b=2)], type(fd).__name__)
