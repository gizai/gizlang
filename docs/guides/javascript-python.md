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

A Gizlang program calls JavaScript, TypeScript and Python code in its own process. You write no glue code and no
build setup: `giz` synthesizes the bridge module and calls the function in-process on the VM.

Put the file beside the program and import it directly:

```ts title="shapes.ts"
export function area(size: number): number { return size * size; }
export function greet(name: string): string { return "hello, " + name; }
```

```python title="stats.py"
def mean(values: list[float]) -> float:
    return sum(values) / len(values)

def double_it(n: int) -> int:
    return n * 2

FACTOR: int = 10
```

```javascript title="math.js"
export function add(a, b) { return a + b; }
export const PI = 3.141592653589793;
```

```typescript gizlang run title="polyglot.giz"
import {area, greet} from "./shapes.ts";
import {mean, double_it, FACTOR} from "./stats.py";
import {add, PI} from "./math.js";
import {Value} from "gizvm";

function main(): void {
    // Typed TypeScript and Python functions use native Gizlang types directly:
    print(`area: ${area(4.0)}`);
    print(greet("TypeScript"));
    print(`mean: ${mean([10.0, 20.0, 30.0])}`);
    print(`double: ${double_it(21)}, factor: ${FACTOR}`);

    // Untyped JavaScript functions accept and return dynamic Value handles:
    const sum = add(Value.float(1.0), Value.float(2.0)).toFloat();
    print(`sum: ${sum}, PI: ${PI}`);
}
```

```text output
area: 16
hello, TypeScript
mean: 20
double: 42, factor: 10
sum: 3, PI: 3.141592653589793
```

- **In-process calls.** Calls execute within the VM heap without pipe serialization. The first call loads the module.
- **Automatic type mapping.** TypeScript type annotations (`number`, `string`, `boolean`, `number[]`) and Python type hints (`float`, `int`, `str`, `bool`, `list[float]`) are mapped to Gizlang types (`f64`, `string`, `bool`, `Vec<f64>`, etc.).
- **Dynamic values.** Untyped JavaScript parameters and returns use `Value` from `gizvm`.
- **Top-level constants.** Exported constants (`export const PI = ...`, `FACTOR: int = 10`) are imported with their static values.
- **Low-level Realm API.** For dynamic module reflection, npm packages (`semver`), or Node builtins (`node:path`), `Vm.javascript(ambient())` and `Vm.python(ambient())` from `gizvm` remain available for raw reflective manipulation.

### Using npm and pip packages

You can use third-party packages installed via npm or pip directly through imported script files:

1. **npm packages & Node builtins**: Add an npm package with `giz get . npm:semver@7`. Use it in a TypeScript or JavaScript file, and import that file directly from Gizlang:
   ```ts title="version.ts"
   import semver from "semver";
   export function checkVersion(ver: string, req: string): boolean {
       return semver.satisfies(ver, req);
   }
   ```
   ```gizlang title="npm-app.giz"
   import {checkVersion} from "./version.ts";
   console.log(checkVersion("1.2.3", "^1.0.0")); // true
   ```

2. **pip packages & Python standard library**: Python files resolve packages from the nearest virtual environment (`.venv` or `$VIRTUAL_ENV`), `site-packages`, and CPython 3.15 standard library:
   ```python title="calc.py"
   import math
   def hypot(x: float, y: float) -> float:
       return math.hypot(x, y)
   ```
   ```gizlang run title="python-app.giz"
   import {hypot} from "./calc.py";
   console.log(hypot(3.0, 4.0)); // 5.0
   ```

   ```text output
   5
   ```

### Shared libraries (.so) and C extensions

- **Python C extensions (.so wheels)**: Native Python C extension modules (compiled `.so` shared objects inside wheels, such as pydantic-core, zlib, sqlite3) run seamlessly in CPython 3.15 through `libgizpython`. The VM automatically loads the extension on its first import inside Python code.
- **C/C++ shared libraries (.so / .dylib)**: To call native system shared libraries from Gizlang, write a 2-line header with `#pragma comment(lib, "NAME")` or declare them directly with `declare function ... from "NAME"` as described in [the C/C++ guide](c-cpp.md#use-a-c-library).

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
