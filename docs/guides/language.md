---
description: "Learn Gizlang if you know TypeScript, JavaScript or Go: a first program, then a tour of the language."
---
# Gizlang language guide

This guide is for developers who know TypeScript, JavaScript or Go. You do not need to know Gizlang.

- Part 1 is a tutorial. In approximately 15 minutes, you write, run and test a small program.
- Part 2 is a tour of the main features. Each section is short and has one example.

Every example on this page was compiled and run with the Gizlang toolchain. The output under each example is the real output.

> [!NOTE]
> **Strings are UTF-8 in memory, with TypeScript `.length` semantics.** Like JavaScript and TypeScript, `s.length`,
> `s.slice(...)`, and `s.indexOf(...)` count **UTF-16 code units** (e.g., `"한글".length === 2`, `"😀".length === 2`).
> For O(1) UTF-8 byte lengths and offsets (file I/O, protocols, parsers), use `s.byteLength`, `s.byteSlice(...)`, and
> `s.byteIndexOf(...)` (e.g., `"한글".byteLength === 6`, `"😀".byteLength === 4`).

# Tutorial: your first Gizlang program

In this tutorial, you write a small shopping cart program. It calculates a total and refuses a payment that is over a
budget. Then you add tests. You write TypeScript: Gizlang compiles it to a native program.

## Before you start

