# JavaScript acceptance benchmarks

Six small programs that the JavaScript lane must run faster than Bun (ROADMAP §0).
Each is plain JavaScript: Node and Bun run the same file, and `bin/gizstack build` adds the script header itself.

| File | Measures |
| --- | --- |
| `fib.js` | Recursive calls of a global function, number arithmetic |
| `loop.js` | A counted loop with `*`, `+` and `%` on numbers |
| `obj.js` | One million object literals in an array, then property reads |
| `map.js` | `Map.set` and `Map.get` with concatenated string keys |
| `str.js` | Appending one character at a time to a string |
| `rx.js` | `RegExp.prototype.exec` with captures, then `parseFloat` |

```sh
bin/gizstack run bench/compiler/js/accept/run.giz            # all six
bin/gizstack run bench/compiler/js/accept/run.giz rx obj     # some
```

The runner builds each file with `--release`, runs the program, `node` and `bun` three times each under
`/usr/bin/time`, and prints the best wall time with its peak RSS. It exits 1 when a build fails or an output differs
from Node's. Use a quiet machine; for small changes compare instruction counts (`valgrind --tool=callgrind`) instead.

## Results

2026-10-14, commit 7f28765c, a build host (32 cores), 1-minute load 19.7 during the run. Best of 3 wall time, peak RSS.
The machine was shared, so treat differences under 0.02 s as noise.

| Benchmark | Gizlang | Node 22 | Bun | Same output |
| --- | --- | --- | --- | --- |
| fib | 0.09 s, 8 MB | 0.03 s, 48 MB | 0.01 s, 35 MB | yes |
| loop | 0.14 s, 7 MB | 0.06 s, 49 MB | 0.04 s, 35 MB | yes |
| obj | 0.39 s, 186 MB | 0.24 s, 150 MB | 0.12 s, 109 MB | yes |
| map | 0.23 s, 43 MB | 0.18 s, 79 MB | 0.16 s, 109 MB | yes |
| str | 0.05 s, 21 MB | 0.03 s, 57 MB | 0.01 s, 42 MB | yes |
| rx | 0.18 s, 59 MB | 0.03 s, 51 MB | 0.03 s, 57 MB | yes |
