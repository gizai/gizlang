---
description: Run JavaScript, TypeScript and Python programs on the Gizlang VM, with npm packages, Node's modules and Python's standard library.
aliases: /docs/guide/typescript /docs/guide/python
---
# JavaScript, TypeScript and Python

The `giz` command also runs JavaScript, TypeScript and Python programs. They run on one VM (`vm/`): an interpreter and
a JIT that both languages share. You need no Node.js and no Python install.

## Run a program

```sh
giz run main.ts          # also .js, .mjs, .cjs and .py
giz main.py ARG...       # the short form
giz python -c CODE       # Python's own command line: -c, -m MODULE, a script, -, and its options
```

The first run builds the VM and caches it, as it caches any program. VM flags, such as `--no-jit`, go before the
file. The flags are listed in [the VM internals](../internals/vm.md#1-run).

## Build one executable

```sh
giz build main.ts -o app
```

The result is the VM with the files of your project: the folder of the nearest `package.json` at or above the script,
else the script's folder. The first start unpacks the project into the cache and runs the entry there, so `require`,
`node_modules` and file reads find the project as it was built.

## JavaScript and TypeScript

- Modules resolve as in Node: `package.json` `main`, `exports` and `imports`, `node_modules`, `.ts` files, JSON
  modules, CommonJS and ES modules.
- `eval` and `new Function` work. A syntax error names the file and the line.
- Node's own `lib/` runs on the VM. It starts at the first built-in `require`, or at the first use of a Node global
  (`process`, `Buffer`, `URL`, `fetch`), so a plain script does not pay for it.
- A `.ts` file runs with its types removed. Decorators follow TC39 2023.
- `using`, `await using`, `DisposableStack` and `AsyncDisposableStack` work.
- `Intl` formats for `en-US` only: numbers, dates (UTC and fixed offsets), plural rules, relative times, lists,
  collation, segments, locales and display names. `Temporal` and `ShadowRealm` are not there.

Add an npm package to a project with its exact version. Installation scripts never run:

```sh
giz get . npm:semver@7
```

```typescript
import semver from "semver";
console.log(semver.satisfies("1.2.3", "^1.0.0"));
```

## Python

- `giz python` takes CPython's command line (`-c CODE`, `-m MODULE`, a script or `-`). It takes CPython's options,
  such as `-I`, `-u` and `-X`, but most of them have no effect. `sys.executable` is a launcher in the cache that runs
  `giz python`, so `subprocess.run([sys.executable, ...])` runs Python again.
- `sys.path` is the script's folder, then `PYTHONPATH`, then the `site-packages` of `$VIRTUAL_ENV` or of the nearest
  `.venv` above the script, then the standard library of CPython 3.15, which the toolchain ships (a source checkout
  fetches it once into the cache). Python needs no system Python, git or compiler.
- Python source (your program, the standard library and site-packages) runs on the VM. The hot C modules (`sys`,
  `math`, `itertools`, `_json`, `_sre`, `_struct` and others) are native in the VM.
- Any other C module, such as a wheel's `.so` or pydantic-core, runs in CPython 3.15 through a bridge. The VM loads
  it at the first such import.

## Call them from Gizlang

A Gizlang program calls JavaScript, TypeScript and Python modules in its own process with `gizvm`. There is no
separate Node or Python process and no serialization through a pipe: a call costs about 0.7 µs.

```ts title="shapes.ts"
export interface Shape { kind: "square" | "circle"; size: number; }
export function area(s: Shape): number { return s.kind === "square" ? s.size * s.size : Math.PI * s.size * s.size; }
```

```python title="stats.py"
def mean(values):
    return sum(values) / len(values)
```

```gizlang title="polyglot.giz"
// Run it in the folder of shapes.ts and stats.py: giz polyglot.giz
import {System} from "gizlang:system";
import * as Vm from "gizvm";
import {Value} from "gizvm";

function main(sys: System): void {
    try { run(sys); } catch (e) { print(`failed: ${e}`); }
}

function run(sys: System): void throws string {
    const shapes = Vm.javascript(sys).load("./shapes.ts");
    const square = Value.map(["kind", "size"], [Value.text("square"), Value.float(3.0)]);
    print(`area ${shapes.call("area", [square]).toFloat()}`);

    const stats = Vm.python(sys).load("./stats.py");
    const scores = Value.list([Value.integer(3), Value.integer(5), Value.integer(10)]);
    print(`mean ${stats.call("mean", [scores]).toFloat()}`);
}
```


```text output
area 9
mean 6
```

- **Realms.** `Vm.javascript(sys)` and `Vm.python(sys)` give the realm of each language. Every call of them gives the
  same realm.
- **Modules.** `realm.load(spec)` loads a module: a path (`./shapes.ts`), an npm package of the project (`semver`), a
  Node module (`node:path`) or a Python module (`json`). `realm.module(name, source)` loads a module from text.
- **Calls.** On a module or an object: `call(name, args)`, `callNamed(name, args, names, values)` for Python keyword
  arguments, `get(name)`, `construct(args)` for `new`, and `invoke(args)` on a function value.
- **Values.** `Value.text`, `Value.integer`, `Value.float`, `Value.boolean`, `Value.binary`, `Value.list`,
  `Value.map` and `Value.none()` make arguments; they are copied in. `toText`, `toInt`, `toFloat`, `toBool`,
  `toBytes`, `toList`, `toTexts`, `toFloats` and `field(key)` read a result. An object or a function stays in its realm
  as a handle; `release()` frees it.
- **Errors.** Every call `throws string`: a JavaScript exception or a Python traceback is the text. Use `try`.
- **Async.** A `Promise` or a Python coroutine is awaited before the call returns.

`giz bind FILE.d.ts` writes typed Gizlang functions for the declarations of an npm package, so a program calls
`satisfies(sys, "1.2.3", "^1.0.0")` with checked types instead of naming the function as text.

A Python C module (a wheel's `.so`) runs in CPython 3.15, which the toolchain ships as `libgizpython` (a source checkout
builds it once on the first run of a `.py` program). The shipped one has `zlib` and `sqlite3`. It lacks `ctypes`, `bz2`
and `lzma` today, and `uuid` uses its pure-Python code: the release's sysroot has no libraries for them.

## Conformance

The suites run on a release build of the VM, one process per test (`bench/compiler/conformance`: `conformance test262
run` and `conformance cpython run`, each with `--engine` set to the VM).

| Suite | Tests | Passed | Rate |
| --- | ---: | ---: | ---: |
| test262, all | 53,616 | 29,975 | 55.9% |
| test262 without `Temporal` and `ShadowRealm` | 46,908 | 29,974 | 63.9% |
| CPython 3.15 `Lib/test`, all test cases | 19,048 | 11,988 | 62.9% |
| CPython 3.15 `Lib/test`, cases that ran (not skipped) | 17,244 | 11,988 | 69.5% |

The CPython row is gizlang e688a82, a release build copied before the run, 6 jobs. A test's subprocesses run that
build (`sys.executable` is a launcher of `--engine`). A module that runs out of its time counts its unreported tests
as failed, so a loaded host lowers the number a little.

## Speed

Each program runs as a whole process, best of 3. Ratio is the reference time divided by the VM time: above 1, the VM
is faster.

| Program | Reference | Ratio |
| --- | --- | --- |
| loop.js, obj.js, prop.js, method.js | Bun 1.3.11 | 1.23 to 1.81 |
| fib.js | Bun 1.3.11 | 0.80 |
| fib.py, loop.py, nbody.py, attr.py, method.py | PyPy 7.3.20 | 1.10 to 1.90 |
| An empty program (start and exit) | Bun, PyPy | 1.33 (JS), 5.40 (Python) |
| callbacks.js, classes.js, closures.js, collections.js, json.js, strings.js | Bun 1.3.11 | 0.60 to 0.85 |
| chaos.py, deltablue.py, go.py, nqueens.py, raytrace.py, richards.py | PyPy 7.3.20 | 0.40 to 1.30 |

The first rows are small loops; fib.js is a recursive call. The last two rows are real programs: there the VM is
slower today, except go.py and deltablue.py.

Each program and its number are in [the VM internals](../internals/vm.md#5-performance).
