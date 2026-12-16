---
description: Every difference between Gizlang and TypeScript, on one page.
---
# Gizlang for TypeScript programmers

Gizlang uses the spelling of TypeScript. This page shows only the differences. TypeScript
features that are not on this page are compile errors. They never get a different meaning.
`giz check FILE` gives the line, the rule and usually the fix.

This page is about Gizlang source: `.giz` files and the `.ts` files of a Gizlang project. Every form of both compiles to
static native code. A `.ts` file also runs unchanged on Node, Bun and Deno, so it holds only the forms whose result is the
same there ([TypeScript files](#typescript-files)). Any other `.ts`, `.mts` or `.cts` file, npm's, keeps its TypeScript
meaning on the JavaScript compatibility engine ([COMPILER: JavaScript entry](../internals/compiler.md#javascript-entry)).

**Statements** may leave out `;` before a line break, a `}` or the end of the file, as TypeScript inserts it. The
statements at the top level of a file run in order as its `main`; such a file has no `function main`.

**Types.** `i64` and `f64` (`number` is `f64`), `u64`, `bool`, `string`, `bytes`, `Vec<T>`
(`T[]`). A `string` is UTF-8. Its `.length` and its indexes count UTF-16 code units, as in TypeScript; `s.byteLength` and the
`byte*` members count bytes. A string never holds half of a surrogate pair: for `"😀"` (two units) `charAt(1)`,
`slice(0, 1)` and `slice(1)` are `""` where TypeScript gives a lone surrogate, `split("")` gives one item, not two, and
`"x".padStart(2, "😀")` is `"x"`. `length` (2), `charCodeAt` and `indexOf` give TypeScript's numbers. The one implicit conversion is an integer
where a `number` is expected (an argument, a return, an assignment, or beside a number in an operation): it is that
number, exact up to 2^53. Use `i64(x)` for the other way, and `string(x)` (a number or bool as text). Integer `/`
truncates. An untyped integer literal is an `i64` unless its uses make it a number: `let sum = 0` that later adds a
fraction or a `number`, and a class field `n = 0` that a method returns as a `number`. `%` of numbers is the
remainder, as in TypeScript. `a ** b` (and `**=`) is `a.pow(b)`: libm pow on `f64`, exact on `i64` (`b >= 0`, overflow is a fault);
in a .ts file `a ** b` of an integer is the number's power, as in JavaScript (`2 ** 53 + 1` is 2^53). There a Uint8Array
element is a number both ways: `const n: number = b[i]`, `b[i] / 16` divides to a fraction, and `b[i] = n` drops a
fraction (a value outside 0-255 is a fault).
Overflow and bad indexes stop the program: they are faults, not values. `===` compares content: scalars, strings, and
the fields of records, unions and Vecs. `===` on class instances (`Ref` values) compares identity. Records with hidden fields, views and functions have no `===`.

**Records and unions** are values. Assignment copies them. They are never shared: where TypeScript would show a change of a copy through another name (`const b = a; b.x = 1;`, or `m = a; m.x = 1;` with `a` read after), the compiler refuses it and names a class, which is shared. A change of a value that is no place (`(c ? a : b).push(x)`, `made().push(x)`) is refused too: it would change a copy that no one reads. An operator on a
record calls its method of that name: `a + b` is `a.add(b)` (`- * / ** < <= > >= -x`: sub mul div pow lt le gt ge neg).
```typescript gizlang
type Line = { sku: string; qty: i64; };
type Status = | { kind: "open"; } | { kind: "paid"; amount: i64; };

function main(): void {
    const s = Status.paid(5);                  // or an object literal with an expected type
    const line: Line = { sku: "A1", qty: 1 };
    const l2 = { ...line, qty: 2 };            // spread a value
    const xs = [1, 2];
    const ys = [3];
    const all = [0, ...xs, 9, ...ys];          // join vectors in order: [0].concat(xs).concat([9]).concat(ys)
    console.log(`${s.kind === "paid"} ${l2.qty} ${all.length}`);
}
```
A `let` local changes in place at any path: `o.lines[i].qty = 3; o.lines.push(l);`. A
function changes the value of its caller only through a `mut` parameter:
`function add(o: mut Order, l: Line)`. An inner scope cannot declare a name again
(`E_SHADOW`). You cannot assign to a `const`. `let x: T;` declares a local with no value yet: an optional type starts
`undefined`, any other type its zero value (`0`, `""`, `false`, `[]`, an empty Map, a record of zero fields, whose
optional fields, functions too, are `undefined`), where TypeScript refuses a read before the first assignment. A
class instance has no zero value, so `let c: C;` is an error.

A `const` made from an object or array literal can change one step in: `o.f = x`, `v[i] = x`, `v.push(x)`. This is
allowed only when nothing else holds the value: no other name, argument or lambda. A `return` or a spread may hold it.
Otherwise the `const` stays constant, because a copy would not see the change that TypeScript shows.

An object spread can call a function. The call runs once. It must be the first
expression that runs in the statement and must run unconditionally. The compiler
rejects a call spread when holding it before the statement would change this order.

**Classes** are objects, as in TypeScript: every name of an instance shares it, and `===` compares identity. A constructor sets its fields in any order, an initialized one before one with no initializer too. The rules are in [LANGUAGE: Classes](language.md#classes). `extends` and `abstract` are refused.

**`using x = e;`** disposes `x` at every exit of its block, as in TypeScript 5.2. `[Symbol.dispose]()` is the method `dispose`, and every resource of the SDK ends with `dispose()` (a `Stream`, a `Database`, a `Cell`), so `using` takes any of them. `await using` and `Symbol.asyncDispose` are refused, and the value is never `null`.
```typescript gizlang
class Counter {
    constructor(private count: i64) {}
    add(n: i64): void { this.count += n; }
    get value(): i64 { return this.count; }
}

function main(): void {
    const c = new Counter(1);
    const d = c;
    d.add(2);
    console.log(`${c.value}`);   // 3
}
```
**Enums** and literal unions work as in TypeScript; the rules are in [LANGUAGE: Enums, literal unions and tuples](language.md#enums-literal-unions-and-tuples). `Color[6]` is `"Blue"` for `enum Color { Red, Green = 5, Blue }`.

An **untagged union** `A | B` (`string | number`, `string[] | boolean`) holds a value of one of its members. A value
of a member's type is one where the union is expected, an integer is a `number` there, and a `T | undefined` of a
member is one where `A | B | undefined` is expected. `${x}` and `String(x)` of a union are the text of its member.
`typeof x === "string"` (or `!==`) narrows `x` to that member,
as `kind` narrows a union: inside the `if`, and after an `if` that returns, once one member is left. `typeof` names
`"number"`, `"boolean"`, `"string"` or `"object"` (every other type), so two members of one name (`number | i64`, two
records) are an error: use a union with `kind`. `typeof x` is only compared with a name. In a `.ts` file
`x instanceof T` is whether the type of `x` is `T`, which the compiler knows: a type has no subtypes, and the
`catch (error)` of a function that throws `Error` holds one.

A **tuple** `[A, B]` (up to six items, labels allowed) is `Tuple2<A, B>` of gizlang/core. `[a, b]` makes one where it is
expected, and where nothing is expected its items have different types (`new Map([["a", 1]])`); integers beside a
fraction (`[3, 1.5]`) are a `number[]`. `t[0]` reads an item.
`const [a, , c] = t;` binds items of a tuple or a Vec.

**`async` and `await`**: as in TypeScript, a call of an async function gives its `Promise<T>` at once, and its body runs
as a task of its own (gizlang/task `Promise`). The body is suspended where it waits (`await`, `sleep`, I/O), so calls
made one after another run at once. `await p` suspends the calling task until `p` settles: its value, or its rejection
thrown. `await v` of a value that is not a Promise is `v`, as in TypeScript: a program for Node and Bun awaits the SDK's
I/O (`await db.query(...)`), which is a Promise there and a value here. On Node and Bun a record of the SDK with a text
`message` (a `SqlError`) is an `Error`, so `e instanceof Error` holds there as here. A body that throws rejects its Promise; `Promise<T, E>` (or `: Promise<T> throws E`) names the rejection, and a
Promise with no rejection is `Promise<T, never>`. A fault in the body is a fault of the awaiter. `Promise.all(ps)` and
`Promise.resolve(x)` are gizlang/task's `all` and `resolved`. `new Promise(resolve => ...)` (and
`new Promise<T>((resolve, reject) => ...)`) runs its executor, then the timers until it resolves:
`await new Promise(r => setTimeout(r, 100))` waits 100 ms. A call of `reject` rejects it, and an async function that
returns `new Promise(...)` gives that Promise's value. The body runs at the call up to its first wait, so a call that is never awaited still runs.
`return f();` in a `void` function is `f(); return;`.

**Timers**: `setTimeout(f, ms)` and `setInterval(f, ms)` give an id for `clearTimeout` and `clearInterval`. A timer runs
after the code before it, in the order the timers are due: while a `new Promise` waits, and when a `void` main ends.

**Module-level `let`** is state of the module, such as `let count = 0;` or `let names: string[] = [];`.
- Its functions read and assign it. Its initializer runs at its first use; in a file with top-level statements, it runs
  where it is written, as the statements run in order.
- An assignment, a changing method (`names.push(n)`) or an element assignment changes it. Only the functions of its own
  module reach it.
- Under `giz live` it keeps its value across code changes.

A **module `const`** of one literal is that literal at each use. Any other value (`const NAMES = ["a", "b"];`, an
object, a call) is computed once, at its first use (where it is written, in a file with top-level statements). No
assignment changes it, but a changing method or an element assignment does, as in TypeScript. Other modules read it too.

**`as`, `readonly`**: `e as T` is checked, as `e satisfies T` is (there is no unchecked cast). `as const` changes
nothing, and `readonly` on a field or a type changes nothing: a value is never changed through another name anyway.

**switch** reads a union by its `kind`. Write one `case` for each kind and `{}` for no action. A `switch`
that covers every kind needs no `default`. `status.kind === "paid"` (or `!==`) tests one case, and the compiler
checks the name.
```typescript gizlang
type Status = | { kind: "open"; } | { kind: "paid"; amount: i64; };

export function paid(status: Status): i64 {
    switch (status.kind) { case "open": { return 0; } case "paid": { return status.amount; } }
}
```
`status.kind === "paid"` also narrows a `const` or parameter, so `status.amount` reads the case:
- in `if (status.kind === "paid") { ... }`;
- after `if (status.kind === "open") { return ...; }`, once one case is left (each such `if` rules out its case).

Tests joined by `&&`, `||` and `!` narrow too. In `status.kind === "paid" && status.amount > 0`, the right side sees
`status` paid. After `if (status.kind === "open" || status.amount < 0) { return ...; }`, `status` is paid.
Inside one expression (`?:`, `&&`, `||`, `?.`) a `let` narrows too, because no assignment can run there.
An `if` block narrows only a `const` or parameter.

In a `.ts` file, `p.f !== undefined` narrows the optional field `p.f` (or `p.f.g`) to its value: in the `if` block and in
the tests after it in `&&`, unless the block assigns the field or a part of its path. As in TypeScript, a call in the
block does not end the narrowing. Each narrowed read is checked when it runs: if a call or another name cleared the
field, the read fails with `R004`, where Node would go on with `undefined`.

A `while (true)` (or `for (;;)`) with no `break` does not end, so a function needs no `return` after it.

**Numbers as JavaScript reads them**: `&`, `|`, `^`, `<<`, `>>`, `>>>` and `~` of numbers work on their 32 bits, as
in JavaScript (`(h ^ c) >>> 0`, `Math.imul(a, b)`). A number indexes an array or a string (`xs[n]`): one with a fraction
faults. `Number(x)` of a number is that number.

**Statements**: `do { … } while (c);` runs its block once before the first test.

**TypeScript forms** that lower onto the forms above:
- `` `n=${n}` `` is `"n=" + string(n)`. A hole takes what `string(x)` takes. The text may hold
  newlines; `` \` `` and `\$` are the characters.
- `c ? a : b` runs only the branch it picks.
- `x ?? y` takes an `Option<T>` x (TypeScript's `T | undefined`). It gives the value of x when there is one, else y.
  In a template hole or a `console.log` argument, y may have another type (`${u.age ?? "?"}`): either one prints.
- `x === v` with an `Option<T>` x and a `T` v holds when x has the value v (`x.contains(v)`); `x !== v` is its negation.
  y runs only then.
- `switch (x) { case a: case b: ...; break; default: ... }` is an `if (x === a || x === b)` chain.
  A case ends with `break`, `return` or `continue`, or is the last. There is no fall-through
  into a case with statements, and `break` leaves the switch only at the end of a case.
- A `switch (u.kind)` whose cases name every case of the union, each ending in `return`, needs no `default`. It also
  needs no `return` after it, as in TypeScript. A missed case is E_RETURN.
- `x => e` and `(a, b) => e` take their parameter types from the expected function type.
- `if (c) f();`, `else g();` and loops take one statement without braces. `a ||= b`, `a &&= b`.
- An integer literal beside an `f64` is an `f64`: `x / 2`, `n === 0`.
- A string beside a number or bool in `+` joins its text: `"n=" + 5`. An Option, a string or a number is a test as in
  TypeScript (`if (user)`, `!name`, `n ? a : b`): it holds when the value is present, not `""` and not 0, and it narrows.
  `a - b || c` of numbers gives a when it is not 0, else c.

**Errors** work as in TypeScript, with the type in the signature: `function f(x: T): R throws E`. The rules are in [LANGUAGE: Errors](language.md#errors). In a `.ts` file every failure is also an `Error`, as JavaScript sees each rejection: a function that throws `Error` may call one that fails with another type, whose `toError()` gives the Error (gizlang/core `Failure`; `SqlError` is one, named "SqlError"). One difference: a call that fails in a function without `throws` is a fault (R004) unless a `try` block catches it. The failure does not go on to the caller, as it does in TypeScript.
```typescript gizlang
function half(n: i64): i64 throws Error { if (n % 2 !== 0) { throw new Error(`odd: ${n}`); } return n / 2; }
function quarter(n: i64): i64 throws Error { return half(half(n)); }
```
A value that may be absent is an `Option<T>`: the value itself, or `undefined`. `try e` is described in [LANGUAGE: Errors](language.md#errors).
```typescript gizlang
import {Option} from "gizlang/core";

type Line = { sku: string; qty: i64; };

function find(id: string): Option<Line> {
    if (id === "") { return undefined; }
    return { sku: id, qty: 1 };
}
export function total(id: string): Option<i64> { const o = try find(id); return o.qty; }
```
Use `opt ?? fallback`, `f().valueOr(fallback)` for a call that throws, and `x!`. `x!` faults when
the value is absent.

**Loops**: `for (const x of v)` (`for (let x of v)` when the body assigns `x`), `for (const i of range(0, n))`, `for (let i = 0; i < n; i++)` (a `continue` runs the
update first), `while`, `break`, `continue`. `i++`, `i--`, `++i` and `--i` are statements, not values.
`for (const [k, v] of m)` and `for (const { a } of xs)` destructure each element. A `Map` gives its `[key, value]`
entries and a `Set` its values, in insertion order. A label (`outer: for (...)`) names the loop that
`break outer;` and `continue outer;` leave. `a ??= b`, `a ||= b` and `a &&= b` assign as in TypeScript. A parameter
with a literal default and no type (`greeting = "hi"`) has the literal's type. `${x}` of an optional prints its value
or `undefined`.

**Optional values**: the rules are in [LANGUAGE: Types and values](language.md#optional-values). `x?: T` and `T | undefined` are `Option<T>` of `gizlang/core`, with no import.

**Destructuring**: `const { a, b: c } = e;` and `const [a, , c] = e;` (also with `let`) and a parameter `{ x, y }: Point`
bind fields or items; `e` runs once. A last parameter `...xs: T[]` takes the rest of the arguments as one array, and
`f(...v)` passes an array whole. `let a = 0, b = 1;` declares both. Numbers take `_` between digits: `1_000_000`.

**Interfaces** of fields (`interface User { id: i64; email?: string; }`) are record types, as `type User = { ... }`.
Interfaces of methods are the interfaces of TypeScript, with `self: Self` written first. As a type,
an interface holds any value that implements it. Arrow functions `(x: T): R => { ... }`
capture `const` values by value. A `let` that an arrow function names is shared, as in TypeScript: a change on
either side is seen by both, and each pass of a loop has its own; a changing method of it in an arrow
(`v => seen.push(v)`, `() => cursor.next()`) changes the shared `let`. A block body with no `return` of a value is
`void`, and so is an arrow of no result type where a `void` function is expected: its value is dropped. Function types `(x: T) => R` and `=> void` are value types:
fields, `Vec` elements, parameters and results. An arrow may take fewer parameters than the function type it is given,
as in TypeScript: `() => 7` where `(n: i64) => i64` is expected ignores `n`.

A module constant that is an arrow function (`const inc = (x: i64) => x + 1;`) is a function declaration.

**Console**: `console.log(a, b)` (also `info`, `debug`, `trace`) prints its arguments joined by spaces, and
`console.error` and `console.warn` print them on standard error. An `async` function may return `Promise<void>`.

**Process globals** are gizlang/node's, with no import and no System parameter:
- `fetch(url)` and `fetch(url, { method, body })` give a response with `status`, `ok`, `headers`, `text()` and `json()`;
  a URL that is not http or https, or a failed request, throws an `Error`.
- `process.argv` (the arguments from index 2), `process.env.NAME` (`undefined` when it is not set), `process.cwd()`,
  `process.platform` and `process.exit(code)`.
- The Web platform's `URL`, `URLSearchParams`, `Request`, `Response`, `Headers`, `TextEncoder`, `TextDecoder`,
  `Uint8Array`, `performance` and `Date` (`Date.now()`), as values with `new` and as types (`new Uint8Array(n)` is n
  zero bytes); `Response.json(data, init)` (a JSON answer); `decodeURIComponent` (a URIError for a malformed escape).
- `import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs"` (also `"fs"`), and `readFile` and
  `writeFile` from `"node:fs/promises"`, read and write text files; `statSync` (`isDirectory()`, `isFile()`, `size`,
  `mtimeMs`), `readdirSync` (names), `mkdirSync` (`recursive`), `renameSync` and `rmSync` (`recursive`, `force`) handle
  entries; `watch(folder, listener)` hears each entry that changes, on a task of its own, until `close()`. A failure
  throws an `Error` that names the path.
- `node:path` (`join`, `resolve`, `dirname`, `basename`, `extname`, `relative`, `isAbsolute`, `sep`), `node:url`
  (`fileURLToPath`, `pathToFileURL`), `node:crypto` (`createHash` of sha1, sha256, sha384, sha512 and md5 with
  `update` and `digest("hex" | "base64")`, `randomBytes`) and `node:zlib` (`gzipSync`, `brotliCompressSync`) are
  gizlang/node's too; `process.pid` is the process's number. `gizlang/crypto`, `gizlang/security` and `gizlang/text` have
  the same names on giz and on these hosts: their primitives are `node:crypto` and WebCrypto (the Node leaves of
  `sdk/node/`), and argon2id and bcrypt are generated from their one `.giz` form.
- `Math.random()` gives a number in [0, 1).

They have the process's authority, as a C declaration has. A package module whose manifest limits its `imports` gets
none of them (`E_MODULE`): it takes a `System` parameter (gizlang/system) instead.

**Built-in methods** need no import, as in TypeScript. A lambda takes its parameter types from the
method, with no annotation, and compiles to a direct call.
- Arrays: `v.filter(f)`, `v.map(f)`, `v.find(f)` (an `Option`), `v.findIndex(f)` (-1 when none),
  `v.some(f)`, `v.every(f)`, `v.count(f)`, `v.reduce((acc, x) => ..., init)`, `v.includes(x)`,
  `v.indexOf(x)`, `v.at(i)` (an `Option`; -1 is the last), `v.concat(w)`, `v.slice(a, b)` and `v.slice(a)`, `v.push(x)`
  (in place; as a value, the new length), `v.forEach(f)`,
  `v.pop()` and `v.shift()` (an `Option`, in place), `v.join(sep)` (numbers and bools too), `v.sumBy(f)`,
  `v.findLast(f)`, `v.findLastIndex(f)`, `v.lastIndexOf(x)`, `v.flat()`, `v.flatMap(f)`, `v.toReversed()`,
  `v.with(i, x)`, `v.toSpliced(i, n, ...items)`, `v.keys()`, `v.entries()`; in place on a `let`: `v.reverse()`,
  `v.splice(i, n, ...items)` (gives the removed items), `v.unshift(...items)`, `v.fill(x)`.
- `v.toSorted(compare)` and `v.sort(compare)` (in place, on a `let`) take a TypeScript comparator, negative when `a` goes
  first (`(a, b) => a - b`, `a.name.localeCompare(b.name)`), or a bool `before(a, b)`, true when `a` goes first.
- `new Map<K, V>()` with `set`, `get` (an `Option`), `has`, `delete`, `size`, `keys`, `values` and
  `merge`; `new Set<K>()` with `add`, `has`, `delete`, `size` and `values`. `new Map([[k, v], ...])` and
  `new Set([a, b])` start with those items, and `[...s]` spreads a Set (or a Map's values) as it spreads a Vec.
  `new Map()` takes its type arguments from the type expected. `m[k]` is `m.get(k)` and `m[k] = v` is `m.set(k, v)`.
- `Array.from(x)` makes a Vec of a Vec, a Set, a Map's values or a string's characters (as `for...of` reads them), and `Array.from({ length: n }, (_, i) => f(i))` makes
  `n` items.
- A regex literal `/a+b/u` is a gizlang/regex `Regex` (`test`, `exec`, `matchAll`, `replaceAll`, `split`), with no
  import. A pattern that does not compile faults when it runs. `re.exec(s)` is the match and its groups' text, `undefined`
  for a group that took no part and `null` for no match; a literal keeps no `lastIndex`, so each search starts at 0.
  `s.replace(re, (all, a, b) => …)` and `replaceAll` call the function with the match and up to three groups (`""` for
  a group that took no part), `s.matchAll(re)` gives each match with its groups, and `s.split(re)` splits at each match.
- `JSON.stringify(x)` writes any value whose type is known: a record as an object of its fields (an `undefined` field
  is left out), a union's case with its `kind`, an untagged union's case as its value, a Vec as an array, a
  `Map<string, V>` as an object and `undefined` as `null`. `JSON.stringify(x, null, n)` indents. `JSON.parse(s)` reads
  the type expected (`const u: User = JSON.parse(s);`): a missing field is an error unless its type takes `undefined`,
  an unknown field is skipped, a record also reads from an array of its fields in order (`[3, 4]` for a `Point`, as
  data files write points), and a wrong value throws a gizlang/json `JsonError`. JSON holds no code: a field of a
  function type (or an optional or a list of one) is left out when written, and starts undefined or empty when read,
  so a record of data and the code that uses it reads from a data file. Where no type is expected it reads a
  `Json` value, which reads as in TypeScript: `o.x`, `o["x"]` and `o[i]` (null when missing), and it prints as JSON. A
  class instance is not written or read yet.
- A type with a `property(name)` method reads any member it does not have through that method, as an index signature
  does: `Json`'s `o.x` is `o.property("x")`, and `process.env.HOME` is the environment's.
- An object type `{ a: T; b?: U }` is a record of those fields; two of the same fields are one type. An object literal
  with no expected type has the record type of its fields, as TypeScript infers it: `const o = { a: 1 }`, and
  `c ? undefined : { a: 1 }` is an Option of that record. A method
  `{ reply(r: Request): Reply }` is a field of that function type, and an object literal's method `{ find(n: string):
  string { … } }` is a field of that function. `Uint8Array` is `bytes`. `View` and `MutableView`
  are names as any other (the memory views are Gizlang's only).
- `Record<K, V>` is `Map<K, V>`: an object literal where one is expected fills it (`{ "&": "&amp;", id: "x" }`, `{ [k]: v }`, `{}`
  empty), and `Object.keys`, `Object.values` and `Object.entries` of it are its keys, values and pairs. Over a record
  type, `Partial<T>` makes each field an `Option`, `Readonly<T>` is `T`, and `Pick<T, "a" | "b">` and `Omit<T, "a">`
  keep those fields or the others.
- `new X(...)` calls the function `newX(...)`. `new ns.X(...)` calls the exported `newX` of the module that `ns` names.
  A `const` made by `new` changes in place as one made by a literal does.
- A method with no other parameter also reads as a property: `m.size`.
- Strings: `indexOf`, `includes`, `startsWith`, `endsWith`, `split`, `replaceAll`, `trim`, `concat`,
  `padStart`, `toUpperCase`, `charAt`, `substring`, `localeCompare`, ... Numbers: `x.toFixed(digits)`.
- TypeScript's ambient functions: `Math.max(a, b, ...)`, `Math.min`, `Math.max(...values)` (gizlang/math `maxOf`),
  `Math.PI`, `Math.E` and the other `Math`
  functions (an integer argument is an `f64`; `Math.max` and `Math.min` of integers are integers), `Number.isInteger`,
  `Number.isNaN`, `Number.isFinite`, `String(x)`, `Object.keys(record)` (its field names), and `parseInt(s, radix)` and
  `parseFloat(s)`, which give an `Option` (`parseInt(s) ?? 0`) where TypeScript gives `NaN`. `console.log` and `${x}`
  print an `Option` as its value or `undefined`.
- Import the rest by name: `gizlang/text` (`parseI64`, a union by `kind`: `"ok"`, `"invalid"`, `"overflow"`,
  `parseF64`, an `Option`, and `fixed(x, digits)`) and `gizlang/math` (`floor`, `round`, `min`, `max`, `pow`, ...).

**Markup** is TSX that compiles to `Html` (`gizlang/html`). It is escaped by default.
```typescript gizlang
import {Html} from "gizlang/html";

type Todo = { id: string; title: string; done: bool; };
function Row(t: Todo): Html { return <li class="todo" data-k={t.id}>{t.title}<b if={t.done}>done</b></li>; }
type ListProps = { title: string; };
function List(p: ListProps, children: Html): Html { return <section><h2>{p.title}</h2>{children}</section>; }

export function page(todos: Vec<Todo>): Html {
    return <List title="Todos"><ul><template each={t of todos}>{Row(t)}</template></ul></List>;
}
```
Holes take text, numbers and `Html`. A `bool` attribute is present or absent. Markup has no
spread, `&&`, `? :` or `.map`. Use the directives of GHTML (`if={c}`, `each={x of xs}`), or `when`, `each` and
`raw(trusted)` in an expression. `h.text()` is the response body.

**Functions**: `function f(x: T): R { ... }`, and `: void` for no result. A function with no result type and no
`return` of a value is `void`.

**Programs**: statements at the top of a file are its program, as in a Deno or Bun script; its `const` and `let`
declarations stay the module's, which its functions read. A file with `function main()` runs main. A number that
`main` returns is the exit status of the process; nothing prints it. Declare a method as
`function Order.total(self: Order): i64` and call it as `o.total()`. The compiler infers effects.

**Tests** use gizlang/test, with the API of vitest: `import {test, expect} from "gizlang/test"`, `test("name", () =>
{ ... })` (or `it`, in `describe` groups, with hooks, `.each` rows and modifiers) at the top of a `*.test.giz` file
declares a test, and `expect(a).toBe(b)` and the other matchers are its assertions. `vitest` and `bun:test` import the
same module, so a test file written for them runs unchanged ([command line](../guides/command-line.md#test-a-program)).
`giz test FILE` runs them.

## TypeScript files

A `.ts` file outside `node_modules` can be Gizlang source. Give its nearest `package.json` a `gizlang` field
and use imports that resolve without npm packages. The
compiler compiles it statically, as a `.giz` file; it never goes to the JavaScript engine. A form that cannot compile
statically is a compile error. The same file runs on Node (`node app.ts`), Bun (`bun app.ts`) and Deno
(`deno run -A app.ts`) with no build; `giz run --on node app.ts` (or `bun`, `deno`) does the same, and `giz app.ts` runs
it as native code ([GHTML §10](ghtml.md#10-on-node-bun-deno-and-giz) for a GizApp app). A `.giz` file and a
`.ts` file import each other. A `.ts` file that imports an npm package is a bridge to npm, which runs on the
JavaScript engine ([JavaScript and Python](../guides/javascript-python.md#using-npm-and-pip-packages)).

A `.ts` file holds TypeScript syntax only, so a host strips its types and runs it. The forms below are refused with
`E_TYPESCRIPT`, whose message names the fix. Strings keep Gizlang's whole-character rule above: ranges and string-valued
unit reads can differ from Node and Bun when their boundary splits a surrogate pair.

| In a `.giz` file | In a `.ts` file |
| --- | --- |
| `function f(): T throws E` | `function f(): Throws<T, E>` |
| `function add(o: mut Order)` | `function add(o: Mut<Order>)` |
| `a / b` of two integers truncates | refused: give the operands the type `number`; `Math.trunc(a / b)` drops the fraction |
| `<<`, `>>`, `&`, `\|`, `^` of 64-bit integers | refused: JavaScript's bit operators are 32-bit |
| `a === b` of records or Vecs compares content | refused: write `equals(a, b)` (gizlang/core) |
| `a + b` of records is `a.add(b)` | refused: write the method |
| decorators, `enum`, `namespace`, parameter properties | refused: Node does not run them |
| `declare function f(): T` of a native function | refused: a native function belongs in a `.giz` file |

`i64`, `u64`, `i32`, `u32`, `i16`, `u16`, `i8`, `u8`, `f64`, `f32`, `f16`, `bool`, `bytes`, `Vec<T>`, `Throws<T, E>` and
`Mut<T>` need no import: `sdk/core/globals.d.ts` declares them for Node, Bun and editors, which read an `i64` as a
`number`. A program that runs here without a fault prints the same on Node and Bun; a program that faults here (an
overflow, a bad index) is wrong, and Node may give another value there.

A type-only import is `import type {T} from "..."` or `import {type T, f} from "..."`: Node fails at load on a type
name that a module does not export as a value. Imports name a package as Node resolves it: `gizlang/json`, `@giz/app`,
`@giz/model/model`, and `./lib.ts` with its extension. A `#name` import is the file that the nearest `package.json` names in
`"imports"`: giz takes its `"gizlang"` condition, else `"default"`, and Node, Bun and Deno take theirs, so one leaf
differs by host and the rest is one source (`"#leaf": { "gizlang": "./leaf.giz", "default": "./leaf.js" }`).
`export { f } from "./lib.ts"` and `export type { T } from "./lib.ts"` re-export, and `match`, `mut` and `effects` are
names in a `.ts` file.

## Gizlang `@Model.*` vs TypeScript `schema<T>()` parity

| Capability | Native Gizlang (`.giz`) | TypeScript (`@giz/app` `schema<T>()`) |
| --- | --- | --- |
| Primary key / identity | `@Model.Key`, `@Model.Identity` | `key()`, `identity()` |
| Concurrency version | `@Model.Version` | `version()` |
| Scalar types | `string`, `i64`, `f64`, `bool`, `Option<T>` | `text()`, `integer()`, `number()`, `flag()`, `{ optional: true }` |
| Enum / state machine | `"a" \| "b"`, `@Model.Transition("a", "b")` | `choice(["a", "b"], { transitions: [{ from: "a", to: "b" }] })` |
| Validation & search | `@Model.Min`, `@Model.Max`, `@Model.MaxLength`, `@Model.Pattern`, `@Model.Search`, `@Model.Trim` | `text({ min, max, maxLength, pattern, search, trim })` |
| Relations & indexes | `@Model.References`, `@Model.Unique`, `@Model.Index` | `{ references, unique, index }` |
| Access & Gate policy | `@Model.PublicRead`, `@Model.Access`, `@Model.Read`, `@Model.Write`, `@Model.Under`, `@Model.Within`, `@Model.By` | `schema(name, cols, { publicRead, access })` + column `{ read, write, under, within, by }` |
| Nested records | `ship: Address`, `opt?: Address`, `Vec<Variant>` | Native `.giz` only |