You need the `giz` command. To get it, refer to the [installation guide](../quickstart.md). To try a program without an
installation, use the [Playground](https://gizstack.com/play).

## Step 1: Hello, world

Make a file with the name `hello.giz`:

```typescript gizlang
console.log("Hello, Gizlang.");
```

Run it:

```sh
giz hello.giz
```

```text
Hello, Gizlang.
```

- The statements at the top level of a file run in order, as in a TypeScript script.
- `console.log` writes a line to the console.

## Step 2: A function and a type

Make a file with the name `cart.giz`:

```typescript gizlang
type Item = { name: string; price: number; qty: number };

function lineTotal(item: Item): number {
    return item.price * item.qty;
}

const pen: Item = { name: "pen", price: 3, qty: 2 };
console.log(`${pen.name}: ${lineTotal(pen)}`);
```

```sh
giz cart.giz
```

```text
pen: 6
```

- `type Item = { ... }` declares an object type with fixed fields.
- Each parameter and each result has a type. `number` is a number, as in TypeScript.
- A template literal (`${x}`) converts a value to text. Gizlang does not convert types in other places:
  `"a" + 1` is a compile error.

## Step 3: A list of items

Add `cartTotal` and change the last two lines:

```typescript gizlang
type Item = { name: string; price: number; qty: number };

function lineTotal(item: Item): number {
    return item.price * item.qty;
}

function cartTotal(items: Item[]): number {
    let sum = 0;
    for (const item of items) {
        sum += lineTotal(item);
    }
    return sum;
}

const items: Item[] = [{ name: "pen", price: 3, qty: 2 }];
items.push({ name: "pad", price: 5, qty: 1 });
console.log(`${items.length} items, total ${cartTotal(items)}`);
```

```text
2 items, total 11
```

- `Item[]` is an array of `Item` values.
- `let` declares a variable that you can change. `const` declares a name that you cannot assign again.
- `items.push(x)` adds `x` to the array.

## Step 4: Errors

A function fails with `throw`. The caller catches the error with `try` and `catch`. Add a `checkout` function and a
`report` function:

```typescript gizlang
type Item = { name: string; price: number; qty: number };

function lineTotal(item: Item): number {
    return item.price * item.qty;
}

function cartTotal(items: Item[]): number {
    let sum = 0;
    for (const item of items) {
        sum += lineTotal(item);
    }
    return sum;
}

function checkout(items: Item[], budget: number): number {
    const total = cartTotal(items);
    if (total > budget) {
        throw new Error(`over budget by ${total - budget}`);
    }
    return budget - total;
}

function report(items: Item[], budget: number): void {
    try {
        const left = checkout(items, budget);
        console.log(`paid, ${left} left`);
    } catch (e) {
        console.log(`refused: ${e.message}`);
    }
}

const items: Item[] = [
    { name: "pen", price: 3, qty: 2 },
    { name: "pad", price: 5, qty: 1 },
];
report(items, 20);
report(items, 10);
```

```text output
paid, 9 left
refused: over budget by 1
```

- `throw new Error(text)` stops the function. The error goes to the nearest `catch`.
- `e.message` is the text of the error.
- The compiler knows which functions can throw. A function that throws and does not catch passes the error to its
  caller.

## Step 5: Tests

A test is `test("name", () => { ... })` of `gizlang/test`, and `expect` checks a value, as in vitest.

1. Add the import of `gizlang/test` as line 1 of `cart.giz`, and two tests at the end. The file is now:

   ```gizlang
   import {expect, test} from "gizlang/test";

   type Item = { name: string; price: number; qty: number };

   function lineTotal(item: Item): number {
       return item.price * item.qty;
   }

   function cartTotal(items: Item[]): number {
       let sum = 0;
       for (const item of items) {
           sum += lineTotal(item);
       }
       return sum;
   }

   function checkout(items: Item[], budget: number): number {
       const total = cartTotal(items);
       if (total > budget) {
           throw new Error(`over budget by ${total - budget}`);
       }
       return budget - total;
   }

   function report(items: Item[], budget: number): void {
       try {
           const left = checkout(items, budget);
           console.log(`paid, ${left} left`);
       } catch (e) {
           console.log(`refused: ${e.message}`);
       }
   }

   const items: Item[] = [
       { name: "pen", price: 3, qty: 2 },
       { name: "pad", price: 5, qty: 1 },
   ];
   report(items, 20);
   report(items, 10);

   test("cart total", () => {
       const items: Item[] = [{ name: "pen", price: 3, qty: 4 }, { name: "pad", price: 5, qty: 1 }];
       expect(cartTotal(items)).toBe(17);
   });

   test("checkout refuses over budget", () => {
       const items: Item[] = [{ name: "pen", price: 3, qty: 2 }];
       expect(() => checkout(items, 4)).toThrow("over budget by 2");
   });
   ```

2. Run the tests:

   ```sh
   giz test cart.giz
   ```

   ```text
   ✓ cart.giz  2 passed
   ```

3. Run the tests again:

   ```text
   ✓ cart.giz  2 cached
   ```

   The runner records each pass. It runs a test again only when the code that the test uses changes.

To see a failure, change `17` to `18` and run the tests:

```text
✗ cart.giz  1 failed, 1 passed
  ✗ cart total  R004
    gizlang: R004 thrown expected 17 to be 18 // Object.is equality

    - Expected
    + Received

    - 18
    + 17
        at cart total (cart.giz:43)
```

- The failure shows the expected and received values, as vitest does, and the line of the test.
- The command exits with status 1.

Change `18` back to `17`.

## Step 6: Run and check

- `giz cart.giz` builds and runs the program.
- `giz test cart.giz` runs the tests of the file.
- `giz check cart.giz` checks the file for errors and does not run it. When the check passes, it also runs the tests
  that changed.

You wrote a program with an object type, an array, a loop, error handling and tests. The tour that follows shows more
of the language: fixed-size integers (`i64`, `u64`), `Vec`, and typed errors (`throws`) when you need them.

---

# Language tour

## Values and types

```typescript gizlang
function main(): void {
    const count: i64 = 7;
    const ratio: f64 = 0.5;
    const big: u64 = 18446744073709551615u;
    const ready: bool = true;
    const name: string = "Gizlang";
    const raw: bytes = b"GIZ";
    console.log(string(count / 2));
    console.log(string(f64(count) * ratio));
    console.log(string(big));
    console.log(string(ready));
    console.log(name + " has " + string(name.length) + " characters");
    console.log(string(raw.length));
    console.log(string("\u{D55C}\u{AE00}".length) + " " + string("\u{D55C}\u{AE00}".byteLength));
}
```

```text
3
3.5
18446744073709551615
true
Gizlang has 7 characters
3
2 6
```

| Type | Meaning |
| --- | --- |
| `i64`, `u64` | Checked 64-bit integers. Write a `u64` literal with the suffix `u`. |
| `f64` | A 64-bit IEEE float. `number` is the same type. |
| `bool` | `true` or `false`. `boolean` is the same type. |
| `string` | UTF-8 text. `.length` and indexes count UTF-16 code units, as in TypeScript; `.byteLength` and the `byte*` members count bytes. |
| `bytes` | Immutable bytes. Write a literal as `b"..."`. |

- `string` stores valid UTF-8 bytes in memory: `.length` and character methods count **UTF-16 code units** for TypeScript compatibility (`"한글".length === 2`, `"😀".length === 2`), while `.byteLength` and `byte*` methods (`byteSlice`, `byteIndexOf`, `byteAt`) operate in O(1) on **UTF-8 bytes** (`"한글".byteLength === 6`, `"😀".byteLength === 4`).
- Integer `/` truncates.
- There are no implicit conversions. Use `i64(x)`, `u64(x)`, `f64(x)` and `string(x)`.
- Integer overflow, division by zero and a bad index are faults. A fault stops the program. It is not a value.

```typescript gizlang
function double(x: i64): i64 {
    return x * 2;
}
function main(): void {
    console.log(string(double(9223372036854775807)));
}
```

```text
gizlang: R003 integer overflow or conversion
    at double (main.giz:2) (x = 9223372036854775807)
    at main (main.giz:5)
gizlang: replay: test("replay double", () => { double(9223372036854775807); });
runtime R003
```

The fault report names the function, its arguments and the call path. The program exits with status 1.

## Variables

```typescript gizlang
const LIMIT = 3;

function main(): void {
    const greeting = "hi";
    let total = 0;
    total += LIMIT;
    total = total * 10;
    let words: Vec<string> = [];
    words.push(greeting);
    words.push("there");
    console.log(string(total) + " " + string(words.length));
}
```

```text
30 2
```

- `const` declares an immutable binding. `let` declares a mutable binding.
- At module level, `const` and `let` work as in TypeScript: a `let` is state of its module ([details](../reference/typescript.md)).
- You cannot assign to a `const`:

```typescript gizlang error=E_IMMUTABLE
function main(): void {
    const total = 1;
    total = 2;
    console.log(string(total));
}
```

```sh
giz check const_error.giz
```

```text
const_error.giz:3:5: error E_IMMUTABLE in main: cannot assign to, or pass as mut, a const binding or an immutable value: declare `total` with let
        total = 2;
        ^^^^^
```

- An inner scope cannot declare a name again:

```typescript gizlang error=E_SHADOW
function main(): void {
    const total = 1;
    if (total > 0) {
        const total = 5;
        console.log(string(total));
    }
}
```

```text
shadow.giz:4:15: error E_SHADOW in main: a local cannot reuse a name already in scope; rename it
            const total = 5;
                  ^^^^^
```

## Functions and closures

```typescript gizlang
function add(a: i64, b: i64): i64 {
    return a + b;
}

function apply(f: (x: i64) => i64, value: i64): i64 {
    return f(value);
}

function makeAdder(n: i64): (x: i64) => i64 {
    return (x: i64): i64 => { return x + n; };
}

function main(): void {
    const addTen = makeAdder(10);
    const double = (x: i64): i64 => { return x * 2; };
    console.log(string(add(2, 3)));
    console.log(string(apply(addTen, 5)));
    console.log(string(apply(double, 5)));
    const steps: Vec<(x: i64) => i64> = [addTen, double];
    let value = 1;
    for (const step of steps) {
        value = step(value);
    }
    console.log(string(value));
    console.log(string([1, 2, 3].map(double).length));
}
```

```text
5
15
10
22
3
```

- Declare a function with `function name(param: Type): R`, or `: R throws E` when it can fail.
- An arrow function `(x: T): R => { ... }` is a closure.
- A function type `(x: T) => R` is a value type. A parameter, a result, a field or a `Vec` element can have it.
- A closure captures a `const` by value. A `let` that it names is shared: the closure and the code around it see each
  other's changes, as in TypeScript. A call that changes it and then throws leaves it as the call changed it. A
  statement's call takes it as a `mut` argument; a call deeper in an expression takes a copy that you assign back.

```typescript gizlang
function main(): void {
    let count = 0;
    const next = (): void => { count += 1; };
    next();
    next();
    console.log(string(count));
}
```

```text
2
```

## Records and unions

```typescript gizlang
type Point = { x: i64; y: i64; };

type Shape =
    | { kind: "circle"; radius: f64; }
    | { kind: "rect"; width: f64; height: f64; };

function Point.add(self: Point, other: Point): Point {
    return { x: self.x + other.x, y: self.y + other.y };
}

function moveRight(p: mut Point, dx: i64): void {
    p.x += dx;
}

function area(shape: Shape): f64 {
    switch (shape.kind) {
        case "circle": { return 3.14159 * shape.radius * shape.radius; }
        case "rect": { return shape.width * shape.height; }
    }
}

function main(): void {
    const a: Point = { x: 1, y: 2 };
    let b = a;
    b.x = 10;
    moveRight(b, 5);
    const c = a + b;
    const d = { ...c, y: 0 };
    console.log(string(a.x) + " " + string(b.x) + " " + string(c.x) + "," + string(c.y) + " " + string(d.y));
    const same: Point = { x: 1, y: 2 };
    console.log(string(a === same));
    const shapes: Vec<Shape> = [{ kind: "circle", radius: 1.0 }, { kind: "rect", width: 2.0, height: 3.0 }];
    for (const s of shapes) {
        console.log(string(area(s)));
    }
    console.log(string(shapes[1].kind === "rect"));
}
```

```text
1 15 16,4 0
true
3.14159
6
true
```

- Records are values. `let b = a` copies `a`. A change to `b` does not change `a`.
- A `let` local changes in place at any field path, for example `b.x = 10`.
- A function changes a value of its caller only through a `mut` parameter.
- `function Point.add(self: Point, ...)` declares a method. Call it as `a.add(b)`.
- An operator on a record is its method of that name: `a + b` is `a.add(b)`. The others are `- * /` (sub, mul,
  div), `< <= > >=` (lt, le, gt, ge) and unary `-` (neg).
- `{ ...c, y: 0 }` copies `c` and replaces one field. The spread source must be a name, a field or an element, not a call.
- A union is a set of cases. The string field `kind` names the case. Make a case with an object literal that has an expected type, such as `{ kind: "circle", radius: 1.0 }`.
- `===` compares records by their fields.
- A `class` is an object with methods, as in TypeScript. There is no inheritance ([classes](../reference/typescript.md)).

## Interfaces and generics

```typescript gizlang
import * as Text from "gizlang/text";

interface Named {
    label(self: Self): string;
}

type User = { name: string; };
type Team = { name: string; size: i64; };

function User.label(self: User): string {
    return "user " + self.name;
}

function Team.label(self: Team): string {
    return "team " + self.name + " (" + string(self.size) + ")";
}

function shout<T extends Named>(item: T): string {
    return item.label().toUpperCase();
}

type Box<T> = { value: T; };

function main(): void {
    const u: User = { name: "ana" };
    const t: Team = { name: "core", size: 4 };
    const all: Vec<Named> = [u, t];
    for (const n of all) {
        console.log(n.label());
    }
    console.log(shout(t));
    const b: Box<string> = { value: "boxed" };
    console.log(b.value);
}
```

```text
user ana
team core (4)
TEAM CORE (4)
boxed
```

- An interface is a set of methods. Each method has `self: Self` as its first parameter.
- A type implements an interface when it has those methods. You do not declare `implements`.
- Use an interface as a bound (`<T extends Named>`) or as a type (`Vec<Named>`).
- The compiler specializes generics for each type argument.
- String methods such as `toUpperCase` come from `gizlang/text`, which every program has.

## Collections

```typescript gizlang
function main(): void {
    const nums: Vec<i64> = [5, 3, 8, 1];
    const big = nums.filter(n => n > 2);
    const total = nums.reduce((acc, n) => acc + n, 0);
    const order = nums.toSorted((a, b) => a - b);
    console.log(`${big.length} ${total} ${order[0]}`);
    console.log(`${nums.findIndex(n => n === 8)} ${nums.includes(3)} ${nums.at(-1) ?? 0}`);
    console.log(string(nums.slice(1, 3).length));

    const words = "the cat saw the dog".split(" ");
    const counts = new Map<string, i64>();
    for (const w of words) {
        counts.merge(w, 1, (a, b) => a + b);
    }
    console.log(`${counts.get("the") ?? 0} ${counts.get("cow") ?? 0}`);
    console.log(counts.keys().join(","));

    const seen = new Set<string>();
    seen.add("a");
    seen.add("a");
    console.log(`${seen.size} ${seen.has("a")}`);
}
```

```text
3 17 1
2 true 1
2
2 0
the,cat,saw,dog
1 true
```

- `Vec<T>` is a value. `v.map(f)`, `v.slice(start, end)`, `v.length` and `v.push(x)` are built in.
- `filter`, `find`, `findIndex`, `some`, `every`, `reduce`, `includes`, `indexOf`, `at`, `concat`, `toSorted` and `count`
  come from `gizlang/collections`, which every program has: call them as methods with no import.
- `findIndex` and `indexOf` give -1 when no element matches. `find` and `at` give an optional value.
- `new Map<K, V>()` and `new Set<K>()` make a map and a set. They keep insertion order.
- `m.get(k)` gives an optional value. `m.get(k) ?? fallback` reads it with a default.

## Control flow

```typescript gizlang
function label(n: i64): string {
    if (n % 15 === 0) {
        return "FizzBuzz";
    } else if (n % 3 === 0) {
        return "Fizz";
    } else if (n % 5 === 0) {
        return "Buzz";
    }
    return string(n);
}

function main(): void {
    let line = "";
    for (const i of range(1, 16)) {
        if (i === 8) {
            continue;
        }
        line = line + label(i) + " ";
    }
    console.log(line);
    let n = 27;
    let steps = 0;
    while (n !== 1) {
        let next = n / 2;
        if (n % 2 === 1) {
            next = 3 * n + 1;
        }
        n = next;
        steps += 1;
        if (steps > 1000) {
            break;
        }
    }
    console.log("steps: " + string(steps));
}
```

```text
1 2 Fizz 4 Buzz Fizz 7 Fizz Buzz 11 Fizz 13 14 FizzBuzz
steps: 111
```

- `if`, `else if`, `while`, `break` and `continue` work as in TypeScript.
- `for (const i of range(lo, hi))` counts from `lo` to `hi - 1`.
- `for (const x of v)` reads each element of a `Vec`.
- `switch (x.kind)` reads a union. Refer to [Records and unions](#records-and-unions).
- `c ? a : b` and `switch` work as in TypeScript. Use `switch` on the `kind` of a union: the compiler checks that it names every case.

## Errors: throws, try and Option

```typescript gizlang
import {Option} from "gizlang/core";
import {parseI64} from "gizlang/text";

function parseAge(text: string): i64 throws string {
    const r = parseI64(text);
    switch (r.kind) {
        case "ok": {
            if (r.value < 0) {
                throw "negative: " + text;
            }
            return r.value;
        }
        case "invalid": { throw "not a number: " + text; }
        case "overflow": { throw "too large: " + text; }
    }
}

function ageNextYear(text: string): i64 throws string {
    return parseAge(text) + 1;
}

function firstLong(words: Vec<string>): Option<string> {
    for (const w of words) {
        if (w.length > 3) {
            return w;
        }
    }
    return undefined;
}

function main(): void {
    for (const input of ["41", "-2", "abc"]) {
        try {
            console.log("next year: " + string(ageNextYear(input)));
        } catch (e) {
            console.log("error: " + e);
        }
    }
    console.log(string(ageNextYear("x").valueOr(0)));
    console.log(firstLong(["a", "tree"]) ?? "none");
    console.log(firstLong(["a"]) ?? "none");
    console.log(firstLong(["house"])!);
}
```

```text
next year: 42
error: negative: -2
error: not a number: abc
0
tree
none
house
```

The rules are in [Errors](../reference/language.md#errors) and [Optional values](../reference/language.md#optional-values). This example uses them together.

- A `switch` case reads the fields of its kind. `IntegerParse` has an `offset` in its `invalid` case, so `case "invalid":` reads the byte position as `r.offset`.

## Modules and imports

A file is a module. Use `export` to make a declaration visible to other modules. Make a folder with these three files.

`geometry.giz`:

```typescript gizlang title="geometry.giz"
/** A point on a grid. */
export type Point = { x: i64; y: i64; };

/** The Manhattan distance between two points. */
export function distance(a: Point, b: Point): i64 {
    return abs(a.x - b.x) + abs(a.y - b.y);
}

function abs(n: i64): i64 {
    if (n < 0) {
        return -n;
    }
    return n;
}
```

`main.giz`:

```typescript gizlang title="main.giz"
import {Point, distance} from "./geometry.giz";
import * as Text from "gizlang/text";

function main(): void {
    const a: Point = { x: 0, y: 0 };
    const b: Point = { x: 3, y: -4 };
    const parts = [string(distance(a, b)).padStart(4, "."), "steps"];
    console.log(Text.join(parts, " "));
}
```

```sh
giz main.giz
```

```text output
...7 steps
```

`geometry.test.giz`:

```typescript gizlang title="geometry.test.giz"
import {expect, test} from "gizlang/test";
import {Point, distance} from "./geometry.giz";

test("distance", () => {
    const a: Point = { x: 1, y: 1 };
    const b: Point = { x: 4, y: 5 };
    expect(distance(a, b)).toBe(7);
    expect(distance(b, a)).toBe(7);
});
```

```sh
giz test geometry.test.giz
```

```text
✓ geometry.test.giz  1 passed
```

- Import a file of your project by a relative path: `"./geometry.giz"`.
- Import an SDK module by name: `"gizlang/text"`, `"gizlang/collections"`, `"gizlang/core"`.
- Named imports (`{a, b}`), namespace imports (`* as Text`) and aliases work as in TypeScript.
- `abs` has no `export`. Other modules cannot import it.
- Put the tests of `X.giz` in `X.test.giz` beside it. `giz check X.giz` also runs them.
- `/** ... */` before a declaration is a doc comment. Tools read it.

## Packages

A package is a folder with a `package.json` that names its entry and its modules. Inside a package, a module imports
another by its manifest name (`"geometry"`). To make a package, add dependencies, pin them and publish, read the
[package guide](packages.md).

## Tasks and channels

An `async` function runs as a task: its call gives a Promise at once, and `await` waits for its value
([details](../reference/typescript.md)). Tasks are the general form. A task is a closure that runs concurrently. `sleep`, `join` and I/O suspend only the calling task. I/O includes a call that names a path (open, info, make, rename, remove): the other tasks of the thread can run during it, so finish a step on shared state (a `Memory.take` and its store, a check and the make it guards) before such a call.

```typescript gizlang
import * as Task from "gizlang/task";
import {Option} from "gizlang/core";

function fib(n: i64): i64 {
    if (n < 2) {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}

function main(): void {
    const slow = Task.spawn(() => { Task.sleep(20); return fib(20); });
    const fast = Task.spawn(() => { return fib(10); });
    try {
        console.log("fast: " + string(try Task.join(fast)));
        console.log("slow: " + string(try Task.join(slow)));
    } catch (f) {
        console.log("task failed: " + string(f.code));
    }

    const lines = Task.channel<string>(4);
    Task.spawn(() => {
        for (const word of ["one", "two", "three"]) {
            Task.send(lines, word);
        }
        Task.close(lines);
        return 0;
    });
    let more = true;
    while (more) {
        const word = Task.receive(lines);
        if (word === undefined) { more = false; } else { console.log("got " + word); }
    }

    const squares = Task.parallel(4, (i: i64): i64 => { return i * i; });
    console.log("squares: " + string(squares[3]));
}
```

```text
fast: 55
slow: 6765
got one
got two
got three
squares: 9
```

- `Task.spawn(f)` starts a task. `Task.join(t)` waits for it and gives its value; `try` sends a fault of the task to
  the `catch`.
- `Task.channel<T>(capacity)` makes a bounded queue. `send` waits while the queue is full. `receive` gives `undefined` when the queue is closed and empty.
- `Task.parallel(n, body)` runs `body(i)` on the CPU threads and gives the results in index order. The body can only compute. It cannot do I/O or print.
- A task cannot live longer than the task that started it.

A fault in a task stops only that task. The parent catches it:

```typescript gizlang
import * as Task from "gizlang/task";

function divide(a: i64, b: i64): i64 {
    return a / b;
}

function main(): void {
    const bad = Task.spawn(() => { return divide(1, 0); });
    try {
        console.log("value: " + string(try Task.join(bad)));
    } catch (f) {
        console.log("task fault: " + string(f.code));
    }
    console.log("main continues");
}
```

```text
task fault: 2
main continues
```

Fault 2 is division by zero.

## Files and the network

A program gets access to the outside world through one value: `main()`. Library code cannot reach files, the network, the clock or the environment unless the program gives it the `System` value or a value made from it.
A helper takes the narrowest value it needs, such as a `Dir` for files, and only `main` holds the `System`.

```typescript gizlang
import {System, Dir, IoError} from "gizlang/system";

function saveAndCount(dir: Dir, name: string): i64 throws IoError {
    try dir.writeFile(name, utf8("line one\nline two\n"));
    const data = try dir.readFile(name);
    const text = string(data);
    try dir.remove(name);
    return text.split("\n").length - 1;
}

function main(): void {
    const args = sys.arguments();
    console.log("arguments: " + string(args.length));
    try {
        const dir = try sys.files();
        console.log("lines: " + string(saveAndCount(dir, "notes.txt")));
        const data = try dir.readFile("missing.txt");
        console.log("read " + string(data.length));
    } catch (e) {
        console.log("io error: " + e.message());
    }
}
```

```sh
giz files.giz alpha beta
```

```text
arguments: 2
lines: 2
io error: no such file or directory
```

- `sys.files()` gives the working directory as a `Dir`. A `Dir` opens only paths below it: no `..`, no absolute paths.
- `readFile` gives `bytes`. `string(data)` converts valid UTF-8 to a `string`. `utf8(text)` converts a `string` to `bytes`.
- Each operation fails with an `IoError`. `e.message()` gives the text of the error.
- `sys.arguments()` gives the command-line arguments after the file name.

A TCP server and a client in one program:

```typescript gizlang
import {System, IoError} from "gizlang/system";
import * as Task from "gizlang/task";

function ping(port: i64): void {
    try {
        const stream = try sys.connect("127.0.0.1", port);
        stream.write(utf8("ping"));
        stream.dispose();
    } catch (e) {
        console.log("connect failed: " + e.message());
    }
}

function serveOne(): string throws IoError {
    const listener = try sys.listen("127.0.0.1", 0);
    const port = listener.port();
    const client = Task.spawn(() => { ping(port); return 0; });
    const conn = try listener.accept();
    const data = try conn.readAll();
    conn.dispose();
    listener.dispose();
    Task.join(client);
    return string(data);
}

function main(): void {
    try {
        console.log("server got: " + serveOne());
    } catch (e) {
        console.log("io error: " + e.message());
    }
}
```

```text
server got: ping
```

- `sys.listen(host, 0)` selects a free port. `listener.port()` gives it.
- `sys.connect(host, port)` opens a TCP `Stream`.
- `accept` and `readAll` suspend only the calling task.
- For HTTP servers and routing, use `gizlang/http` (shared `Cors`/`corsHeaders`/`withCorsHeaders`/`corsPreflight`, `sameOrigin`/`crossSite`, `jsonReply<T>`, `jsonBody<T>`, `formBody`, `queryOf`, `router`) and `@giz/app/server` for fluent `Server.routes<C>()` (`.get`/`.post`/`.put`/`.patch`/`.del`, `.nest`, `.merge`, `.before`, `.wrap`, `.protectOrigin`, `.cors`, `.limit`, `.cached`), `Server.service<C>(config)` (server-level `compress`, `security`, `origin`, `protectOrigin`), `Server.renderCache`, and `Compiled.handle`. For signed typed claim tokens, use `gizlang/security` (`Security.signClaims<T>`, `Security.verifyClaims<T>`). For HTTPS/URL requests, use `gizlang/tls` (`Tls.get`, `Tls.post`, `Tls.postJson`, `Tls.fetchUrl`).

### Typed JSON serialization

Gizlang derives JSON serialization, deserialization, and JSON Schema directly from your record and union types at compile time — no macros or manual `Json.object(...)` builders required:

```typescript gizlang
import * as Json from "gizlang/json";

type User = { id: i64; name: string; role?: string; };

function main(): void {
    const encoded = JSON.stringify({ id: 7, name: "Ada" } as User);
    const decoded = Json.decode<User>(encoded)!;
    console.log(encoded);
    console.log(`${decoded.id}:${decoded.name}`);
}
```

```text
{"id":7,"name":"Ada"}
7:Ada
```

Use `Json.encode<T>(v)` / `JSON.stringify(v)` to serialize any typed value, `Json.decode<T>(text)` (or a typed `JSON.parse(text)`) to deserialize with validation, and `Json.schema<T>()` to generate its JSON Schema.

## Markup

Markup is TSX in ordinary `.giz` files. It compiles to an `Html` value from `gizlang/html`. Text in holes is escaped.

```typescript gizlang
import {Html} from "gizlang/html";

type Todo = { id: i64; title: string; done: bool; };

type ListProps = { title: string; };

function Row(t: Todo): Html {
    return <li data-id={t.id}>{t.title}<b if={t.done}> (done)</b></li>;
}

function TodoList(p: ListProps, children: Html): Html {
    return <section><h2>{p.title}</h2>{children}</section>;
}

function main(): void {
    const todos: Vec<Todo> = [
        { id: 1, title: "Write <docs>", done: true },
        { id: 2, title: "Ship", done: false },
    ];
    const page = <TodoList title="Today"><ul><template each={t of todos}>{Row(t)}</template></ul></TodoList>;
    console.log(page.text());
}
```

```text
<section><h2>Today</h2><ul><li data-id="1">Write &lt;docs&gt;<b> (done)</b></li><li data-id="2">Ship</li></ul></section>
```

- A lowercase tag writes an HTML element.
- A tag that starts with an uppercase letter calls a component function. The attributes are one record argument. The children are one `Html` argument.
- Markup has no spread, `&&`, `? :` or `.map`. Use the directives `if={cond}` and `each={x of xs}`, and `raw(trustedText)`.
- `page.text()` gives the HTML text.

To serve pages, routes and static files, use GizApp (`gizapp`). Refer to the [GizApp guide](app.md).

## What differs from TypeScript

Gizlang uses the spelling of TypeScript. A TypeScript feature that Gizlang does not have is a compile error. It never gets a
different meaning. The largest difference: records, `Vec`, strings and bytes are values, not shared references.

```typescript gizlang
type Order = { id: string; qty: i64; };

function bump(o: mut Order): void {
    o.qty += 1;
}

function main(): void {
    const n = 3;
    let size = "small";
    if (n > 2) {
        size = "big";
    }
    console.log("n=" + string(n) + " is " + size);

    const first: Order = { id: "a1", qty: 1 };
    let second = first;
    bump(second);
    console.log(string(first.qty) + " " + string(second.qty));
    console.log(string(7 / 2) + " " + string(7.0 / 2.0));
}
```

```text
n=3 is big
1 2
3 3.5
```

Every difference is listed on one page: [Differences from TypeScript](../reference/typescript.md).

## Next steps

- Use the [Playground](https://gizstack.com/play) to run programs without an installation.
- Read the [package guide](packages.md) for dependencies and pins.
- Read the [GizApp guide](app.md) to serve a site.
