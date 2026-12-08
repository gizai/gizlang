---
description: "The Gizlang language specification: the meaning of every form of a .giz file."
---
# Gizlang language reference

Gizlang source files (`.giz`) use the spelling of TypeScript. The meaning is the meaning of
Gizlang. A familiar spelling does not give JavaScript semantics. Unsupported TypeScript does
not compile. It never gets a different meaning.

The tests in `tests/` are the executable form of this reference. If you know TypeScript,
read [TYPESCRIPT](typescript.md) first. It shows on one page what you write differently.

## Contents

1. [Declarations](#declarations)
2. [Comments, docs, annotations and aliases](#comments-docs-annotations-and-aliases)
3. [Statements and expressions](#statements-and-expressions)
4. [Markup](#markup)
5. [Errors](#errors)
6. [Types and values](#types-and-values)
7. [SIMD](#simd)
8. [Standard library](#standard-library)
9. [Tests](#tests)
10. [Effects and assertions](#effects-and-assertions)
11. [Not in the language](#not-in-the-language)
12. [Diagnostics](#diagnostics)

## Declarations

```typescript gizlang
const ANSWER = 40;                      // module constant
export const SCALE: f64 = 1;            // annotated constant

export type Point = { x: f64; y: f64; };
type Shape =
    | { kind: "circle"; radius: f64; }
    | { kind: "square"; side: f64; };

interface Area { area(self: Self): f64 effects {}; }

function Point.length(self: Point): f64 { return sqrt(self.x * self.x + self.y * self.y); }

export function main(): i64 { return ANSWER + 2; }
```

### Module constants

- A module constant names one literal. The literal is a number (`i64`, `u64` or `f64`, with
  an optional minus sign), a `bool`, a `string` or `bytes`. A constant that is an arrow function
  (`const inc = (x: i64) => x + 1;`) is a function declaration instead.
- Each use of the constant is that literal. A use of a string or bytes constant is a new value.
- A constant without an annotation stays untyped, as the literal is. An annotation gives it a type.
- Any other initializer (`const NAMES = ["a", "b"];`, an object, a call) is computed once, at its first use. No
  assignment changes it, but a changing method or an element assignment does, as in TypeScript.
- What an initializer makes for a task (a `Task.cell`, a channel) belongs to the World, as the constant does, not to the
  task that read it first: a later request's task still uses it.
- A constant may have the name of a type, as in TypeScript (`export type Note = {...}; export const Note = schema(...)`):
  a type position reads the type, an expression the constant, and an import of the name takes both. Any other two
  declarations of one name are `E_DUPLICATE`, except functions that differ by their parameter types (static dispatch).

### Records

- A record is an immutable value with a fixed layout. `.giz` refuses TypeScript's `readonly` (it would say nothing); a `.ts` file keeps it.
- A record cannot contain itself by value.
- Make a record with a literal, `{ x: 1, y: 2 }`, where the expected type is known. There is no positional
  constructor: a record is never built from its fields in declaration order.
- A field name can be a reserved word, as in TypeScript: `{ type: string; if: bool; }`, `ref.type` and
  `{ type: "doc" }`. A shorthand field or pattern binding (`{ if }`) reads or binds a variable, so a reserved word is
  refused there (`E_NAME`). `type` is not reserved: it starts a declaration only at the start of a statement, so
  `const type = "a"` names a variable.

### Unions

- A string field `kind` discriminates the cases of a union.
- `u.kind === "name"` (or `!==`) tests one case. The compiler checks the name against the union.
- Make a value with an object literal that has an expected type: `{ kind: "circle", radius: 1.0 }`.
- A generic union gets its type arguments from the expected type or from the matched value:
  in a function that returns `Option<i64>`, `return 5;` is the case that holds a value, and `undefined` is the empty case.
- The cases share storage, as Rust enums do. A union takes the size of its tag and its largest case.
- A pattern binding of a place that no case writes borrows its field.

### Private fields

A field with the name `_name` belongs to the folder of the module that declares its type. The
modules of that folder can read the field, make a value with it and narrow it in a `switch`. Modules
of other folders and other packages cannot. Thus a module, or a folder of modules, can give out
values (capabilities, handles, validated data) that only its own functions can make.
A spread (`{ ...x }`) copies every field of `x`, private fields too, from any folder: the copy is
a value that the code already holds. A private field written beside it (`{ ...x, _f: v }`) is refused.

### Interfaces

- An interface is a structural set of methods. Each method has an explicit `self: Self`; a member without `self` asks
  for a static member of the type ([Functions](#functions)).
- `interface Ring extends Semiring, Other { ... }` has the members of each interface it extends too. A bound of Ring
  meets a call that asks for Semiring.
- Use an interface as a generic bound (`<T extends Area>`). Records, scalars, strings,
  bytes and classes can implement an interface. A class implements it by its methods: an instance is the value, and a
  call through it changes the instance, which every name of it shares.
- An interface name can also be a type: `const shapes: Vec<Area> = [circle, square]`. The
  value holds any implementation. Call its methods as `s.area()`. This is possible only when
  an immutable `self` is the only `Self` in the interface.
- External `mut` parameters borrow the values of the caller. `mut Self` requires a generic
  bound, or receiver state in a `Ref`.
- Generics stay specialized. There is no inheritance; a class is a record in a `Ref` with functions
  ([Classes](#classes)).

### Classes

The parser lowers a class onto the forms above (compiler/parser.giz parseClass):

- The fields, and the constructor's parameters that start with `public`, `private`, `protected` or `readonly`, make
  the record of the class's name. A field without an annotation takes its literal initializer's type.
- The class's name written as a type is `Ref<Point>`, for a class of the SDK too: an instance is an object that every
  name, argument and element of it shares, as in TypeScript. `p.x` reads `_ref_load(p).x`. A statement that changes a
  place in it takes the record, changes it and stores it back (`_ref_take`, `_ref_store`), after its values are
  computed. `a === b` is `_ref_same(a, b)`, the same object.
- The constructor is the function `constructor` of a namespace of the class's name beside the record; `new Point(...)`
  calls it. `constructor(...) throws E` makes it `: Point throws E`, so `new Point(...)` is the Point or the throw.
  Its body runs in order; the statement `this.f = e;` at its top level, for each field with no initializer,
  gives the field e, and `this` (`_ref_create` of the record, made there of those values in their order, then the
  field initializers) exists from the last of them. It returns `this`. A field that gets no value is `E_TYPE`.
- A method is `function Point.m(this: Ref<Point>, ...)`. A getter `get area()` is a method with no parameter, which a
  read of `p.area` calls; a setter `set area(v)` is the method `set area`, which `p.area = v` calls.
- A static method is a function of the namespace (`Point.origin()`); a static field is a constant of it, so its value
  is a literal.
- A generic class is generic in its record, constructor and methods. `extends` and `abstract` are `E_PARSE`.
  `implements` names interfaces; the record implements them by its methods.
- A record (`type`) stays a value. A change of a copy that TypeScript would share is refused (`E_BORROW`, naming a
  class as the fix): a `const` copy (`const b = a; b.x = 1;`), or a `let` assigned another local (`m = a;`) and
  changed while that local is read after.

### Enums, literal unions and tuples

- `enum Color { Red, Green = 5, Blue }` is the alias `type Color = i64` and a namespace `Color` of constants: a member
  without a value is one more than the member before (0 first, at most 255). A string enum (`Up = "UP"`) is a
  `string`. Members are literals, as module constants are; `const enum` is the same. Enums of one name in two
  modules are two namespaces; a use takes the one of its module, or of the module its import names.
  `Color[6]` is the name of the member with that value, or `""` when no member has it.
- A union of literals (`"a" | "b"`, `1 | 2`, `true | false`), which may start with `|`, is the type of its literals.
  Literals of two types in one union are `E_TYPE`.
- A place written with a union of string literals (a field, a parameter, a local, a constant, a function's result),
  directly or by the name of an alias of one (`Kind`, or `M.Kind` of an imported module), holds only those literals. A write to it is `E_TYPE` when the value is a
  text the code does not say is one of them: a literal the union does not have; a read of a place written `string`, or
  with a union that has another literal; a template or a `+`; a local that is never written again and holds such a
  value; `c ? x : y` with such a value. A function that tests the text and returns the literal it found
  (`if (text === "vm") { return "vm"; }`) turns a `string` into one. A value that comes through a generic function
  (`option.valueOr("a")`) and `x as T` are not checked. A place of a union reads as a `string`.
- `x === "c"` and `x !== "c"`, where x reads such a place and the union has no "c", are `E_TYPE`.
- The derived readers (`Json.decodeValue`, `Wire.decode`) of a record refuse a text that is none of the literals of the
  field's union. A union inside a type argument (`Vec<"a" | "b">`) is a `string` without these checks.
- `[A, B]` to `[A, B, C, D, E, F]` (items may be labeled) are gizlang/core's `Tuple2` to `Tuple6`, records of
  `first`, `second`, ... `sixth`. `[a, b]` where a tuple is expected makes one; `t[i]` with a literal `i` reads item i;
  `const [a, , c] = e;` (or `let`) binds the items of a tuple or the cells of a Vec, a hole skipping one.

### Module state

A module-level `let x: T = e;` is state of its module (parser parseModuleLet). Without an annotation, `e` is a
literal and gives the type. A read of `x` in a function of the module is gizlang/core's `moduleGet`, and `x = v` (so
`x += 1` and `x++`) is `moduleSet`: the state is bound to the name `module:x`, and `e` runs at its first use. An
assignment, a changing method call (`names.push(n)`) or an element assignment changes it. Another
module reaches it only through a function of its module (`E_MODULE`). The state lives as long as the World; under
`giz live` it keeps its value across generations.

### Async functions

A call of `async function f(): Promise<T>` or `async (x) => ...` gives gizlang/task's `Promise<T, never>` at once,
and its body runs as a task of its own; `await p` suspends the caller until `p` settles, with its value or its rejection
thrown ([TypeScript](typescript.md)). The result may be written as `T`: `async function f(): T throws E` is
`async function f(): Promise<T, E>`, and `await f()` throws E. This is how a body that can fail runs as a task: its
failure comes to whoever awaits it. An async call is a wait for its caller: the caller pauses once while the body starts,
so other tasks run there, as at an `await` (a value loaded before it and stored after it is stale, W_STALE_STORE). A
Promise is read once: a second `await` of it is fault R014. `p.within(ms, onFault)` waits at most that long: the value,
the rejection thrown, or none when the time ran out, and then the task is cancelled and has ended.
The task of an async call belongs to the call that started it: under `giz live` it keeps that call's code
until it ends. Long-lived work, such as a serve loop, is a `Task.spawn` task whose body does not throw.

### Functions

- Declare a function as `function f(x: T): R`.
- A receiver function has the form `function Point.m(self: Point)`. Receiver functions are
  also possible on scalars, `string` and `bytes` (`function i64.double(self: i64)`), and on
  generic types (`function Box.count<T>(self: Box<T>)`) and every Vec (`function Vec.m<T>(self: Vec<T>)`). Call them
  as `x.m()`. In a generic function, `x.m()` on a value of a type parameter calls the receiver function of the type it
  is given.
- A receiver function that takes no value of its type first is a static member of the type: `function f64.zero(): f64`,
  `function Point.of(x: i64, y: i64): Point`. Call it on the type, never on a value: `Point.of(1, 2)`, and `T.zero()` in a
  generic function, where it is the member of the type argument. A generic type's member takes the type arguments of
  the instance it is called on. An interface member without `self` asks for a static member
  (`interface Semiring { zero(): Self; ... }`), so a bound such as `<T extends Semiring>` admits each type that has it. Such an
  interface is a bound only, not a value type. A narrow type (`i32`, `f32`) has its own static members
  (`function i32.packed`) and, beside them, its value type's (`f32.zero()` is f64's); Self is the type that declares
  the member found.
- A function declared `: void` has no result. `return;` ends it early. The end of its body
  also returns. A call of a `void` function is a statement.

### `mut` parameters

A `mut` parameter (`function add(v: mut Vec<i64>, x: i64)`, `self: mut Bag`) is a `let`
local of the caller, or a field or cell of one (`add(o.items, 1)`). The function changes it
in place. For example, `add(v, 1)` makes `v` longer without a copy.
A field of a class instance (`add(this.items, 1)`) is lent for the call: the instance gives
its record, the function changes the field, and the record goes back. The instance is busy
meanwhile, so the other arguments are read before the call.

The compiler applies these alias rules:

- No other argument of the call can read the part that the `mut` argument changes.
- The call reads a scalar argument before the call starts, so `add(v, v.length)` is correct.
- Fields with different names are separate, so `add(p.left, p.right.n)` is correct.
- `f(v, v)`, `f(p.left, p)` and two cells of one Vec are refused with `E_BORROW`.
- Two `mut` arguments cannot be aliases. This rule includes scalar places.
- When the `mut` argument is a whole local, another argument can be a call that reads or
  changes that local. That call runs to its end before the outer call starts, and its result
  holds no view. Thus `g.add(g.matmul(x, w), b)` means exactly
  `const t = g.matmul(x, w); g.add(t, b);`.
- Function values keep these rules. `mut` is part of their parameter type
  (`(v: mut Vec<i64>) => void`). Adapters forward the places of the caller without a copy.

### Generics

- The compiler specializes generics statically. Instantiations nest to a maximum depth of 128.
- A type parameter of a record or union may have a default, as in TypeScript: `type Tensor<T = f32>`. A use that
  names fewer arguments takes the defaults, so `Tensor` is `Tensor<f32>`. A use that leaves out a parameter without a
  default is E_GENERIC.
- Static dispatch: a generic method (`function Box.show<T>(self: Box<T>)`) serves every instance, and a method of one
  instance (`function Box.show(self: Box<f64>)`) serves that instance. The instance's own method wins, also where
  generic code calls it, since the choice is made when the code is specialized. Two generic methods of one name may
  differ by their bounds (`Box.kind<T extends Named>` beside `Box.kind<T>`): an instance takes the most bounded one
  whose bounds its type argument meets. Two methods for one instance, or two generic ones with the same bounds, are
  E_DUPLICATE.
- Functions of one name, or methods of one receiver, may also differ by the types of their other parameters:
  `Pair.mul(self: Pair, b: Pair)` beside `Pair.mul(self: Pair, b: f64)`, `scale(a: Pair, b: f64)` beside
  `scale(a: f64, b: Pair)`. The argument types choose when the program is compiled; one of fixed types comes before a
  generic one, which serves the rest. Two with the same parameter types are E_DUPLICATE. An operator on a record chooses
  the same way by both operands: `t * 0.5` is `Tensor.mul(self, b: f64)`, `0.5 * t` is `f64.mul(self, b: Tensor)`. A
  method of a type may come from any module that names the type (`f64.mul` beside the built-in `*`).
- A test of a generic's type arguments is decided when the generic is specialized: `if (T extends Ordered)`,
  `if (T === f32)`, `T !== U`, and `&&`, `||` and `!` of them. Each instance keeps the arm it takes; the other arm is
  not checked, so it may use what only its types have (`T.label()` where T is Named). A generic's one JavaScript body
  has no T to decide by: such a test there is E_PORTABLE.
- A method on any record can have its own type parameters:
  `function Pool.with<F, E>(self: Pool, work: F, failure: (error: PgError) => E): ReturnType<F>`.
- Type arguments come from the arguments. An object literal or an empty `[]` gets its type
  from the other arguments, as in TypeScript: `m.set("k", { n: 1 })`, `expect(names()).toEqual([])`.
- When the arguments fix none of a call's type arguments, they come from the type its value is expected to have:
  `const m: Map<string, f64> = newMap();`, `{ items: newMap() }` for a `Map` field, `return newMap();`.
- A type argument can be a non-negative integer literal: `Boxed<0x78>`. The value and its value type
  (`120` is i64, `120u` is u64) are part of the type identity, so `Boxed<0x78>` and `Boxed<120>`
  are one type, and `Boxed<7>` is another. In the generic body, the parameter is that integer as a
  constant: `function Boxed.tag<MASK>(self: Boxed<MASK>): u64 { return self.word & u64(MASK); }`.
  An integer type argument is not a value type: `Holder<3>` for `{ value: T }` is E_TYPE. A module constant of an
  integer is that integer as a type argument (`const BLOCK = 64;` then `Tile<BLOCK>`), unless a type has its name. Its
  value may be integer arithmetic of literals, `sizeOf<T>()` and other such constants, also another module's
  (`const ROWS = PAGE / sizeOf<Entry>();`, `Fixed<u8, Ranges.RECORD>`). A type argument may also be integer arithmetic (`+ - * / % << >> & |` and parentheses) of integers, such constants and
  integer parameters: `function Tile.doubled<N>(self: Tile<N>): Tile<N * 2>`. It folds when the generic is specialized,
  so `Tile<8>` gives `Tile<16>`; a division by zero or a shift of 63 or more is E_TYPE.

### Modules and packages

- Imports can be named, default or namespace imports, with aliases. Re-exports can be named,
  star or `export * as`. A module exports a name it imports by listing it: `import {f} from "./m.giz";
  export {f};` (it uses f and exports it).

- A namespace is a static binding. It is not a value.
- A `namespace N { ... }` may hold a namespace. One inside another is local to it, as a class's namespace is.
- A type's own methods are the receiver functions of its module and of the modules of its folder that its module
  imports (`import {} from "./more.giz";` imports a module only for them). They work wherever a value of the type is.
  Any other receiver function is an extension: a call `x.m()` to one needs an import of its module in the calling file,
  else `E_METHOD`. Two methods of one name and signature on one type that a file sees are `E_METHOD`. The prelude's are
  seen everywhere.
- Modules may import each other in a cycle. A cycle of constant initializers that read each other is `E_CONSTANT`.
- `import ... from "gizlang/memory"` selects an SDK module.
- A package may pin the sha256 of each own source in the `gizlang` section of `package.json`. A pinned
  source must match its pin (`E_PACKAGE_INTEGRITY`). An unpinned one is read as it is: its folder's owner
  (git, an editor) already owns its bytes. A dependency's sources are always pinned.
- The `dependencies` of a package are package folders inside it
  (`{"geo": {"path": "vendor/geo", "sha256": ...}}`). The sha256 of each dependency's
  `package.json` pins it, and that file pins its sources. Thus one hash fixes the whole
  closure, and two versions never meet as one name.
- `"geo/shapes"` imports the module `shapes` of `geo`. Inside `geo`, its own modules and
  dependencies have names as from its root. The compiler does not load the entry of a dependency.

#### Registry requirements

- `"requires": {"geo": "1.2.0"}` names the lowest versions that a package needs from a registry.
- The registry is `$GIZLANG_REGISTRY`. It is a folder of `NAME/VERSION` packages, or that
  folder served as is over HTTP. A version is immutable after `giz publish`.
- `giz get` gets the `package.json` of a version, then each source that it pins. It
  checks each source against its sha256.
- `giz get DIR [geo@1.3.0]` raises requirements. For each name it selects the highest
  version that the requirement graph asks for (minimal version selection: the build changes
  only when a requirement changes). It puts each selected version in the `vendor/` folder of
  each package that requires it, and refreshes the pins.
- A new major version is a new name.
- npm resolves `npm:NAME@SPEC` items. `giz get` runs `npm install` in `DIR`. npm records
  them in the `dependencies` and lock file of that `package.json`, and installs them in
  `DIR/node_modules`, where `Vm.javascript().load("NAME")` finds them
  ([SYSTEM](../internals/system.md#javascript-and-python)).

## Comments, docs, annotations and aliases

```typescript gizlang
/** Stores the record in a table. */
export type Table = { name: string; };
export type Key = {};                   // a marker: only annotations use it
type Ids = Vec<i64>;                    // an alias: the same type, another name

/**
 * A person, kept in `people`.
 * @see Table
 */
@Table("people")
export type Person = {
    /** Its key. */
    @Key
    id: i64;
    name: string;
    tags: Ids;
};

/**
 * The person's name, trimmed.
 * @param self - the person
 * @returns the name without surrounding spaces
 * @throws nothing: the function never throws
 * @example
 * ```
 * @Table("x") // a fence keeps @ lines inside the example
 * person.name()
 * ```
 * @deprecated use Person.label
 */
export function Person.name(self: Person): string { return self.name.trim(); }
```

### Comments

The comment syntax and style are those of TypeScript: `//` and `/* */` are comments, and
`/** */` is a doc comment in TSDoc style. A comment can be wherever TypeScript allows one, and it has no meaning.
A `/** */` that is not immediately before a declaration (before an import, in a body, at the end of a file) is a
plain comment.

### Doc comments

- A doc comment has one form, the TypeScript `/** ... */`. It is immediately before a
  declaration, a field, a union case or an interface method. Only white space can be between them.
- `/***` and `/**/` are plain comments.
- The leading ` * ` of each line is not part of the text.
- The summary continues until the first line that starts with a tag.

| Tag | Meaning |
| --- | --- |
| `@param NAME TEXT` | A parameter. An optional `- ` can follow the name. Can repeat. |
| `@returns TEXT` | The result. |
| `@throws TEXT` | The failure that the function throws, and its meaning. |
| `@example` | An example. A ```` ``` ```` fence keeps `@` lines inside the example. Can repeat. |
| `@deprecated REASON` | A use of the declaration gives the warning `W_DEPRECATED` from `giz check` and the LSP. It never makes a build fail. |
| `@see NAME` | A related declaration. Can repeat. |
| `@was NAME` | On a record field: an earlier name. Live state and stored tables (`follow` in `model/typed.giz`) follow the rename. The field rename of `giz edit` writes it. |
| `@was MODULE.NAME` | On a function (or `NAME` from the entry module): its location before a move. Under `giz live`, the calls of a running program reach it. The move of `giz edit` writes it. |

These are the error `E_DOC`, so docs cannot drift from the code:

- An unknown tag.
- A repeated tag, other than `@param`, `@example` and `@see`.
- An `@param` that names no parameter of the documented function.

A program reads the fields of a record type, with their earlier names, as `fieldsOf<T>()`
(`gizlang/memory`).
A program reads the whole declaration of a non-generic record or union type, with its docs, annotations,
fields or cases and their types, as `Memory.describe<T>()` (`gizlang/memory`): the JSON that `giz outline --json`
gives for that type, fixed at compile time, except that a type names no module path and an annotation argument that is not a string is a string of its source token (an integer keeps every digit).
The description ends with `"types"`: the same description of every record and union that the type reaches through its fields, cases, vectors and references (each once, a generic type through its arguments), so a program reads a nested type without a second call.
A program turns a value of a record or union type into words and back as `Memory.flatten(value)` and
`Memory.unflatten<T>(words)`: each node is its layout kind and its contents (runtime/value.giz), so a program
reads any record without generated code. `Memory.unflattenAt<T>(words, at, length)` reads the value from a part of
the words in place, with no copy. A type of scalars and references in records takes one copy of a cached word template
and a store of each leaf; the way back checks each constant word.

### Annotations

- An annotation `@Type(literal, ...)` (or `@Type` for a record with no fields) applies to the
  same targets as a doc comment. It comes after the doc comment.
- The compiler checks each annotation as a call of the constructor of that record, with
  scalar literals (`E_TYPE`, `E_CONSTANT`).
- An annotation does not change what a program does. Tools read it. The exceptions are of `gizlang/target`: `@Asm` on
  a `machine_` declaration is that operation's inline assembly, and `@Section(name)` and `@Align(bytes)` place a
  function or a module `let` in that linker section and at that alignment. `@ThreadLocal` gives each thread its own
  copy of a static module `let` of a runtime package or a freestanding Linux process; elsewhere it is `E_TYPE`.
  `@Export(name)` makes an exported function or a static module `let` of a freestanding image the C symbol `name`, in C's
  calling convention and with its declared types (`i32` is a C `int32_t`). In a hosted program, `@Export(name)` on an
  exported function `(bytes) => bytes` of any module adds it to the host's call table under `name`; an export of the
  entry module of the same name wins. The first host call makes the entry module's exported computed constants, as
  a JavaScript module's top level runs at its load. On anything else in a hosted program `@Export` is `E_TYPE`
  ([COMPILER](../internals/compiler.md#freestanding-and-kernel-images)).
- A record with no fields exists only for annotations. To make or use its value is `E_TYPE`.

### Tool output

- `giz outline` gives the `doc` of each declaration
  (`{summary, params:[{name,text}], returns, throws, deprecated, examples, see}`, with keys
  only for the tags that are present) and its `annotations` (`[{type, arguments}]`). It also
  gives those of fields and union cases.
- `giz project` prints docs and annotations back. Thus the projection stays a fixed point.

### Aliases

`type Ids = Vec<i64>;` names a type. An alias cannot be generic. The two names are the same type.

### Native layouts

`sizeOf<T>()` and `alignOf<T>()` are integer constants from the compiler's native layout. T must be a numeric scalar
or a fixed record of such fields. Narrow storage types keep their widths here: `sizeOf<u16>()` is 2 even though
integer expressions compute in 64 bits. Nested records include their natural padding. Managed values, references,
unions and SIMD register types are refused.

`offsetOf<T>("field")` is a field's byte offset. `offsetOf<T, U>("field")` also checks its exact storage type U.
The name must be a constant string and private fields keep their normal access rules. `assertLayout<T>(BYTES, ALIGN)`
checks literal size and alignment contracts at compile time (`E_LAYOUT`, with the required and declared values).
An accepted contract returns the integer 1 without a runtime check. These calls remain in projected source.
Queries also fold in module constants without a World cache, so they can define freestanding hardware layouts.

```typescript gizlang
type Header = { magic: u16; count: u16; sequence: u32; };
function main(): void {
    assertLayout<Header>(8, 4);
    assert(offsetOf<Header, u32>("sequence") === 4);
}
```

`@Packed` (gizlang/target) on a fixed record removes the padding of its layout: each field follows the one before
it and the alignment is 1, as a C packed struct. `sizeOf`, `alignOf`, `offsetOf`, `assertLayout` and a view's fields
use this layout, so a field may be unaligned. A packed record inside a natural one keeps its own packing and aligns
to 1. A value of the record in a variable keeps its natural form; only the memory behind a view is packed.

```typescript gizlang
import {Packed} from "gizlang/target";
@Packed type Request = { kind: u8; size: u16; value: u32; };
function main(): void { assertLayout<Request>(7, 1); assert(offsetOf<Request, u32>("value") === 3); }
```

`gizlang/target` provides distinct `PhysicalAddress` values and bounded `VirtualAddress<T>` views. There is one
virtual address representation; the former untyped `VirtualAddress` and separate `Address<T>` are removed.
`unsafeRegion<T>(rawAddress, byteCount)` requires the caller to establish the mapping and lifetime, and checks byte count, overflow and
natural alignment. `project<T, U>` checks a byte projection; `element` and `slice` check element ranges before
multiplication. Typed reads, writes and atomics reject a different pointee type. Narrow writes check their range
instead of silently truncating. `PhysicalAddress` values have separate load/store methods for DMA pointer fields.
These views do not own an allocation or establish borrow lifetimes; they do not prevent use after an owner frees it.

A view of a fixed record reads and writes the record's fields by name. For `at: VirtualAddress<Header>`,
`at.count` reads the field and `at.count = v` writes it, at the compiler's offset: no offset constant is written.
`at.count += 1` reads, then writes. A numeric field reads as its value type (`u16` as `u64`, `i32` as `i64`, `f32` as
`f64`), and a write checks that the value fits the field. A field that is a record gives the view of that record, so
`at.origin.x` reaches a nested field and `const origin = at.origin;` keeps a `VirtualAddress<Point>`. A record field
has no write. An access checks the field against the view's bytes. A view of a whole record has its size as a
constant, so the check folds away and the access is one load or one store. `Target.prefix<T>(address, bytes)` is a
view of the first bytes of a `T`, for a message of the length its sender gave: a field past them faults, and
`Target.bytes(view)` tells which fields it holds.

`at[i]` is element `i` of a view's region, checked against the region's size: the value of a scalar element, read
or written, and the view of a record element (`ring[i].control = v`). A field of type `Fixed<T, N>` (gizlang/target)
is `N` values of `T` in a row, as a C array in a struct; through a view it is the region of those values, so
`at.name[i]` is checked against `N`. `Target.view<T>(address)` is the view of the one `T` at an address.

An update of a field of a call's view, `entry(at).holders -= 1u`, calls once: the view is held, then read and
written. A constant whose value is a layout query (`const SIZE = offsetOf<Entry>("size");`) is a constant
everywhere a literal is: a list of such constants is one global, with no allocation.

A number of wire data in big-endian order is a field of type `Big16`, `Big32` or `Big64` (gizlang/target): the field
is its bytes, `Target.big16(header.length)` reads its value and `Target.setBig16(header.length, n)` writes it. A
union of C is a second view of the same bytes: `Target.project<A, B>(view, 0)`.

A field of type `Pointer<T>` holds the address of a `T`, as a C pointer in a struct. Through a view or an MMIO
region it reads as the `VirtualAddress<T>` it points to, and a write takes one: `node.next.value` follows it, and
`node.next = other` sets it. A row of them is `Fixed<Pointer<T>, N>`. `Target.none<T>()` is the view at address 0,
and `Target.isNone(view)` tells whether a pointer points nowhere. `Target.truncate<u32>(value)` keeps the low bits of
VALUE that fit a `u32`: a store of a wider number into a narrower field says so with it, since the field checks
the range.

```typescript gizlang
import * as Target from "gizlang/target";
type Point = { x: u16; y: i32; };
type Header = { magic: u16; count: u16; sequence: u32; origin: Point; };
function next(at: Target.VirtualAddress<Header>): u64 {
    at.sequence += 1u; at.origin.y = -5;
    return at.sequence;
}
```

Their ordinary reads and writes are non-volatile. The optimizer may combine repeated reads; use an MMIO region for
device registers, and atomic operations for memory shared between threads. A record that another CPU, thread or
device writes is declared `@Shared @Packed type Ring = {...}`: a view of it has no fields (E_TYPE), so every access
goes through `mmio<Ring>(address)`, one volatile access each. A `@Shared` record that is a field of a plain
record, as a lock word or a counter, reads through the plain record's view as an `MmioRegion` of it
(`entry.holders.value`), and `Target.regionBits(region)` is its address for an atomic operation.

`Atomic` (gizlang/target) is such a record of one 64-bit word: a lock, a counter, a list head or a flag that several
CPUs change at once. A field `count: Atomic` reads as `entry.count.value`, and `Target.atomicLoad`, `atomicStore`,
`atomicAdd`, `atomicSwap` and `atomicCompareExchange` change it. A kernel reaches the running CPU's own record
through its GS base: `Target.cpuLocal<Cpu>()` is a `CpuLocal<Cpu>`, whose fields, 64-bit words or records and rows of
them, read and write with one GS-relative access each (`cpuLocal<Cpu>().ticks += 1u`).

`MmioRegion<Device>` is a separate register mapping. `unsafeMmio<Device>(rawAddress, byteCount)` establishes its
checked bounds; the caller still establishes device ownership, mapping/cache attributes, register permissions and
lifetime. `mmioRead8/16/32/64` and `mmioWrite8/16/32/64` check alignment, range and narrow write width and use the
compiler's volatile target primitives. Normal memory reads, writes and atomics do not accept an MMIO region, and
different device types do not implicitly convert. Device-specific barriers and side effects remain the driver's job.
When the Device is a packed record of its registers, `mmio<Device>(address)` gives its region, and `region.field`,
`region.field = value` and `region.field |= bits` read and write each register with one volatile access of its width.
A record field is the region of that block of registers, and a `Fixed<T, N>` field is a row: `region.ring[i]` reads
or writes element I, checked against N. Memory a device reads or writes by DMA (rings, descriptors,
contexts) goes through such a region too: a view's plain accesses may be combined, dropped or moved.

The raw atomic loads and stores of `gizlang/target` cover 8, 16, 32 and 64 bits. A load's order is 0 (relaxed),
2 (acquire, the default) or 5 (sequentially consistent); a store's is 0, 3 (release, the default) or 5.
An invalid order traps before accessing memory. Addresses must have the natural alignment of their storage width.

`machine_fetchAdd`, `machine_swap` and `machine_compareExchange` also have 8, 16 and 32-bit forms. They truncate inputs
to the storage width and zero-extend the old value. Their optional order is 0, 2, 3, 4 (acquire-release) or 5 (default).
Compare-exchange takes a separate failure order (0, 2 or 5), which must be no stronger than success: a relaxed or release
success permits only relaxed failure, acquire or acquire-release also permits acquire failure, and seqCst permits all
three. The default failure order (-1) takes the success order's load part. `machine_fence` takes the same orders as
read-modify-write; a relaxed fence does nothing. These operations share the same invalid-order trap contract.

`machine_cacheFlush(address)` cleans and invalidates one cache line (`clflush` on x86-64, `dc civac` on AArch64).
Complete a sequence with `machine_cacheSync()` (`mfence` or `dsb sy`). This device-memory operation is separate from
atomic ordering and MMIO. `machine_cacheType()` reads AArch64's CTR_EL0; bits 19:16 give log2 of the data line size in
four-byte words. The caller establishes mapped addresses and instruction availability, including OS permission on Arm.
`Native.flush` validates its range and handles line iteration; an empty range touches no address.

## Statements and expressions

### Bindings and assignment

- `const` bindings are immutable. `let` bindings are mutable.
- `x op= y` means `x = x op y`, for `+ - * / % & | ^ << >>`. The compiler evaluates an index
  only one time when it is not a plain name or literal. Thus `counts[i64(b)] += 1` calls `i64`
  one time.
- Assignment and the statement `.push(x);` work at any path of fields and cells in a `let`
  local: `o.name = n`, `o.rows[i][j] = x`, `ps[0].x = 1`, `o.items.push(x)`. They change
  only the value of that local, in place. Copies made before keep their values. On a parameter
  that is not `mut`, or a `const` that stays a `const` ([TYPESCRIPT](typescript.md)), both are
  refused: `v.push(x)` with `E_IMMUTABLE`, and `p.items.push(x)` with `E_BORROW`. The longer Vec
  would be lost.

### Control flow

- `if (...)`, `else if` and `while (...)`.
- `for (const i of range(lo, hi))`, `for (const x of v)` over any Vec expression, and
  `for (init; condition; update)`.
- `return`, `break` and `continue`. `break` and `continue` apply to the innermost loop of the
  same function. Owned locals bound after the start of the loop are released on the way out.
- The exhaustive statement `switch (value.kind) { ... }` narrows a union by its `kind`:

```typescript gizlang
type Shape = | { kind: "circle"; radius: f64; } | { kind: "square"; side: f64; };

export function area(shape: Shape): f64 {
    switch (shape.kind) {
        case "circle": { return 3.0 * shape.radius * shape.radius; }
        case "square": { return shape.side * shape.side; }
    }
}
```

Each `case` covers one kind, one time. A `switch` that covers every kind needs no `default` and no
`return` after it. A kind that no `case` covers is `E_MATCH`.

### Closures and function values

- Arrow functions `(x: i64): i64 => { ... }` capture immutable values by value. A `let` that one names is a
  shared cell (a `Ref`): the function and its lambdas see each other's changes. A `let` that changes only before the
  first statement that makes such a lambda is captured by value instead, with no cell. They cannot capture views or `mut`
  parameters. A `mut` argument or a changing method reaches a cell in the call a statement runs first
  (`grow(x);`, `const n = x.pop();`, `expect(e.get(k)).toBe(1);`); elsewhere in an expression it is `E_IMMUTABLE`.
- Named functions are values too.
- A function type `(x: i64) => i64` (`=> void` for no result) is a value type. A field, a
  `Vec` element, a parameter or a result of that type holds any closure or named function
  with that signature: `const fs: Vec<(x: i64) => i64> = [double, (x) => x + 1]`.
  `s.area()` calls a field.
- An untyped lambda gets its parameter types from the function type, and its result type when it declares none. So a
  named function or a lambda that it returns becomes the expected inner function type.
- A function type can declare `throws`: `(q: Q) => R throws E`, or `=> void throws E`. A call through such a value
  propagates its error, as a call of a function that declares `: R throws E` does. Its value is the same as one of
  `(q: Q) => Result<R, E>`, so each goes where the other is expected. An arrow with no result type where a throwing
  type is expected throws too: `return v` gives `v`. Where that type is a generic one (`work: (c: C) => T throws E`),
  an arrow whose body is one `return v` (or `return try v`) takes v's type for T once its parameters have theirs, and
  takes E from the argument that fixes it (`with(n, (c) => c.id * 10, toMine)`). A `throw` in an arrow returns the error only when the arrow
  declares `throws`: `(q): R throws E => { ... }`.
- A function type that returns a function type can be grouped, as in TypeScript: `(a: A) => ((b: B) => R) effects
  {fail}`. A row after the group is the row of the outer function type. Without the group it is the row of the inner one.
- A call through a function value can have any effect, unless the type declares a row:
  `(x: i64) => i64 effects {fail}`. Then calls through it have only those effects, and a
  function that becomes such a value must stay in that row (`E_EFFECT`).
- A closure that holds a `Ref` keeps the `Ref` live while the function value lives. An
  interface value over a record with a `Ref` is such a closure.
- Generic parameters (`f: F`) stay specialized for each closure.
- A plain function type `fn (x: i64) => i64` holds only code: a named function or a lambda
  that captures nothing. It has no count, no root and no trace, so a hot call through it
  costs one indirect call. A lambda that captures a value is `E_TYPE` there. A plain type
  and the function type of the same signature are different types.

### Other expressions

- `value satisfies Type` checks an object literal against a type.
- An object literal that no type expects (`const p = { x: 1, y: 2 };`) has the record type of its field names and value
  types. Two literals with the same fields in the same order have the same type.
- In the object literal of a record, `...r` gives every field that is not written from `r`.
  `r` is a name, field or element of that record type: `{ ...item, stock: item.stock + 1 }`,
  `{ ...order.lines[i], qty: 2 }`. Without an annotation, the literal has the type of `r`.
- An operator on a record is its receiver function of that name: `a + b` is `a.add(b)`, `- * /` are `sub mul div`,
  `< <= > >=` are `lt le gt ge`, unary `-` is `neg`. `===` stays content equality. A number next to a record that is
  a name lifts through its `k`: `x * 2.0` is `x.mul(x.k(2.0))`, `1.0 - x` is `x.k(1.0).sub(x)`. Next to any other
  expression it is E_TYPE, since lifting would evaluate that expression twice: name it first. Tiles, tensors and
  your own vector or decimal types read as math this way (tests/language/functions/record-operators.giz).
- `a ** b` (and `a **= b`) is `a.pow(b)` on every type, right-associative and tighter than `*`: `2 ** 3 ** 2` is 512.
  `f64.pow` is libm pow. `i64.pow` multiplies exactly: `b` must be at least 0, and an overflow fails as `*` does.

## Markup

Markup (TSX) is an expression of type `Html` from `gizlang/html`. Write it as in React:

```typescript gizlang
import {Html} from "gizlang/html";

type Todo = { id: string; title: string; done: bool; };

export function item(t: Todo): Html {
    return <li class="todo" data-k={t.id}><input type="checkbox" checked={t.done}/>{t.title}</li>;
}
```

### Holes and attributes

- A child hole `{x}` takes text (escaped), `i64`, `f64` or `Html` (`Content`).
- An attribute hole takes text or a number (` name="..."`), or a `bool` (`AttributeValue`).
  A `bool` gives the bare name when true and nothing when false.
- Any other type is `E_PROTOCOL` at the hole.
- Quoted attributes and `{"..."}` children are fixed text. The compiler escapes them at
  compile time. In a quoted attribute a backslash is a character, as in HTML
  (`pattern="[a-z\-]"`); only a backslash before the quote is an escape. A `{"..."}` child is
  a string literal, so its escapes apply.
- Element text is HTML as written: entities stay. The whitespace rule of JSX applies: a line
  break and the spaces around it go.
- `<br/>` and the other void elements have no closing tag. `<>...</>` is a fragment.
- `<!-- ... -->` in children is a comment and writes nothing. `{name}` is `name={name}`.
- `class:name={c}` adds `name` to the `class` attribute when `c` is true; `class:name` alone is
  `class:name={name}`. Only an element takes it.

### Components

- A tag that starts with an upper-case letter or has a dot (`<Card title="x">...</Card>`,
  `<Ui.Card/>`) calls that function. The attributes are one record argument. The children,
  if any, are one `Html` argument after it; with children and no attribute, the record is `{}`. A component that may
  be used without either gives them defaults: `function Card(p: Props = {}, children: Html = empty()): Html`.
- A bare attribute on a component is `E_PARSE`, except `else`. `key` is not a prop.

### Directives

Markup takes the directives of [GHTML](ghtml.md#3-markup): `if={c}`, `else-if={c}`, `else`,
`each={x of xs}` or `each={x, i of xs}` (with `key={k}`, which is not written), and on `<template>`
`const={x = e}`, `html={h}`, `match={v}` and `case={Pattern(x)}`. A `<template>` with no directive
is the HTML element.

```typescript gizlang
import {Html} from "gizlang/html";

type Item = { name: string; done: bool; };

export function list(items: Vec<Item>): Html {
    return <ul><li each={item of items} class:done={item.done}>{item.name}</li><li if={items.length === 0}>none</li></ul>;
}
```

The compiler writes such markup with statements that run before its statement, so nothing of the
statement may run before the markup (an argument before it, `a && <p if={c}/>`): that is `E_PARSE`.

### Helpers

There is no spread, `&&` or `? :` in markup: the directives above choose and repeat. In an expression, use these
helpers:

| Helper | Use |
| --- | --- |
| `raw(trusted)` | Trusted HTML, not escaped. |
| `empty()` | No content. |

### Cost

- The compiler joins the fixed parts of each element at compile time. It writes the holes
  into one buffer in order. Thus an element costs the same as to write its bytes by hand.
- Markup must be in a function body. A module constant cannot hold it (`E_PARSE`).
- `out += <li>{x}</li>;` on a `bytes` local or `mut` parameter writes the element directly
  into `out`, with no `Html` value between. A writer function
  (`function row(out: mut bytes, t: Todo): void`) costs the same as to write its bytes by hand.
  A component that returns `Html` costs one more buffer.
- `giz project` prints markup as written.

## Errors

A function that can fail says so in its signature: `function half(n: i64): i64 throws string`. Its callers take the
value (`i64`) of a call: a failure returns from the caller as the same failure, so a caller that throws the same type
needs no code for it.

```typescript gizlang
function half(n: i64): i64 throws string {
    if (n % 2 !== 0) { throw "odd"; }
    return n / 2;
}
function quarter(n: i64): i64 throws string { return half(half(n)); }
function describe(n: i64): string {
    try { return `${quarter(n)}`; } catch (e) { return `failed: ${e}`; }
}
```

- `throw e;` in a function that throws makes the call fail with `e`. In a `try` block it leaves the block.
- `try { ... } catch (e) { ... }` runs the handler when a call that throws, or a `throw`, fails in the block. `e` is
  the failure; its type is that of the first failure of the block, or the one written (`catch (e: string)`), and
  every other failure of the block has it (`E_TYPE`). A block whose calls throw several types takes them all with
  `catch (e: Error)`: each failure is an `Error` by its `toError()` (gizlang/core `Failure`; a method of another
  module is exported), else with its text as the message. `catch { }`, which names no failure, takes any type.
  `break` and `continue` in the block leave the loop around it.
- `try { ... } finally { ... }` (also after `catch`) runs the `finally` block when the statement ends: after the block
  or the handler, on `return`, `break` and `continue` that leave the statement, and before a failure goes on to the
  caller. A `return v;` holds `v` before the block runs. Where nothing can take a failure that the block lets pass
  (a function that does not throw, with no `try` block around), it is a fault (R004) at the call that failed, whatever
  the types of the failures in the block. A fault runs the `finally`
  blocks of the frames it leaves, as a failure does, and then goes on: no `catch` takes it (`Task.contained` holds
  it), and a fault of the block takes its place. A cancelled task ends by a fault (12), so its blocks run too; each
  wait in them faults again. What a cancelled task gives back with a wait is a handle the task owns (the runtime
  closes it), or a section in `using held = Task.shield();`, which a cancel
  does not cut: it takes effect at the task's first wait after the section (a pool's loan, a lock, a taken cell).
- `using x = e;` in a block is `const x = e;` with the rest of the block in `try { ... } finally { x.dispose(); }`, as
  TypeScript 5.2 runs it: `x` is disposed at every exit of the block, and two of them in reverse order. A class names
  the method `[Symbol.dispose]()`, which is its method `dispose`.
- `return v;` in a function that throws returns `v`. `: void throws E` returns no value.
- A call that throws is a fault (R004, as `x!`) when its caller does not throw and no `try` block catches it. The fault
  report says what was thrown first: a string, or a record with a `message: string` field (an `Error`), by its text
  (`gizlang: R004 thrown odd 7`), or a record whose type has the method `message(): string` (an `IoError`), by what it
  says (`thrown cannot open x: no such file or directory`), or a record with a `code: i64` field and no such method,
  by its type and code, or another type by its name (`thrown a Refused`). `x!` of an absent Option says
  `thrown the Option is none (x!)`.
- A failure that says itself is its words where a string is thrown. Its type has the exported method
  `message(): string` (gizlang/core `Said`; an `IoError` says `cannot ACTION PATH: REASON`), or the string field
  `message` (an error record: `JsonError`, `PgError`, `Error`). In a function that throws string, a call that
  fails with such a type throws `e.message()` (`e.message`): as a statement, as a value, in a `return` and under a written `try`.
  `catch (e: string)` takes it so too, and a `finally` or `using` block of that function passes it on as words. No
  caller writes the conversion. A function that throws the type itself passes it unchanged, and a `catch (e)` with no
  type takes the type of the block's failures, which must be one type.
- `main` does not throw, even when it is written `: void throws E`: what it throws ends the program with that fault
  and exit status 1, as an uncaught throw ends a TypeScript program.
- A call that throws is the `Result` itself where a `Result` is expected:
  - a typed `const`, an argument (a generic `Result<T, E>` one too), or a
    `return` of a function that returns a `Result`;
  - a `switch` subject whose cases are the cases of `Result`, the operand of `try`, and `f().kind === "err"`;
  - an untyped `const r = half(n)` that the rest of its block reads as a `Result` (`switch (r.kind)` with `case "ok"` or
    `case "err"` where the value has no `ok` or `err` case of its own, `r.isOk()`, `r.kind === "ok"`,
    or `return r;` in a function that returns a `Result`), or as `try r`, `r!` or `r.unwrap()` where the value is not
    an `Option`;
  - the value of a lambda whose result type its `return`s give: a lambda cannot throw (`Task.spawn(() => read())`).
  A method that `T` lacks and `Result` has reads it too (`f().isOk()`). A call through a function value or an interface method throws when its type declares `T throws E`
  (`take(self: Self, n: i64): i64 throws string;`); one that declares a `Result` returns it.
- Each of these readings warns (W_RESULT_VALUE) and names its rewrite: try/catch, try/finally or `using`, a thunk
  `() => f()` for a Result argument, Task.Reply between tasks.
- Three forms on a throwing call do not warn, as `??` is a form on an Option: `f().valueOr(x)` is the value or x,
  `f().mapErr(g)` throws `g(e)` for a failure e, and `f()!` is the value or a fault. Each is written on the call itself.
- In a function that throws, `x.dispose()`, `x.close()` or `Task.close(x)` after a statement whose call can throw warns
  (W_CLEANUP_SKIPPED): a throw skips it. Write `using x = ...`, or the cleanup in a `finally`. So does `Memory.store(b, v)`
  of a `v` from `Memory.load(b)` or `Memory.take(b)` (W_STOREBACK_SKIPPED): store it in a `finally`.
  A `store` of a `v` loaded from the same cell before a call that can wait (one with `io`) puts back what was read
  before the wait and drops what other tasks changed meanwhile (W_STALE_STORE): hold the value with `Memory.take`
  and store it in a `finally`, so a second task faults with R-40203 and its holder; use `Memory.update` when nothing
  waits.
- A generic function that throws throws in each instance: `half(n).mapErr(g)` is the value, as `half(n)` is.
- A `Fault` (`gizlang/task`: `Task.join` and `Thread.join` of a task or thread that faulted) is a fault again where
  the function does not throw `Fault`. In a function that throws `Fault`, `try Task.join(t)` gives the value and passes
  the failure on. To test whether the task ended without a fault, write `try { Task.join(t); } catch (f) { ... }`.
- A thread's fault is kept for its `join`; without one, its report comes when the task that started the thread ends.
  A thread that serves for the program's whole life (a listener, a device's worker) is made vital with
  `thread.vital()`: its fault ends the process at once with the report and the exit status a fault of main gives.
  Nothing joins a vital thread (a join is a fault).
  `Task.join(t)!` is its value. `Task.ended(t)` only waits: it drops the value, gives false for a task that was
  cancelled or faulted, and prints the report of a fault that was not a cancel on the standard error.
- The runtime prints no report for a fault that a join returns: the `Fault` carries it. `code` is the number, `name`
  is `R001 index out of bounds`, and `message` is the report that main would have printed (the frames in the task or
  thread, and a replay line). `summary()` is the one line for an error message: the code, the name, the reason and
  the innermost frame (`R004 assertion: n > 0 at f (main.giz:3)`). A `Fault` that nothing catches is reported with its
  message, as a thrown `Error` is. A thread's fault that nothing joined is printed when its spawner ends.
- `void f();` runs the call and drops its value, as in TypeScript. A failure of a call that throws is not dropped:
  it goes on to the caller, as in TypeScript. To ignore it, write `try { f(); } catch {}`:
  `try { sys.remove(path); } catch {}` ignores a file that is not there.
- An empty catch holds one statement whose failure changes nothing: a call or an assignment. A catch that
  reads nothing around a return or more than one statement, or one that names its failure and reads nothing, warns
  (W_EMPTY_CATCH): it drops failures that nobody named. Give each fallback at its call (`x = f().valueOr(x)`,
  `f().maybe()`), handle the failure in the catch, or write in the catch why every failure of the block may be
  dropped: `catch { /* no cache: the page is built again */ }` does not warn. `giz fmt` writes the fallback of one
  assignment.
- A try block in which nothing can fail is an error (E_DEAD_CATCH): its catch never runs, and it takes no fault.
  Remove the try and the catch. A generic function and its instances are not checked: a call through the type can
  fail in one instance and not in another.

A union with a case that holds the value, `Result<T, E>` or `Option<T>` from `gizlang/core`, is a value as any other.
`try e` unwraps its first case that holds a value (`ok`, `some`). Any other case of `e` returns from the function. It
becomes the case with the same name in the declared result type. That case must have the same payload types. A
record declared with no value (`let r: T;`) has each optional field `undefined`, as `Option` starts with `none`.

```typescript gizlang
import {Option} from "gizlang/core";

function first(v: Vec<i64>): Option<i64> {
    if (v.length === 0) { return undefined; }
    return v[0];
}
export function firstTimes100(v: Vec<i64>): Option<i64> {
    const q = try first(v);               // returns undefined when v is empty
    return q * 100;
}
```

- Error unions widen by case name. `try` on `| {kind: "ok"; ...} | {kind: "empty"}` works in
  a function that returns `| {kind: "ok"; ...} | {kind: "empty"} | {kind: "range"; ...}`.
- Faults (overflow, bounds, `assert`) are not values. They stop the call. Refer to
  [Diagnostics](#diagnostics).

## Types and values

| Type | Meaning |
| --- | --- |
| `i64`, `u64` | Checked integers. Overflow, division by zero and out-of-range shifts fail. `wrappingAdd`, `wrappingSub` and `wrappingMul` are modular. |
| `f64` (`number`) | Strict IEEE double. There is no fast-math. |
| `i8` to `i32`, `u8` to `u32`, `f32` | Storage widths for record fields, union fields and Vec elements. A `Ref` can hold records of them. `Ref<u8>` alone is an error. A read widens to `i64`, `u64` or `f64`. A write that does not fit fails (R003, as for a byte of `bytes`). An `f32` write rounds. Locals, parameters and results are 64-bit. The exception is a native function, which uses its C types ([C and C++](../guides/c-cpp.md#types)). |
| `bool` (`boolean`) | True or false. |
| `string` | Valid UTF-8. `.length`, indexes and `slice` count UTF-16 code units, as in TypeScript; `.byteLength` and the `byte*` members count bytes ([Built-in functions](#built-in-functions)). A string never holds half of a surrogate pair. A range (`slice`, `substring`) keeps a character above U+FFFF only when both of its units are in it, and `charAt`, `at` and `s[i]` at its second unit give `""`. The members that give numbers (`length`, `charCodeAt`, `codePointAt`, `indexOf`) give TypeScript's values; `split("")` and `for...of` give whole characters. Literal escapes are `\n \r \t \b \f \" \' \\ \/`, `\uHHHH` (a surrogate pair gives one scalar), `\u{H...}` (one to six hex digits, up to U+10FFFF) and `\xHH` (U+00HH, as in TypeScript). `\'` is only in a `'...'` literal. Any other escape is `E_LITERAL`. |
| `bytes` | Immutable bytes. Write literals as `b"..."` in ASCII. Write any other byte as an escape: `b"\xff"` and `b"\u00FF"` are byte 255, and each escape is one byte. Thus a raw `b"ÿ"` and `b"\u0100"` are `E_LITERAL`. |
| `Vec<T>` (`T[]`) | An immutable vector value. `push` returns the longer vector. `map` allocates one time. `v.map<T>(callback)` selects the element storage explicitly: callback values widen as usual, then each write checks the integer range or rounds to `f32`. Without a type argument, the value type of the callback sets the elements. |
| `View<T>`, `MutableView<T>` | Numeric borrows, for parameters only. They never escape. Mutable views cannot be aliases. A local `Vec<T>` lends its cells to one for a call; a `MutableView` takes a `let` local only. |
| `Ref<T>` | Managed identity on the precise heap (`gizlang/memory`). The heap collects when allocation has doubled since the last collection. `collect()` collects immediately. |

### Value semantics and memory

- Strings, bytes and vectors are values. A change to one binding never changes another binding.
- They are reference-counted and copied only when shared. Thus `v.push(x)` and
  `s = s + t` on a `let` local append in place, in amortized constant time.
- Memory is released when its last owner goes away. Values need no collector. A `Ref<T>` (a class instance, a captured
  `let`) lives on its World's heap, and a tracing collector frees cycles of Refs ([MEMORY](../internals/memory.md)).

### Optional values

Optional values are `Option<T>` of `gizlang/core`, with no import. `x?: T` (a field or parameter), `T | undefined`
and `T | null` are `Option<T>`.
- Where an Option is expected, `undefined` (or `null`) is none, and a `T` is some of it. So these work:
  `return undefined;`, `{ name: "a" }` without an optional field, `Options("h", 5)` without the trailing optional
  fields, and a call without an optional parameter.
- `a?.b`, `a?.[i]` and `a?.m()` give the Option of the rest of the chain. `a` runs once, in its order in the
  expression.
- `x!` is `x.unwrap()`: a fault when there is none. Of a value that is never absent (not an Option or Result), `x!` is `x`, as in TypeScript (`v[0]!`).
- `x === undefined` and `x !== undefined` test the case and narrow `x`, as `x.kind` tests do. Where `x` is some, `x`
  reads its value (`x.value`). `x.kind`, `x.value` and the Option methods still read the Option.
- A parameter default is any expression: `function f(n: i64 = 1, tag?: string, items: Vec<i64> = make(n))`. A
  literal, `[]` or `undefined` is filled in at the call; any other default is computed in the function when the call
  leaves it out, and may read the parameters before it.

### Built-in functions

A built-in or SDK name that the compiler writes for a form (the `filled` of `new Array(n).fill(x)`, the `string` of a
template hole, the `undefined` of `p?.name`, the `Map` of `Record<K, V>`, the `Unit` of `Promise<void>`) is always the
built-in or the SDK's: a declaration of the program with that name does not change the form. The forms read their
written roots as the ambient names: `Math.PI`, `console.log`, `String(x)`, `JSON.parse`, `Array.from`,
`new Array(n).fill(x)`, `Promise.all` and `Vec.withCapacity` keep their meaning beside a local or function of that name.

| Built-in | Meaning |
| --- | --- |
| `x.length` | The elements of bytes, a Vec or a view. For a string, `s.length` is its UTF-16 code units, as in TypeScript (`s[i]` and `s.slice(a, b)` count them too). Its bytes are `s.byteLength`. |
| `s.byteLength`, `s.byteAt(i)`, `s.byteSlice(a, b)`, `s.byteIndexOf(x, from)`, `s.byteLastIndexOf(x)` | A string's UTF-8 bytes: their count, byte i (a `u64`), the text of bytes a to b (R001 for a split character), the byte offset of x. |
| `x.slice(start, end)` | A copy of the bytes or elements `start..end`, as TypeScript reads the range: a negative index counts from the end, and each is clamped to the length (`[1, 2].slice(1, 9)` is `[2]`). R001 for a split UTF-8 character. |
| `v.push(x)` | Adds `x` at the end of `v`. For bytes, `x` is a `u64` byte (R003 above 255), or a SIMD value of at most 512 bits whose lanes go on as little-endian bytes in one step (`out.push(u8x8(u32x2([lo, hi])))`). |
| `new Array<T>(n).fill(x)` | A new Vec of `n` copies of `x` (a T; without `<T>`, of the type of `x`, or the element type where a `Vec<T>` is expected, so a record literal needs no annotation) (R001 for `n < 0`). A scalar is set as one block fill; a value that owns memory (a string, a Vec, a record holding one) is shared, each cell with its own reference, and a Ref is the same object in every cell. Where `bytes` are expected, it gives `n` copies of the byte `x`: `let out: bytes = new Array<u8>(n).fill(0)`, then write by index, as C writes a buffer. A zero `x` costs only the pages that the program uses. |
| `Vec.withCapacity<T>(n)` | An empty Vec of T with room for `n` cells (R001 for `n < 0`): `n` pushes, or appends of `n` cells in all, never grow it. Where bytes are expected, `Vec.withCapacity<u8>(n)` gives bytes with room for `n`: `let out: bytes = Vec.withCapacity<u8>(n)`. |
| `v.length = k` | `v` (a Vec or bytes) cut to its first `k` cells, as TypeScript shortens an array (R001 unless `0 <= k <= v.length`: a Vec has no holes). A local or a field that no one else shares keeps its buffer and capacity, so a bound reserved with `withCapacity` is shortened without a copy; a shared one gets a copy of the cells it keeps. |
| `a + b`, `a += b` on Vecs | A Vec of the cells of `a` then of `b`, for a Vec whose cells hold no buffer (numbers, bools, records of them). One memcpy of `b`; `a += b` on a local or a field appends in place when no one shares `a`. A list literal on the right takes the type of `a`. |
| `mulHigh(a, b)` | The high 64 bits of the 128-bit product of two `u64` values. With `wrappingMul`, this gives the whole product. |
| `f64Bits(x)`, `f64FromBits(u)` | The IEEE bits of an `f64` as a `u64`, and back. |
| `f32Bits(x)`, `f32FromBits(u)` | `x` rounded to `f32` (as an `f32` field stores it), as its 32 bits in a `u64`, and back. R003 if `u` has more than 32 bits. |
| `trailingZeros(u)`, `leadingZeros(u)`, `countOnes(u)` | The bit counts of a `u64`, as `i64`. 0 has 64 zeros. |
| `===`, `<`, ... on strings and bytes | Bytewise comparison. For strings, this is code point order. |
| `string(x)` | Bytes as a string, or a number or bool as text. Bytes that are not UTF-8 never fault: each ill-formed part becomes U+FFFD, as a `TextDecoder` gives it; a reader that must refuse them asks `bytes.isUtf8` first. An `f64` gives the text of JavaScript `String(x)`: the shortest digits that read back exactly (`0.1`, `1e+21`, `1e-7`, `NaN`, `Infinity`). |
| `console.log(text)` | Writes `text` and a newline to the console. The effect is `console`. |
| `console.error(text)` | As `console.log`, on standard error. `console.warn` writes there too. |

`Math.f(x)` is the builtin `f(x)` unless a namespace named `Math` has the member.

### Conversions and equality

- There are no implicit conversions. Use `i64(x)`, `u64(x)` or `f64(x)`.
- `i64` and `u64` of an `f64` truncate toward zero. NaN or a value out of range is fault 3.
- Equality is strict and typed.
- `===` compares the content of records, unions and Vecs: fields, the active case and its
  fields, and items. This also applies to a recursive type.
- These types have no `===`: a record with hidden fields (`_name`, for example `Map`, whose
  layout can differ for equal contents), views and functions.
- `===` on `Ref` values (class instances) compares identity: the same object.

## SIMD

A SIMD type holds lanes of one width in one value. Its name has the form
`<i|u|f><bits>x<lanes>`, for example `u8x32`, `i32x8` or `f64x4`.

- The lane width is 8, 16, 32 or 64 bits. Float lanes are 16, 32 or 64 bits.
- The lane count is a power of two from 2 to 64.
- The total size is a maximum of 2048 bits.
- `Simd<T>` is 512 bits of `T`. For example, `Simd<f32>` is `f32x16`.
- SIMD values are locals, parameters and results. A record field, a Vec item or a `Ref`
  cannot hold one.

The compiler does not know the CPU. The same code runs as AVX-512 on a CPU that has it, and
as AVX2, NEON, SSE or scalar code on other CPUs.

Every build is for any x86-64 or ARM64 Linux, static with the Gizlang C library in it. No build is for the CPU
of the machine that builds it, so a program built on one machine runs on all others. On x86-64,
each function that uses SIMD types wider than 64 bits also has copies for x86-64-v3 (AVX2, FMA) and v4 (AVX-512),
and its first call takes the copy for the highest level that the CPU has. All other code is
compiled once, for the baseline. `GIZLANG_CPU=x86-64|v3|v4` selects one level. A `-O0` program
(`--fast`, tests) has only baseline code of its own, and the SDK kernels that it links have their
copies. On ARM64, the baseline (ARMv8-A) has NEON.

| Form | Meaning |
| --- | --- |
| `T(x)`, `T([a, b, ...])` | `x` in every lane, or the given lanes. Give as many lanes as `T` has. |
| `T(v)` | Another SIMD value, lane by lane, when the lane counts are equal. Integers wrap. Floats to integers saturate, and NaN becomes 0. When only the sizes are equal, its bits (`u8x16(u64x2(...))`). |
| `T(data, i)` | The lanes stored from `i`. `data` is bytes or a string (little-endian bytes from byte `i`), a Vec of the lane width, or a view of 64-bit lanes (from element `i`). A range past the end is fault R001. |
| `data[i] = v` | Stores the lanes of `v` from `i` into a `let` bytes or Vec, or into a mutable view. |
| `out.push(v)` | Appends the lanes of `v` to bytes `out` as little-endian bytes: one check of the buffer and one store. |
| `v[i]`, `v[i] = x` | One lane, widened as a storage width is. The second form sets a lane of a `let` local. R001 out of range. |
| `+ - *`, `/` (float lanes), `& \| ^ ~ << >>` (integer lanes), unary `-` | Lane by lane, with wrap. A scalar of the lane value type on either side applies to every lane. A shift uses its count modulo the lane width. `>>` is arithmetic on signed lanes. |
| `=== !== < <= > >=` | A mask: the unsigned type of the same shape, with all bits set where the comparison is true. |
| `select(mask, a, b)`, `any(m)`, `all(m)`, `bitmask(m)` | The lane of `a` where the mask lane is not zero, else the lane of `b`. Whether some or all lanes are not zero. The top bit of each lane as a `u64`, with lane 0 lowest. |
| `shuffle(a, [k, ...])`, `shuffle(a, b, [k, ...])` | The lanes at constant indexes of `a`, then of `b`. The result has as many lanes as indexes. |
| `lookup(table, i)` | For a table of any lanes of any type, its lane at each lane of `i` modulo its lane count, with as many lanes as `i`. One instruction: a `u8x16` table with any index `pshufb` or NEON `tbl`; a table that fills one register and is as wide as the index `vpermb` (`u8x64`, AVX-512 VBMI, else lane by lane, so prefer 32 lanes there), `vpermw` (`u16x32`), `vpermps` (`f32x16`, a 4-bit codebook) or `vpermd`. Tables wider than 512 bits split into smaller lookups selected by index bits; a `u16x64` table holds a 64-entry codebook without a dynamic stack table. |
| `reduceAdd`, `reduceMin`, `reduceMax` | One lane value. A float sum can add in any order. |
| `aesRound(state, key)`, `aesRoundLast(state, key)`, `clmul(a, b)` | One AES encryption round of a `u8x16` (SubBytes, ShiftRows, MixColumns except in the last round, then the key), and the 128-bit carry-less product of lane 0 of two `u64x2`. One instruction each: AES-NI and PCLMULQDQ, or ARMv8 AES and PMULL. Call them only where `cryptoInstructions()` of `gizlang/machine` is true. |
| `min`, `max`, `abs`, `fma`, `saturatingAdd`, `saturatingSub`, `floor`, `ceil`, `round` | Lane by lane. `round` rounds to even. Float `min` and `max` ignore a NaN. `fma`, `floor`, `ceil` and `round` also take an `f64`. |
| `len`, `sqrt`, `wrappingAdd/sub/mul`, `mulHigh`, `trailingZeros`, `leadingZeros`, `countOnes` | The scalar built-ins, lane by lane. `len` is the lane count. |
| `prefetch(data, i)` | Starts to load cell `i` of a Vec, bytes or view into the cache, for a walk that reads it soon (`llvm.prefetch`). With a `u64` it is byte `i` at that raw address, as `_mem_load` reads it. It never faults, also past the end. True. |

A 64-entry integer table with 16-bit lanes and 32 lookup indexes uses one two-source word permutation in an
x86-64-v4 function. Other CPU levels keep the portable lookup. Signed indexes still wrap modulo 64; floating-point
tables keep their own lane type.
Small SIMD-returning helpers without loops or recursive calls inline into their callers, so intermediate vectors
stay in registers across their operations. Large functions and loops keep the normal inlining policy.

```typescript gizlang
function digits(text: bytes): i64 {   // ASCII digits, 32 bytes a step
    let count = 0;
    let i = 0;
    while (i + 32 <= text.length) {
        const v = u8x32(text, i);
        count += countOnes(bitmask((v >= 48u) & (v <= 57u)));
        i += 32;
    }
    while (i < text.length) { if (text[i] >= 48u && text[i] <= 57u) { count += 1; } i += 1; }
    return count;
}
```

## Standard library

Import an SDK module by name: `import {join} from "gizlang/text";`. The SDK modules are written
in Gizlang, unless this section says otherwise. Tasks, files, the network, native libraries
and live state are in [SYSTEM](../internals/system.md).

The module `gizlang:NAME` is the file `sdk/LAYER/NAME.giz`, as `sdk/package.json` gives its path. The layers are
packages of `PACKAGES`, and a module imports only its own layer and those below it:

| Layer | Holds |
| --- | --- |
| `sdk/core/` | Language values, text, collections, system, tasks, time, JSON, crypto, compression, regex, locale |
| `sdk/format/` | CSV, HTML, PDF, images, protobuf, journal, erasure codes |
| `sdk/net/` | HTTP 1-3, TLS, gRPC, mesh, gateway, ACME, metrics, the model hub client, workers |
| `sdk/sql/` | PostgreSQL, SQLite and ODBC clients |

A package outside the SDK names the layers it imports in its `depends`.

Hardware and models are toolchain libraries, imported by their own names as GizDB is ([COMPILER](../internals/compiler.md)
"Library modules"). Their sections below use those names.

| Library | Folder | Holds |
| --- | --- | --- |
| `gizhw:NAME` | `hw/` | The machine, devices and their readings, GPUs and GPU kernels, NPUs, cameras, audio, video codecs |
| `gizai:NAME` | `ai/` | Tensors and network operations, autograd, networks, classical ML, tokenizers, LLM, diffusion, video, ONNX, the AI client |
| `gizgame:NAME` | `game/` | Entity/component state, fixed-step simulation, scenes, prefabs and bindings to shared graphics animation |

`gizai` imports `gizhw` and the SDK; `gizhw` imports only the SDK. An import prefix says where a module resolves:
`gizlang:` is the SDK, and a library name is a toolchain library, which no dependency can take.

### `gizlang/core`

- `Option`, `valueOr`, `??` and `!`. `f().valueOr(y)` gives the value of the call `f()`, or `y` when it fails. `f()!`
  gives the value, or faults with R004 and the error text, as an uncaught throw does (a string, or an Error's message).
  `x ?? y` gives the value of the `Option` `x`, or `y`, which runs only when `x` is none.
- `assert(false)` ends a path, as `return` does.

#### Option methods and call forms

**Optional results.** `find` gives an `Option` rather than a -1 index, and `??` takes a missing
value's fallback lazily. `Task.zip(first, second)` starts two independent tasks and joins both,
returning a typed pair or Fault.

**Map optional results.** `option.map((value: T) => f(value))` returns `Option<U>` without unwrapping.
`option.andThen(f)` chains a function that returns `Option<U>`. The compiler dispatches `Vec.map` to its vector builtin
and other `map` calls to their typed receiver methods.

**Inferred callback results.** For `Option<T>`, `.map(x => f(x))` infers both the `x: T` input and the result type from
`f(x)`. Generic callback parameters can use the same syntax after earlier call arguments establish their types. The
compiler keeps effect checking and preserves absent/error branches.

**Callback parameters.** A generic callback parameter bounded by a function type
(`F extends (value: T) => bool`) gives a lambda its parameter types, and `F` stays the lambda's
own closure type.

**Composing fallible calls.** `f().mapErr(e => explained(e))` converts only the failure of a call (a failure that says
itself needs none in a function that throws string).
`try parser(input).mapErr(e => explanation(e))` propagates a mapped error without a temporary default and a two-case
`switch`.

### `gizlang/text`

String methods:

- `indexOf`, `includes`, `startsWith`, `endsWith`, `split`, `replaceAll`, `repeat`.
- `trim`, `trimStart`, `trimEnd`, `padStart`, `padEnd`, `lastIndexOf`.
- `toUpperCase` and `toLowerCase`. These change ASCII letters only.

Functions:

| Function | Meaning |
| --- | --- |
| `join(parts, sep)` | Joins strings. |
| `parseI64` | A union by `kind`: `"ok"` (with `value`), `"invalid"` or `"overflow"` (each with `offset`). |
| `parseF64` | An `Option`. |
| `decimalPrefix(data, start, end)` | The number at a byte range, read one time with eight digits for each step. Gives its value, its end, and whether it is valid number text or strict JSON. `parseF64`, `csv` and `json` share it. |
| `readU16LE`/`BE`, `readU32…`, `readU64…`, `readF32…`, `readF64…` | Binary fields at an offset, unsigned. |
| `writeU16LE(out, value)` … `writeF64BE` | Append binary fields. |
| `packI64s(out, v)`, `packF64s`, `packU32s`, `packF32s`; `unpackI64s(data, at, n)` … `unpackF32s` | Append or read a whole little-endian array, 64 bytes a SIMD step: the same bytes as one `write…LE` for each value. |
| `signed(u, bits)`, `unsigned(i, bits)` | Two's complement conversion. |
| `writeF64(out, x)` | Appends the shortest digits of `string(x)` without a temporary string (Schubfach). |
| `fixed(x, digits)` | The `%.*f` of printf: exact, with ties to even. |
| `radix(n, base)` | `n` in base `base`. |
| `base64Encode`, `base64Decode` | Base64. The runtime uses AVX2 when the CPU has it. |
| `base64UrlEncode`, `base64UrlDecode` | Unpadded URL-safe Base64. Decoding refuses noncanonical text. |
| `hexEncode(bytes)` | Lowercase hexadecimal. |
| `hexDecode(text)` | `Option<bytes>`. It accepts upper and lower case and whole bytes, also empty input. It rejects odd widths, white space, prefixes and non-hex characters before it allocates. |
| `uvarintSize`, `writeUVarint`, `readUVarint(data, offset, bits)` | Unsigned LEB128. |
| `varintSize`, `writeVarint`, `readVarint` | Zigzag signed LEB128. |

The varint readers give `{value, next}`, or throw `string`. They reject truncation, invalid
offsets and values larger than the declared bit width (1 to 64). They accept existing
encodings that are not minimal but are in range. Offsets and `next` are byte positions. The
readers do not allocate a slice and do not silently narrow a value.

### `gizlang/path`

Pure POSIX string operations: `join(parts: Vec<string>)`, `normalize`, `dirname`, `basename`,
`extension` and `isAbsolute`.

- `normalize` collapses slashes and `.` segments, and resolves `..`. It keeps leading relative
  `..` segments, and stops at `/` for absolute paths. It removes trailing slashes. An empty
  result becomes `.`.
- `join` ignores empty parts and normalizes their concatenation. A later absolute part does
  not reset the path.
- `dirname` and `basename` ignore trailing slashes. They do not resolve dot segments. The
  `dirname` of an empty or bare name is `.`. The `basename` of `/` is empty.
- `extension` includes the last dot. It is empty for a leading dot and for the names `.` and `..`.
- Backslashes are ordinary characters.
- These functions do not access files. They do not relax the path restrictions of a `Dir`.

### `gizlang/unicode`

Unicode 17.0.0. The tables are generated from the UCD (`tools/unicode`).

- `codePoints(text): Vec<i64>` and `fromCodePoints(points): string`.
- `codePointAt(text, byteOffset): CodePoint` reads one scalar and returns its `value` and the `next` byte offset. The offset must be a UTF-8 character boundary.
- `appendCodePoint(out, scalar): void`. This is the shared UTF-8 encoder. Scalars exclude surrogates.
- Full case mapping with `toUpper` and `toLower` (`Straße` → `STRASSE`, final sigma), and `fold`.
- `normalize(text, "NFC" | "NFD" | "NFKC" | "NFKD")`.
- `graphemes(text): Vec<string>`: extended grapheme clusters (one emoji family, one flag).
- `slug(text): string`: a fragment id or address. It lowercases the NFC form and keeps letters, marks
  and digits (General_Category L, M, N). Each run of other scalars becomes one `-`. There is no `-` at
  either end. A text without letters or digits gives `""`. Example: `slug("Café API_2!")` is `"café-api-2"`.
- `width(text)`, `graphemeWidth(grapheme)` and `codePointWidth(cp)`: the cells text takes on a terminal. A wide
  (East Asian) character or an emoji takes two, a combining mark, a joiner or a format character none. Every program
  measures terminal text with these.
- `isEmoji(grapheme: string): bool`: true for exactly one RGI emoji. It accepts basic emoji
  and the listed keycap, flag, tag, modifier and ZWJ sequences.

The case methods of `gizlang/text` stay ASCII, for protocol text.

### `gizlang/regex`

JavaScript regular expressions, in time linear in the text, as in RE2. There are no
backreferences and no lookaround.

- `regex(pattern, flags)` gives a `Regex`, or throws `RegexError`.
- Then use `test`, `matchAt(text, from)` (the spans), `exec(text)` (the texts, as in TypeScript), `matchAll`,
  `count`, `replaceAll` (`$1`, `$&`, `$$`)
  and `split`. Offsets are byte offsets. `m.group(i)` gives a group.
- Flags: `i` (ASCII), `s`. `g` and `u` have no effect.
- Literal prefixes and required substrings skip starts that cannot match. Small literal
  alternatives use selective byte scans. Lazy loops with literal delimiters record captures
  directly. Other patterns use a bounded lazy DFA and capture replay, without an allocation
  for each character.

### `gizlang/crypto`

SHA-256 uses the CPU's SHA instructions when it has them, chosen at run time.

| Function | Meaning |
| --- | --- |
| `sha256`, `sha512` | SHA-256 and SHA-512. |
| `newSha256`, `newSha512` | Incremental hashes with `update` and a `digest` that does not consume the state. |
| `hmacSha256`, `hmacSha384`, `hmacSha512`, `hmacSha1`, `hkdfSha256` | HMAC and HKDF. `hmacSha1` is for protocols that name it (TOTP). |
| `blake2b(data, length)` | BLAKE2b (RFC 7693), 1 to 64 bytes, unkeyed. |
| `argon2id(password, salt, passes, memoryKib, lanes, length, secret, data)` | Argon2id (RFC 9106) for stored passwords. `pbkdf2Sha256` and `bcrypt` read older hashes. |
| `equal` | Constant-time byte comparison. |
| `chacha20Poly1305Seal`/`Open`, `aes256GcmSeal`/`Open`, `aes128GcmSeal`/`Open` | Authenticated encryption (ciphertext plus tag). `Open` gives an `Option`. Both are Gizlang and run in constant time; AES-GCM is bitsliced. |
| `x25519`, `x25519Base` | Key agreement. Callers must reject an all-zero shared secret. |
| `ed25519PublicKey`, `ed25519Sign`, `ed25519Verify` | Signatures. |
| `p256Key()`, `p256PublicKey(key32)` | Generate a P-256 private scalar from OS random bytes. Export its public point as 64-byte `x || y`. |
| `es256Sign(key32, message)`, `es256Verify(publicKey64, message, signature64)` | ECDSA P-256 with SHA-256. Signing uses RFC 6979. The signature is 32-byte `r || s`, as ES256 requires. |
| `rsaVerify(modulus, exponent, hash, digest, signature, pss)`, `p384Verify(publicKey96, digest, signature96)`, `p256VerifyDigest` | RSASSA-PKCS1-v1_5 or RSASSA-PSS over a digest by `hashOf(hash, data)`; ECDSA P-384 and P-256 over a digest. |
| `rsaPssSign(key, hash, digest, salt)`, `privateKeyOf(pem)` | RSASSA-PSS by an RSAPrivateKey (DER) in time that depends only on the key size; the first P-256, Ed25519 or RSA private key of a PEM text. |
| `parseCertificate(der)`, `certificatesOf(pem)`, `verifyChain(chain, roots, host, now)` | X.509 certificates with RSA (2048 to 8192 bits), P-256, P-384 or Ed25519 keys; a chain checked against roots, time, host name, key usage, path length and DNS, address and subject name constraints, trying each issuer of a cross-signed certificate (`""` when it holds, else the reason). |
| `p256Jwk(publicKey64)`, `p256Thumbprint(publicKey64)` | Public JWK and RFC 7638 SHA-256 thumbprint. |
| `der(tag, contents)`, `es256Der(signature64)` | Definite-length DER and a DER ECDSA signature. |
| `p256Csr(key32, domains)`, `p256PrivatePem(key32)` | PKCS#10 DER request with a CN and DNS SANs; PKCS#8 PEM private key. Invalid keys or DNS names give `none`. |
| `pemEncode(label, data)`, `certificateValidity(chain)` | PEM encoding and the first X.509 certificate's validity interval in Unix milliseconds. Validity extraction does not verify trust. |

- Keys and seeds are 32 bytes. ChaCha nonces are 12 bytes and must be unique for each key.
  Signatures are 64 bytes.
- Get secure key bytes from `System.randomBytes(n)`.

Named algorithms go through the system's libcrypto (OpenSSL 3), which their first call loads (R015 when the system
has none). The Node `crypto` binding is a thin adapter of these. `randomBytes(n)` reads the OS, as `System.randomBytes`
does.

- `newDigest(name)` (`update`, `copy`, `digest(length)` for XOFs), `digest(name, data)`, `newHmac(name, key)`,
  `hmac`, `pbkdf2`, `scrypt`, `hkdf`, `randomPrime(bits, safe)`, `isPrime`.
- `newCipher(name, encrypt, key, iv, authTagLength)` gives a `Cipher` with `update`, `final`, `setPadding`,
  `setAad`, `tag`, `setTag`; `cipherInfo(name)`, `cipherAccepts(name, keyLength, ivLength)`.
- `Key`: `parsePrivateKey`/`parsePublicKey(data, format, keyType, passphrase)`, `write`, `raw`, `rawKey`,
  `generateKey(kind, bits, curve, exponent, qBits, generator)`, `sign`, `verify`, `rsaCipher`, `derive`,
  `textParam`/`intParam`/`numberParam`/`octetParam`. `keyFromParams(kind, selection, params)` builds a key from
  `textParam`/`numberParam`/`octetParam` values (`SELECT_PARAMETERS|PUBLIC|KEYPAIR`); `ecKeyFromPrivate(curve, priv)`
  derives the public point; `generateFromParams(key)` generates from a parameters-only key (DH).
- `digests()`, `ciphers()`, `curves()` list what this libcrypto has. `lastError()` is its last error text.

### `gizlang/acme`

ACME v2 uses HTTPS, ES256 JWS, and HTTP-01 (RFC 8555). It uses the existing HTTP
client, TLS transport, and JSON codec. OpenSSL commands are test oracles only.

| Function | Meaning |
| --- | --- |
| `certificate(dir, directoryUrl, domains, contact)` | Returns a `Certificate`, or throws `AcmeError`. Uses the stored certificate while more than one third of its lifetime remains. Otherwise, orders and stores a new certificate. |
| `challenge(dir, request)` | HTTP-01 handler. Mount it at `/.well-known/acme-challenge/` on public HTTP port 80 before requesting a certificate. Unknown tokens give 404. |
| `renew(dir, directoryUrl, domains, contact, credentials)` | Starts a task. It renews at two thirds of the certificate lifetime and replaces the shared TLS credentials. The task's value is the error that stopped renewal (`Option<AcmeError>`): join the task to receive it, or cancel it to stop. |
| `jws(key, kid, nonce, url, payload)` | Flattened ES256 JWS. An empty `kid` uses `jwk`. An empty payload is POST-as-GET. |
| `retryAfter(headers, now)` | Reads delta seconds or an HTTP date. Refuses a wait longer than 30 seconds. |

- Give one private `Dir` for each directory URL and DNS name set. Names are sorted and
  made lowercase. Use 1 to 100 distinct DNS names. Wildcards are not HTTP-01 names.
  The first sorted name is the CN and has a maximum of 64 bytes.
- The module stores `account.key`, `domain.scalar`, `domain.key` (PKCS#8 PEM),
  `chain.pem`, and `identity.json`. Keys have mode 0600. A file lock serializes requests.
- `Certificate` has `chain`, `key`, `from`, and `until`. The times are Unix milliseconds.
  `AcmeError` has `stage`, HTTP `status`, ACME `problem`, and `detail`.
- Use an empty contact or a `mailto:` URL. Calling `certificate` agrees to the CA's terms.
- Each request has a 10-second limit. An operation has a 120-second limit. A response has
  a 65,536-byte limit. Polling stops after 30 responses. A bad nonce has at most three attempts.

### `gizlang/math` and `gizlang/random`

- `gizlang/math` has the libm functions on `f64` (`floor`, `pow`, `exp`, `log`, `sin`, `atan2`, `hypot`, …): one Gizlang
  implementation (fdlibm), so a result has the same bits on every system. It also has
  `PI`, `E`, `round`, `min`, `max` and `sigmoid` (no overflow for a large `|z|`).
- `scalbn(x, exponent: i32)` scales by a power of two. It includes binary64
  subnormal rounding and signed zeros. It does not make an intermediate `pow(2, exponent)`.
- The binary64 layout constants (`F64_EPSILON`, `F64_FRACTION_BITS`, ...) and `addCompensated`, a compensated sum that
  refuses a term that is not finite.
- `Semiring` (`zero()`, `one()`, `+`, `*`), `Ring` (and `-`) and `Field` (and `/`) are the algebra of generic numeric
  code: `interface Ring extends Semiring`. A generic function asks for the least one it uses (a sum Semiring, a
  difference Ring), so one algorithm runs on `i64`, `f64`, `f32`, `i32` and `Complex<T>`. `u64` is a Semiring.
- `Ordered` is a type with `<`. An interface member named for an operator (`add`, `sub`, `mul`, `div`, `lt`) is
  implemented by a number's built-in operator, or by the type's method of that name. `Complex<T>` is a Field but not
  Ordered; `T extends Field & Ordered` admits the real ones. `Real` (`extends Field, Ordered`) adds `toF64`.
- `Complex<T>` (`Complex.of(re, im)`, `polar(r, theta)`) has `+ - * /`, unary `-`, `conj`, `norm`, and on
  `Complex<f64>` also `abs` and `arg`. Division scales by the larger part (Smith), so it does not overflow near 1e300.
- `fft(re, im)` transforms a complex signal in place, for any length: radix 2 for a power of two, else Bluestein's
  chirp transform. `inverseFft(re, im)` undoes it. Each root of unity comes from its own `cos` and `sin`.
- Special functions: libm's `erf`, `erfc`, `tgamma` and `lgamma`, with `digamma`, `beta`, `logBeta`, the regularized
  incomplete gamma functions `gammaP` and `gammaQ` (chi-square, Poisson) and the regularized incomplete beta function
  `betaInc` (Student's t, F, binomial). P and Q each come from their own series or continued fraction, so a far tail
  keeps its digits.
- `solveOde(f, t0, y0, t1, tolerance)` solves y' = f(t, y) by the Dormand-Prince 5(4) pair with adaptive steps, forward
  or backward in time. It gives each time it stepped to and the state there.
- `hadamard` is the Walsh-Hadamard transform of an f32 slice in place, in n log n.
- `gizlang/stats` has the sample statistics (`median`, and `medianI64` for integers such as times) and the streaming ones that the SQL aggregates merge: Welford and Chan
  variance, moment matrices, nearest-rank histograms and least squares by Givens QR (`stepOlsFactor`, `fitOls`,
  `olsInference`).
- `gizlang/random` is a seeded generator: `newRandom(seed)`, then `r.next()`, `r.below(n)` and
  `r.float()`.

### `gizlang/time`

- `utc`, `utcMs`, `iso` and `weekday` change milliseconds since 1970 into UTC dates and back,
  as the JavaScript `Date` does.
- `zone(dir, "Asia/Seoul")` reads a TZif v1 to v3 file relative to a `gizlang/system` `Dir`
  at the root of the zoneinfo directory. It gives a `Zone`, or throws `TimeError`. An I/O error
  keeps its `code`.
- `zone.offset(ms)` is the offset in seconds east of UTC. `zone.local(ms)` is a `DateTime`.
- `zone.instant(dateTime)` gives the instant, or throws `TimeError`. It uses the "compatible" resolution of Temporal:
  the earlier instant in an overlap, and forward by the gap for a skipped time.
- POSIX footer rules continue after the transition table. An empty footer keeps the last offset.
- Leap-second files are refused, because instants are POSIX milliseconds.
- `addDays`, `addMonths` and `addYears` operate on a `DateTime`. They keep its clock and
  clamp the ends of months. `daysBetween(from, to)` is the signed difference of civil dates.
  It ignores the clock. Apply `zone.instant` after calendar arithmetic to resolve DST.
- `zone.iso(ms)` includes an offset, with seconds when necessary.
- `parseIso(text)` gives `i64`, or throws `TimeError`, for extended ISO calendar date-times with
  `Z` or `±HH:MM[:SS]`, signed six-digit years, and a maximum of three fraction digits.

### `gizlang/system` summary

The name `sys` is the `System` of the World that runs the code: its files, clock, processes and network. Every
function reads it by that name, with no import and no parameter: `sys.readFile(path)`, `sys.time()`. A thread
(`Task.thread`) runs in a World of its own, so `sys` in its body is that thread's System. A function that does I/O has
the effect `io`; a row without it proves that the function reaches no file, clock or network.

A call that does I/O is a point where the other tasks of the thread may run: a read or write of a stream, and also a
call that names a path (`open`, `info`, `readFile`, `makeDirectories`, `rename`, `remove`, a directory's entries). In
a program that listens, such a call parks its task while the kernel works. Code that runs beside other tasks keeps no
half-done step across one: a value from `Memory.take` is stored back before the call, and a check that a file or folder
is missing is not trusted after it (make it, and take "it exists" as an answer).

`sys` gives `time()` (the wall clock) and `entropy()` (an unpredictable seed). No other code reads either of them. It
also gives:

- `stdin()`, `stdout()` and `stderr()`: the standard streams.
- `spawn(program, args, options)`: starts a child process.
- `run(program, args)`: captures the status and output of a child process.
- `runWith(program, args, options, input)`: `run` with a working directory, environment
  additions and standard input.
- `temporaryDir()`: a private directory. It is removed on close, or at task or World
  teardown. Its `temporaryPath()` lets child programs use it.
- `exit(code)`: ends the process without a print of the result of `main`.
- A POSIX layer that throws `IoError` (its `code` is the negated errno): descriptors (`openFd`, `readFd`,
  `writeFd` with a position or -1 for the cursor, `seekFd`, `syncFd`, `truncateFd`, `closeFd`), metadata
  (`stat(path, follow)`, `statFd`, `statFs`, `access`, `changeMode`, `changeOwner`, `setTimes`), directories
  (`makeDir`, `makeTempDir`, `readDir`, `removeDir`), links (`linkPath`, `symlinkPath`, `readSymlink`,
  `resolvePath`), `renamePath`, `unlink`, `copyFd`; terminals (`isTerminal`, `terminalSize`, `terminalState`,
  `terminalRaw`, `terminalRestore`); OS facts (`hostname`, `osInfo`, `uptime`, `loadAverage`, `memoryInfo`,
  `cpuInfo`, `availableParallelism`, `interfaces`, `userInfo`, `homeDirectory`, `priority`, `credentials`).
  The Node `fs`, `os` and `tty` bindings are thin adapters of it.

A `Dir` adds `rename`, atomic `replaceFile` (staging in the same directory, fsync, rename),
`info` (`FileInfo.size`, `modified`, `kind`, `mode`), `setMode`, `sub`, and a deterministic
`walk` that does not follow links.

`main` prints nothing of its own. Its number result, if any, is the exit status of the process (as `exit(n)`). The compiler ignores a first line that
starts with `#!`. A script imports its own files by relative path (`"./util.giz"`,
`"../lib/x.giz"`). `gizlang FILE` builds them as one package. For more, refer to
[SYSTEM](../internals/system.md#processes-and-standard-streams).

### `gizlang/json`

- `Json` holds null, boolean, number, string, array and object (with ordered keys).
- `parse(text)` gives `Json`, or throws a `JsonError` with its offset. `stringify(value)` gives text.
  They agree with JavaScript `JSON.parse` and `JSON.stringify`, but a lone surrogate escape
  becomes U+FFFD.
- The parser copies each unescaped string one time and decodes escaped runs in slices. It
  indexes wide objects with cached key hashes. Numbers stay `f64`, also integers above 2^53.
- `j.with(key, value)` gives a copy of the object with the field set, in its place or last; `j.without(key)` gives a
  copy without it.
- `parseCommented(text)` reads JSON with comments (JSONC): a line comment (`//`) and a block comment (`/* */`) count
  as space. `parse` refuses them.
- `decodeValue<T>(json)` reads a `Json` value as the type T, as `JSON.parse` reads text
  ([TYPESCRIPT](typescript.md)): a record also from an array of its fields in order, an unknown field skipped, a field
  of code (a function, or an optional or a list of one) left as it starts.
- `schema<T>()` gives T's JSON Schema, without its fields of code. `tuples(schema)` lets each record of plain values
  be written as an array too (`[x, y, z]`). `mismatches(value, schema, closed)` lists where a value breaks a schema,
  one line each with its path (`$.sets[0].file: a string, not 3`); with CLOSED a field the schema lacks is a break too.

`reader(text)` keeps the input without a copy and gives a `JsonReader`:

- Enter a container with `object()` or `array()`. Loop with `key()` or `item()`. They return
  false at the matching end.
- Compare keys with `keyIs(text)` without an allocation. This also works for escaped keys.
- Read a value with `number(): f64`, `integer(): Option<i64>`, `string(): string`,
  `boolean(): bool` or `isNull(): bool`. `isNull` consumes a null. Otherwise it leaves the
  value unread.
- `integer` accepts only integer tokens in the range of `i64`, exactly, also above 2^53. It
  consumes a valid fraction, an exponent or an integer out of range, and gives none.
- `skip()` validates a whole value without a build of it. `key` and `item` also skip any
  unread previous value.
- Finish each nested loop before you advance its parent.
- The reader decodes only the strings that you request. The reusable stack costs O(depth).
  The container limit is 512, as for `parse`.
- `error(): Option<JsonError>` keeps the first error and its byte offset. Later reads stop.
  `fail(message)` stops them with an error of a decoder.
- When you close the root or consume a root scalar, the reader checks the trailing text. If
  you stop early, the remaining text is not checked.
- `giz codec` writes the encoder and decoder of a record type on this reader
  ([TOOLS](../internals/tools.md)).

`writeString(out, text)`, `writeNumber(out, n)` and `writeInteger(out, n)` append one value
to bytes. Thus you can serialize a typed record field by field.
`writeExactInteger(out, n)` writes `n` as a number when `|n| <= MAX_SAFE_INTEGER` (2^53 - 1), else
as a string of its digits. Use it where a browser reads the JSON: a JavaScript number is a double.
`parseLines(text)` reads JSON lines: one value per line, blank lines skipped. A `JsonError` names the line.

### `gizlang/flags`

`parse(words, valued, switches, others)` reads a command line by one rule for every tool. A flag in `valued` is
`--name value` or `--name=value`, one in `switches` is `--name`, and a flag may repeat. An unknown flag throws, unless
`others`: then it stays among the words for a later parse. `Flags.has`, `text`, `all`, `whole` and `real` read the
flags; `whole` and `real` throw on a value that is not a number.

### `gizlang/keys`

`SHIFT`, `CONTROL`, `ALT` and `META` are the modifier bits of an input event. A native window (`gizlang/window`) and a
page's events (`gizapp/client/page`) both give them.

### `gizlang/toml`

TOML 1.0 on the JSON value model:

- `parse(text): Json throws TomlError` reads a document into an object. Tables, arrays of tables, dotted keys and inline
  tables nest as objects and arrays. Integers and floats are numbers (an integer past 2^53 loses its low digits). A
  date, a time or a date-time is a string of its text. A key or a table defined twice is an error with its `line`.
- `stringify(value): string throws TomlError` writes an object: its plain keys, then each table under a header, then
  each array of objects as an array of tables, so `parse` gives the value back. TOML has no null: a null field is left
  out, and a null in an array is an error.

### `gizlang/constraints`

What a field's annotations ask of its value. `@Min(n)` and `@Max(n)` bound a number, or a text's characters;
`@MaxLength(n)` bounds a text; `@Pattern(re)` is a regular expression the whole text matches. A field typed as a union
of string literals (`state: "open" | "paid";`) holds one of them: its description lists them (`values`), so forms
show a select, stored rows are checked and a JSON schema says `enum`. A text may be empty; `@Required` (or `@Min(1)`) says it may not. GizModel's record forms check them (`gizmodel` re-exports the annotations).

- `checkerOf<T>()` compiles T's description once into what its JSON may hold. `checker.check(value)` gives "" or the
  first fault, after its field's path: a field T lacks (`colour: no such field`) or a broken constraint
  (`levels[0].value: 0 is the minimum.`). Whether the value reads as T at all is `readJson`'s.
- `boundsOf(field)` reads one described field's constraints; `Bounds.text` and `Bounds.number` check one value.

### `gizlang/expr`

A lambda as a value that a query engine plans. Where a parameter's type is `Expr<Row, T>`, a lambda literal passed to it
is its expression tree, not a closure: `frame.where((r) => r.price * 2.0 > limit)`. The `Expr` holds `root` (a
`Node`), `slots` and `at`, the lambda itself, which computes the same T of one row. T comes from the lambda.

- A node's `op` is `field` (`field` is the row's field index in `Memory.describe` order, `name` its name),
  `constant`, `slot`, an operator (`+ - * / %`, comparisons, `&& || !`, `neg`, `??`, `?:`, `is null`, `is not null`),
  `cast` (`i64()`, `f64()`) or `call`. The known calls are the text methods `startsWith`, `endsWith`, `includes`,
  `toLowerCase`, `toUpperCase`, `trim` and `length`, and the functions `abs`, `min`, `max`, `floor`, `ceil`,
  `round` and `sqrt`.
- A record the lambda makes (`(r) => ({ region: r.region, total: sum(r.units) })`) is `record`, each field an `as`
  node named by the field. The aggregates `count()`, `sum`, `avg`, and `min` or `max` of one value are calls: a query
  computes each over a group of rows, and `at` over one row (the group of that row alone).
- A part that does not read the row (a captured value, `cfg.limit`) is a slot: it is computed when the call runs, and
  its value is `slots[node.field]`. A tree of one shape is one plan for every call.
- Anything else in the lambda (a statement, another call) is `E_EXPR`. `node.text()` writes a tree as one line.

### `gizlang/state`

Typed values at paths, for one program to own and others to read, change and watch: an operating system's settings,
an app's preferences, a service's configuration.

- A path is segments joined by `/`. A value is JSON. `schema<T>(pattern, rule)` ties a pattern (`*` one segment, a
  last `**` the rest) to a type: a write is read as T, checked by its constraints (`gizlang/constraints`) and RULE,
  and stored as T writes it. `partial<T>(pattern, base, rule)` keeps a layer: only the fields given, each checked as
  T's. `untyped(pattern)` takes any JSON.
- `open(medium, schemas): State`. A medium keeps the keys: `tomlFile(dir, name)` (one TOML file, `revision = N` then
  one entry a path, written whole at each flush through a temporary file and a rename), or the KV engine's log
  (`gizdb/kv/local` `medium(open(dir))`). A program imports the medium it keeps, so a small image links this module and
  `gizlang/toml` alone.
- `get`, `read<T>`, `list(prefix)`. `commit(edits)` runs puts, RFC 7396 patches and deletes, each on the condition
  `expect` (the path has not changed after that revision; 0: it is absent), all or nothing, durable when it answers.
  `changes(prefix, after)` gives each path changed after a revision once, at its last change; a reader too far behind
  gets the prefix whole (`reset`).
- `serve(state, listener, stop, admit)` answers JSON-RPC 2.0 lines on a unix-domain socket: get, list, commit,
  watch and revision, each path through `admit` with the peer's credentials. Commits that arrive together share one
  flush. `connect(socket)` is its client; `gizdb state` its command line.


### `gizlang/metrics`

Counters, gauges and histograms that every task of a process changes without a lock, and their
text in the Prometheus exposition format 0.0.4.

- Declare a metric with its label names and every series (its label values):
  `counter(name, help, labels, values)`, `gauge(name, help, labels, values, scale)` and
  `histogram(name, help, labels, values, bounds, scale)`. Each gives a `Metric`, or throws `string`.
- `metric.at(values)` is the series (an `Option`). Keep it: the lookup is linear.
- `series.add(n)`, `series.set(v)`, `series.observe(v)` and `series.value()` use `i64` values in
  the base unit. `scale` (a power of ten) is the number of base units in one exposed unit.
- `text(metrics)` is the exposition text. `handler(metrics)` is the `GET /metrics` response.
- Two declarations of the same series share one value (`Task.atomicGlobal`).

### `gizlang/xlsx`

Excel workbooks, written. `sheet(name, head)` starts a sheet whose head row is bold, frozen and filtered (a name loses `[]:*?/\` and
keeps 31 characters). `sheet.row(cells)` adds a row of `Cell`s: `blank`, `number` (its decimal text), `text`, `boolean`, `date`
(`YYYY-MM-DD`) or `time` (`YYYY-MM-DD HH:MM:SS`). A date or time becomes Excel's serial day (`serial(v)`) with a date format; one that
does not parse, and a number that does not, is written as text. `sheet.protect()` makes a sheet read-only in a spreadsheet; filtering and
sorting stay free, and no password is set. `workbook(sheets)` gives the `.xlsx` bytes. `column(at)` is the letters of a column (0 is
`A`).

`rows(data, most)` reads the first sheet of a workbook back: at most `most` rows of cell texts, a missing cell `""`. Shared and inline
strings read as their text, a number as its decimal text, a cell with a date format as `YYYY-MM-DD` (with ` HH:MM:SS` when it has a
time of day), a boolean as `true` or `false`, and a formula as the value the spreadsheet saved with it.

### `gizlang/csv`

An RFC 4180 `reader(data: bytes)`:

- Loop with `next()`. Then `count()` and `field(i): Option<Field>` give absolute `start` and
  `end` byte ranges without copies. The ranges exclude the outer quotes. `escaped` marks
  doubled quotes.
- `text(i): string throws CsvError` copies and unescapes when you ask. It rejects invalid UTF-8.
- `number(i): Option<f64>` and `integer(i): Option<i64>` parse whole fields in place
  (`Text.decimalPrefix`). Empty, escaped, missing or invalid numbers give none.
- LF and CRLF end records. Quoted newlines stay.
- Empty input has no records. An empty line has one empty field. A final delimiter adds an
  empty field.
- The reader uses the range table again for each record.
- `error(): Option<CsvError>` keeps the first syntax error and its byte offset. Later reads stop.

`writer()` appends bytes. `field(data)` adds a field and quotes it only when necessary.
`end()` writes CRLF. `data()` returns the bytes. `take()` returns the bytes written since the last take and drops them from the writer, so a long file goes out in pieces.

Before you read or write, `format(delimiter: u64, quote: u64): bool` selects different bytes
that are not CR or LF. The defaults are comma and double quote. An invalid or late
configuration stops the reader or writer. `error()` reports it.

### `gizlang/jinja`

Jinja templates, as Jinja2 renders them. `parse(source, blocks)` reads a template (`blocks`: trim_blocks and
lstrip_blocks, as Hugging Face renders chat templates); `render(template, names, values)` writes it with those
variables. `fromJson` turns a JSON value into a `Value` (an object into a dict that keeps its key order); `str`,
`integer`, `boolean`, `list`, `dict` and `none` make others.

- Statements: `if`/`elif`/`else`, `for` (with unpacking, a filter `if`, `else`, `loop.*` and `break`/`continue`),
  `set` (also of a namespace's attribute, and a block set), `macro`, `raw`, `generation`, and `-`/`+` whitespace
  control.
- Expressions: literals, `[...]`, `{...}`, `( , )`, attributes, items, slices (`xs[::-1]`), calls with keywords,
  `if`/`else`, `and`/`or`/`not`, `in`, comparisons, `~`, arithmetic as Python's.
- Filters: `trim`, `tojson` (Python's `json.dumps` spacing; `indent`), `length`, `default`, `items`, `string`, `safe`,
  `join`, `list`, `first`, `last`, `reverse`, `upper`, `lower`, `capitalize`, `title`, `replace`, `int`, `float`,
  `abs`, `escape`, `map`, `select`, `reject`, `selectattr`, `rejectattr`, `unique`, `sum`, `indent`, `dictsort`,
  `wordcount`.
- Tests: `defined`, `undefined`, `none`, `string`, `number`, `integer`, `float`, `boolean`, `true`, `false`,
  `mapping`, `iterable`, `sequence`, `callable`, `odd`, `even`, `divisibleby`, `eq`, `ne`, `lt`, `gt`, `le`, `ge`,
  `in`, `lower`, `upper`.
- Methods of strings (`strip`, `split`, `startswith`, `endswith`, `replace`, `upper`, `lower`, `find`, `count`, `join`,
  ...) and dicts (`items`, `keys`, `values`, `get`). Globals: `namespace`, `dict`, `range`, `raise_exception` (the
  render throws its message).
- Values print as Python prints them (`True`, `None`, `['a', 1]`). Template inheritance (`extends`, `include`,
  `import`) and autoescape are not supported.

### `gizlang/erasure`

Erasure codes over GF(2^8) (polynomial 0x11D). A `Code` has `data` data pieces and a parity piece for each
coefficient row of `parity`.

- `reedSolomon(data, parities)`: any `data` of the pieces give back the others.
- `lrc(data, groups, globals)`: a locally repairable code. Each group of data pieces has a local parity (their XOR),
  then `globals` global parities follow (Cauchy rows). `lrc(12, 2, 2)` stores 16 pieces for 12 (1.33x), rebuilds one
  lost piece from 6 others and survives any 3 losses.
- `encode(data)` gives the parity pieces. All pieces have one length.
- `sources(want, available)` names the pieces to read to rebuild piece `want`: the rest of its group when they are
  available, else `data` independent pieces. None when too many are lost.
- `rebuild(want, pieces)` rebuilds piece `want` from the pieces given (none where absent).
- The products run 32 bytes a step with nibble table lookups: about 5.5 GiB/s of data for `lrc(12, 2, 2)` on one
  AVX2 or AVX-512 core (`bench/fs/erasure.giz`). Baseline x86-64 has no byte shuffle and is about 20 times slower.

### `gizai/tensor/*`

`gizai/tensor/core` has the Tensor and its CPU operations; `random` (Philox keys), `lazy` (fused chains), `gpu`,
`mma` (matrix-core products) and `reduce` (GPU reductions) are the other modules of the folder.

A `Tensor<T = f32>` holds an n-dimensional array of any element type; `Tensor` alone is `Tensor<f32>`. A tensor's data
is row-major `data` on the host, or a GPU buffer with empty `data` (f32 and its storage types, f64 and i64).

- Any element type (f64, i64, narrow types, bool, `Complex<f64>`, records) has the generic operations: make one with
  `Tensor.of(shape, data)`, `Tensor.full`, `Tensor.zeros` or `Tensor.identity`. A tensor of another type than f32
  may be a view of a buffer: a stride for each axis (`strides()`, in elements) and an `offset()`. `slice`, `stepped`
  (a step, also negative), `at`, `permute`, `transpose` and `broadcastTo` (stride 0) copy nothing, and `reshape`
  copies nothing on contiguous data. A tensor is a value: `set` copies a shared buffer first, so a write never shows
  through another view. `map`, `zipWith`, `+ - * /` (broadcasting as NumPy does), `sum()` and `matmul` read any
  view in place. Each numeric operation takes the least bound it uses: `sum` Semiring, `neg` Ring, `add` and `div` Field.
- `on(gpu)` moves a `Tensor<f64>`, `Tensor<i64>` or `Tensor<i32>` to a GPU in its own type (`DeviceElement`), and
  `host()` back. There `+ - * /`, `maximum`, `minimum`, `neg` and `abs` run as one kernel, and a host operand (a
  scalar, a row) goes to the other operand's GPU in its own type. `sum()` adds in parts of 4096 and `matmul` adds each
  element's products in order, so integer results equal the host's. `Tensor<f64>`'s `sqrt` is correctly rounded on
  both, and its `exp` and `log` on a GPU are within 1 and 2 ulp of the host's. Apple GPUs have no f64: there an f64
  is a pair of f32 (about 48 significant bits).
- `gizai/tensor/linalg` is the linear algebra of `Tensor<f64>` matrices (any view), as numpy.linalg: `cholesky`,
  `choleskySolve`, `eigh` (cyclic Jacobi, eigenvalues descending), `solveSymmetric` (Cholesky, else the
  pseudo-inverse), `pseudoSolve` and `principalComponents`. A product is `matmul` (xᵀx is
  `x.transpose().matmul(x)`). `Sparse.of` assembles a sparse matrix in compressed rows from entries; its `matmul`
  multiplies a vector, and `conjugateGradient` solves its symmetric positive definite systems with the diagonal as the
  preconditioner.
- `gizai/tensor/stats` is the statistics of a tensor of any `T extends Real` (a number with an f64 value: `toF64`),
  as numpy: `mean`, `variance(ddof)`, `quantile(q)` (closest ranks interpolated), `median` and `meanAlong(axis)`. Each
  computes in f64 and gives f64. `gizlang/stats` keeps the forms over a sequence that is not a tensor.
- `Tensor<f32>` keeps its own methods of those names (lanes, FMA tiles, the GPU, the lazy graph), chosen by static
  dispatch, also inside generic code. Its views are contiguous copies, so its kernels always read `data` row-major.

- Make a tensor with `tensor(shape, values)`, `fromData(shape, f32s)`, `full`, `zeros`,
  `ones`, `scalar` or `arange`.
- Examine it with `reshape` (one `-1` is inferred), `transpose` (2-d), `get`, `size` and `rank`.
- Element-wise `add`, `sub`, `mul`, `div` (the operators `+ - * /`, with a tensor or a number on either side),
  `maximum` and `minimum` broadcast as
  NumPy does.
- `neg`, `abs`, `sqrt`, `square`, `exp`, `log`, `tanh`, `sigmoid`, `relu`, `gelu` and `geluErf` take
  one tensor. `exp`, `log` and `tanh` use Cephes polynomials. `gelu` uses the tanh approximation, and `geluErf`
  the erf form (torch's default) with Eigen's f32 erf.
- A host result of these is pending until it is read (`evaluated()` is false): the next one joins its chain, and the
  first read runs it fused: one pass over the output in blocks,
  on every core when it is large, with no intermediate tensors. `lazy(t)` builds a chain by hand.
- `sum(policy)`, `mean` and `max` reduce every element to an `f64`. `Reduction.strict()` adds in `f64` lanes
  (exact for integer data below 2^53). `deterministic()` and `fast()` add in `f32` lanes.
  Each policy splits at fixed offsets, so a sum never depends on the core count.
- `sumTo(shape)` and `maxTo(shape)` reduce the axes that `shape` keeps as 1 (or leaves out in front, as
  broadcasting does): `x.sumTo([b, 1])` sums each row of a (b, n) tensor, `x.maxTo([1, n])` takes each column's
  largest element. A row sum adds as `Reduction.strict()`; other sums add in index order in `f32`. `maxTo`
  ignores NaN: it gives -Infinity where every element is NaN or the axis is empty.
- `softmax` is over the last axis.
- `attention(q, k, v, scale, causal, rate, key)` is scaled dot-product attention over (b, t, d) tensors. It keeps
  no (tq, tk) score matrix: it takes the keys in blocks of 16 with an online softmax, in f32x16 lanes on every core
  or in one GPU kernel, with the same bits in both places. `causal` hides key j from query i when j > i + tk - tq
  (a KV cache has tq < tk). A `rate` above 0 drops weights with the mask that `dropout` draws for them.
  `causalMask(tq, tk)` is that mask as an additive tensor.
- `matmul` multiplies `(..., m, k)` by `(k, n)` with packed 6x32 FMA tiles. From 2^21
  multiply-adds, it runs in row blocks on every core.
- `matmulT(a, transposeA, b, transposeB)` reads either side transposed in place, with no copy.
- Rows and layout: `take` and `addRows`, `slice`, `concat` and `permute`, `batchMatmul`.
- `gizai/netops/*` has the network operations on these tensors, in the same placement and order rules:
  `attention` and `causalMask`, `layerNorm` and its gradient, label `crossEntropyRows` and `crossEntropyGrad`,
  keyed `dropout`, `im2col` and `col2im`, convolution and pooling, `groupNorm`, `argmax`, and the packed, 8-bit
  and INT8-row forms that gizai/parts/dit uses.

GPU placement:

- The same tensor runs on a GPU (`gizhw/gpu`). `t.on(gpu)` moves it. `host()` brings the
  `f32` values back. `gpu()` gives its placement and `dtype()` its storage type.
- `cast(F16)` and `cast(BF16)` round GPU storage to nearest even. Host storage stays F32.
- `lazy(t).eval()` dispatches to the GPU of the tensor and emits one kernel.
- `matmul`, `sum(policy)`, `sumTo`, `maxTo`, `softmax()` and `attention` use the same API in either
  place. They do the CPU operations in the CPU order, so the results are the same bits as
  on the CPU. Zeros from `max` and `min` can have a different sign, as on the CPU between
  -O0 and -O2. F16 and BF16 `matmul` of one type runs on the matrix cores (AMD RDNA 3 and 4 WMMA, NVIDIA
  sm_80+ `mma.sync`): the products are exact in f32, but the sums are the hardware's, so each element is
  within the f32 error bound of its k-term sum and not the CPU's bits.
- Placement is explicit, as in PyTorch: `t.on(gpu)` moves a tensor to the GPU of `gizhw/gpu`'s `open`,
  `t.host()` moves it back, and each operation runs where its operands are.
- Recovery tests pass on the CPU and on the local AMD gfx1151 GPU. A CPU fallback in the GPU
  test does not prove execution on the hardware.

Random tensors come from keys, not from a hidden state:

- `key(seed)` makes a `Key`. `k.split(n)` makes independent keys.
- `uniform(k, shape, low, high)` and `normal(k, shape)` draw with Philox4x32-10. Word i comes
  from the key and i only, so a draw is the same on any core count.

### `gizhw/gpu`

`gizhw/gpu` opens the GPU through its driver library at run time. Nothing is linked at build time.

- `open(): Option<Gpu>` tries AMD first, then NVIDIA.
  - AMD: ROCm `libamdhip64`. Kernels are LLVM IR that `libamd_comgr` compiles in the process.
  - NVIDIA: `libcuda`. Kernels are PTX that the driver compiles.
- `GIZLANG_DEVICE=hip`, `cuda` or `cpu` selects the device. With `gpu`, `hip` or `cuda`, `open` faults when
  no GPU opens.
- `GIZLANG_GPU_SOURCES=FOLDER` writes each kernel's source as it is compiled to `FOLDER/NAME-HASH.ptx`
  (`.ll` on AMD, `.metal` on Apple), its key on the first line, to read with `ptxas -v` or `nvdisasm`. A copy
  edited beside it, `FOLDER/NAME-HASH.edited.ptx`, runs in its place when `GIZLANG_GPU_ALLOW_EDITED=1` is set as well
  (standard error names it): an ablation or a
  change to a kernel is tried without a build. On NVIDIA and AMD, `FOLDER/NAME-HASH.usage` holds the registers a
  thread takes, its local bytes (spills), its threads and workgroup memory, and on NVIDIA the workgroups that fit on
  a unit at once, as the driver loaded it: no toolkit needed. `FOLDER/tune-HASH.txt` holds each choice a tune
  measured. A run that records a profile keeps all of these beside the recording when the variable is unset: `giz
  profile resource SESSION gpu --kernels` reads them.
- A `Gpu` has `kind`, `arch` (`gfx1151`, `sm_120`) and `name`.
- `buffer(count)`, `upload(data)` and `download(buffer)` move `f32` values. When the last
  `Buffer` is dropped, its device memory goes into a pool, by size.
- `bytes(size)`, `uploadBytes` and `downloadBytes` transfer typed storage.
- `kernel(key, name, source)` compiles `source()` the first time that it sees `key`.
- `launch(kernel, blocks, threads, arguments)` queues a launch. `sync()` waits. A driver
  failure is fault R004.
- `compile(key, make)` compiles a `gizhw/kernel` program. `run` passes buffers, then scalars.
- `gizhw/kernel` has the matrix multiply-accumulate of a wave of 32 threads: `mmaLoadA` reads a 16x16 F16 or BF16
  tile of A by rows and `mmaLoadB` one of B by columns from workgroup memory (offsets and strides multiples of 8),
  `mma(a, b, c)` adds a b to an F32 accumulator (`mmaZero`), and `mmaGet(c, r)` is the lane's element r (0 to 7) at
  row `mmaRow(r)` and column `mmaCol(r)`. `llvm(arch)` emits AMD WMMA in the layout of the generation (gfx11
  or gfx12) and `ptx(arch)` emits `mma.sync.m16n8k16`; `hasMma(kind, arch)` tells where.
- `load4(buffer, index, ok)` loads 16 aligned bytes from global memory (zeros where `ok` is false), `sload4` the same
  from workgroup memory, `sstore4` stores them unchanged and `lane(v, j)` is word j. The words are F32 for F32
  memory, else raw I32. An `I32` stored into F16 or BF16 elements keeps its low 16
  bits unchanged, so a copy from a `U16` load converts nothing.
- `asm(text, type, args)` puts inline PTX into the kernel, for an instruction the other ops do not give (NVIDIA only;
  `llvm` and `msl` refuse it). In `text`, `$0` is the result's register, `$1`, `$2` ... the arguments', `$N.j` word j
  of a tile or accumulator, `$sJ` the address of workgroup array J, `$xJ` that of buffer J and `$L` a label prefix of
  the op's own.
- `tune(key, choices, work)` measures equivalent variants after warm-up. It caches the
  fastest one on the opened GPU. Tensor `matmul` uses it for K tile depths 16, 32 and 64
  above 2^20 multiply-adds, keyed by shape, layout and dtype. All variants keep the same FMA order.
- Cache reuse and numerical equality between CPU and GPU pass on AMD gfx1151. A performance
  improvement has not been measured.

### `gizai/tile/*`

GPU kernels as ordinary Gizlang over tiles (blocks of elements). The program says what one block of the output is;
the module chooses threads, layouts, workgroup memory, barriers, bounds masks and matrix cores. Host tensors run on
the CPU's cores, a GPU's tensors on that GPU. [COMPUTE](../internals/compute.md#tile-programs) has the design.

```typescript gizlang
import * as T from "@giz/ai/tensor/core";
import * as Tile from "@giz/ai/tile/ir";
import {kernel} from "@giz/ai/tile/launch";

/** relu(a b): a is [m, k], b is [k, n], c ([m, n]) receives it. */
const PRODUCT_RELU = kernel((p: Tile.Program, args: Vec<f64>): void => {
    const i = p.id(0); const j = p.id(1);
    const A = p.read(0, [128, 32]); const B = p.read(1, [32, 128]);
    const acc = p.fold(p.int(0), A.blocks(1), p.zeros([128, 128]),
        (k: Tile.Index, acc: Tile.Tile): Tile.Tile => acc.add(A.at([i, k]).dot(B.at([k, j]))));
    p.write(2, [128, 128]).put(acc.relu(), [i, j]);
});
export function productRelu(a: T.Tensor, b: T.Tensor, c: T.Tensor, m: i64, n: i64): T.Tensor {
    return PRODUCT_RELU.run([Tile.cdiv(m, 128), Tile.cdiv(n, 128)], [a, b, c])[0];
}
```

- `kernel(body)` makes a kernel value (a module constant); `K.run(grid, tensors, args)` runs `body` once per grid
  point (1 to 3 sizes, axis 0 fastest). `read` and `write` name a tensor by its index in `tensors`; `args` (numbers)
  are what may change the trace, never a captured value. It returns the tensors written, in the order of `write`.
  All tensors of a launch are on the host or on one GPU; `runAt` takes raw GPU arrays.
- `Program`: `id(axis)`, `count(axis)`, `int(n)`, `k(x)`, `zeros(shape)`, `full(shape, x)`, `iota(shape, axis)`,
  `read(index, block)`, `write(index, block)`, `loop(from, to, inits, body)`, `fold(from, to, init, body)`. `kernel(body, schedule)` takes a `Schedule`
  (`warps` 1 to 16, `stages` 1 to 4, 0 to let the compiler choose): how it runs, never what it computes.
- `Tile`: a 1-d or 2-d block whose sizes are powers of two (at most 65536 elements); a 1-d tile is the row [1, C].
  It computes in F32 and keeps the storage type of its values (`dtype`). `add sub mul div maximum minimum` broadcast
  as numpy does; `lt le gt ge eq ne` give masks for `select`, `and`, `or`, `not`; `neg abs exp log sqrt rsqrt
  sigmoid tanh gelu geluErf relu floor sin rint`; `sum(axis)`, `max(axis)`, `min(axis)` keep the axis as size 1; `dot`;
  `transpose`; `to(dtype)` rounds to F32, F16, BF16 or FP8. `k(x)` is a constant in the tile's program.
- `In.at(coords)` (from `read`) loads the block at block coordinates, `window(offsets)` at element offsets; `Out.put` and
  `putWindow` store, with an optional mask of elements to write. Out-of-range elements read 0 and are not written. `blocks(axis)` and `dim(axis)` are `Index`es.
- `Index`: `add sub mul div rem minimum maximum` and `k(n)`; `value()` is the index as a [1, 1] tile.
- `dot` of F16 or BF16 operands of one type runs on matrix cores where `hasMma`; `acc.add(a.dot(b))` accumulates
  there. Other operands use an exact F32 FMA product.
- `TileKernel.tune(grid, tensors, args, schedules)` keeps the fastest schedule per GPU and shape class. `source(grid, storage,
  kind, arch, warps, body)` returns the PTX or AMDGPU LLVM a launch would run, with no GPU.
- The CPU gives a GPU's bits: reductions are the same pairwise tree, and an F32 `dot` the same FMA chain in k order
  (matrix-core products excepted).

### `gizai/grad` and `gizai/nn`

`gizai/grad` calculates derivatives. A `Graph` records each operation on its `Var` values as
it runs:

- `input`, and `constant` for data that does not need a gradient.
- The element-wise operations, `matmul`, `transpose`, `reshape`, `sum`, `mean`, `sumTo` and `maxTo` (ties share the
  gradient evenly, as `torch.amax`). `logSoftmax` and `softmaxCrossEntropy` (soft targets) are made of these, so
  they run on the GPU and have both modes.
- Network operations: embedding, layer norm, GELU (both forms), attention, label cross-entropy, layout, batch
  matmul, keyed dropout, convolution and pools. The network rules use `custom` and support
  reverse mode.
- `g.autocast(F16)` or `g.autocast(BF16)` runs the matrix products (`matmul`, batch matmul, convolution, in
  both modes) on GPU operands in that type, on the matrix cores, as `torch.autocast`. Every other operation and
  every gradient stays F32. On the CPU it changes nothing.
- `g.backward(loss)` gives every gradient in one reverse walk (`grads.of(v)`). Broadcast
  gradients are added back.
- `g.tangent(inputs, directions, output)` gives the derivative along a direction in one
  forward walk.
- `g.custom(inputs, value, backward)` adds an operation with its own gradient.
- `g.checkpoint(inputs, f)` keeps only the result of `f`, and runs `f` again for its gradient.

`gizai/nn` trains with `gizai/grad`:

- `linearInit` (the starting values of PyTorch) and `linear`, `mse`, `oneHot` and `accuracy`. Label
  cross-entropy is `Graph.crossEntropy`.
- `inputs` and `gradients` move between parameter lists and a `Graph`.
- `adam(rate)`, `adamW(rate, decay)` and `muon(rate)`. Their `step(params, grads)` updates in fused passes.
- `learner(run, matrices, rates, gpu, group)` steps any model: Muon for the hidden matrices, AdamW for the rest,
  gradient accumulation, and data parallel ranks of `gizai/dist`. `Learner.descend(g, params, loss)` takes one step.
- A `Run` holds the parameters, the optimizer state and the step. `Run.encode()` and `run(data)` write and read it
  as one safetensors file, so a run goes on from it.
- Decoder-only GPT (GPT-2's shape): `gptInit`, `gpt` and greedy `generate`. The model uses pre-norm causal
  multi-head attention, learned positions and a 4x GELU MLP. A random key passed to `gpt` enables the configured
  dropout. Its `stream` and `cells` hooks see each layer's stream and MLP activations, and the layer goes on with
  what they give back. `generate` returns only the new tokens.
- Safetensors files are `gizai/tensor/core`'s (`toSafetensors`, `fromSafetensors`). The BERT encoder and
  sentence-transformers pooling are `gizai/llm/encoders` (`bert`, `encoderOf`, `Encoder.embed`). Language models
  of any size train with `gizai/llm/learn` ([Training](../guides/training.md)).

### `gizai/tokenizer`

- `parse(json)` reads a HuggingFace `tokenizer.json` with a WordPiece model, the BERT normalizer and pre-tokenizer,
  a template, BERT or RoBERTa post-processor, added tokens and the truncation length. Another model type is an
  error.
- `Tokenizer.encode(text, limit)` gives the ids and the type ids. A `limit` of 0 uses the truncation of the file.
  The special tokens of the template stay when the text is cut.
- GizDB provides text chunking through `pgml.chunk` with `character`, `recursive_character`, `python`, `markdown` or
  `latex` splitters (defaults: size 4000, overlap 200). See [SQL ML](../internals/sql-ml.md).

### `gizlang/terminal`

- The one owner of a terminal's bytes. `capsOf(fd)` reads what the terminal can do from the environment: its colours
  (none, 16, 256 or true colour; `NO_COLOR` and `TERM=dumb` turn them off), UTF-8, and how it shows pictures (kitty's
  graphics, Sixel or half blocks; `GIZLANG_IMAGES` names one).
- Lines that stay: `paint(text, code, on)` styles text with SGR, `colored(fd)` says whether to, `clipped(text, cells,
  utf)` cuts text to a width around an ellipsis, `columns(fd)` is the terminal's width, `ERASE_LINE` clears a line drawn
  in place. `picture(bitmap, fd)` is a picture as lines under the output (`giz ai image` shows what it made so).
- `LineEditor` reads the line a person types after a label: on a terminal it edits in place (graphemes, words,
  history, bracketed paste, Alt+Enter for a new line); from a pipe it reads plain lines. The REPL, `giz debug` and the
  verbs of `giz ai` read their input with it.
- A whole screen: `Keys` decodes input (legacy and kitty key reports, bracketed paste, SGR mouse, focus), `listen`
  reads it and the resizes on threads of their own, and `Screen.present(cells)` sends the cells of a
  `gizlang/graphics` `Cells` that changed since the last frame, in one synchronized update, with pictures as the
  terminal draws them. A program draws a screen as a GizApp app: `gizapp/tui` lays its GHTML pages out on the
  cell grid (`gridFonts`, `@media (grid)`) and replays the scene on cells (`Scene.replayCells`).

### `gizlang/progress`

- The one way a program says what long work is doing: a download, a conversion, a build, a wait. `begin(label, total,
  unit)` gives a `Work`; `advance(done)` says how far it is, and `done(text)` or `failed(text)` ends it with the line that
  stays. `say(line)` is a line of no work.
- The events go to the sink of the World. With none set, it is `terminal`: on a terminal one line that redraws in place
  (a spinner, a bar, the amount, the rate, the time left), drawn by a thread of its own so that it moves while the
  World computes, with the oldest work first and the newest step after it; in a log (a file, a pipe, `TERM=dumb` or `GIZLANG_PROGRESS=plain`) one line when a work begins and one
  when it ends. Its colours and widths are `gizlang/terminal`'s. The line fits the width of the terminal: the numbers stay, the bar gets
  shorter, then the middle of the label gives way.
- `to(sink)` sends the events of a World elsewhere: an app gives each to its page (`format(e)` is the event as one
  line). The models of an app (`gizdesk/studio`) send them to the conversation that waits, as "status" pieces.
- `System.printError` and the lines of the runtime erase a line that redraws before they write, so a diagnostic never
  mixes with it.

### `gizlang/hub`

- `hub(path, download)` is a folder of Hugging Face Hub repositories at `REPO/FILE`. `folder()` is the shared
  folder (`$GIZLANG_MODELS`, else `~/.local/share/gizlang/models`).
- `Hub.file(repo, file)` reads a file. When the folder does not have it and `download` is true, it is downloaded once
  from huggingface.co (with `$HF_TOKEN`). A download of more than 10 MB is a work of `gizlang/progress`,
  and one that stops keeps its part (`FILE.part`): the next download asks only for the rest.

### `gizlang/openai`

- `modelApi()` is the client of a model API: `$AI_URL` (OpenRouter when it is unset), `$AI_API_KEY`, `$AI_MODEL` and
  `$AI_API`, its wire. A `Wire` is `chat` (chat completions), `responses` (OpenAI's Responses API), `anthropic`
  (Anthropic's Messages API) or `gemini` (Gemini's streamGenerateContent). An API's address includes its version.
- One request form, OpenAI's chat completions with OpenRouter's `reasoning` and `reasoning_details`, goes out on each
  wire: `encode(wire, upstream, ask, asked)` is the request (its path, its wire's auth header, its body), and
  `decoder(wire, model)` reads the wire's stream back as events of the chat form. A tool round sends the model's
  reasoning back as `reasoning_details` (`reasoning.text` with Anthropic's signature, `reasoning.encrypted` for OpenAI's
  encrypted reasoning and Gemini's thought signatures). A request that marks no part for Anthropic's prompt cache has
  its last system block marked.
- `stream(api, model, effort, messages, tools, answer, options)` starts a streamed completion as an `Answer`; `next`
  reads its events as `Chunk`s (text, reasoning, tool call fragments, usage, the cost in nano-USD). `pieces` and
  `complete` give the text. `send(pool, base, post, headers)` posts any `Post`; an answer other than 200 is its `Refusal`.
- `Message` is one message of a chat (role, content, an assistant's reasoning and tool calls, a tool's call id, a
  user's pictures). `Call` is a tool call and `Sampling` the request's sampling options. `gizai/llm/*`, `gizai/agent`,
  GizDesk's accounts and the OpenAI server of `gizai/serve` use these types, and GizStack's AI Gateway the wires.

### `gizlang/signin`

- The Giz sign-in that `giz auth login` saves: `credentials(base, rejected)` gives a bearer token,
  `gizstackApi(pool)` GizStack's AI Gateway with the account's token (`GIZSTACK_TOKEN` or `GIZ_TOKEN` first), and
  `signedIn()` whether there is one. `deviceStart(base)` and `deviceFinish(base, device)` sign in with a code the
  person enters on any device, as `giz auth login --device` does.
- giz.ai's tools, its one client: `account()` is the saved sign-in's bearer, `tool(pool, auth, name, input)` what
  the tool `name` (model.list, model.get) answers, and `run(pool, auth, model, input, alive)` a model's result
  (model.run, then job.get until the job ends; cancelled when `alive()` turns false). `gizai(...)` is any other
  request with the bearer, such as an upload.

### `gizlang/providers`

- The kinds of model provider a program attaches, as one list: `kinds()` and `kind(id)` give each `Kind` (its id,
  the wire and address of its API, and how one signs in: a key, a subscription sign-in, the Giz account or an
  address). `models(api)` lists the models an API offers as its wire lists them (OpenAI, Anthropic, Gemini).

### `gizlang/mail`

- One mailer is one URL: `smtp://USER:PASS@HOST[:587]?from=ADDR` (STARTTLS, required except to a local host),
  `smtps://USER:PASS@HOST[:465]?from=ADDR`, `ses://ACCESS:SECRET@REGION?from=ADDR[&configuration=SET]` (Amazon SES
  API v2, SigV4) or `resend://KEY@resend?from=ADDR`. Credentials are percent-encoded; `from` may be `Name <addr>`.
- `mailer(url)` checks and parses it (`NOT_CONFIGURED` is what a program says when it has none). Its SES requests are
  signed by `gizlang/crypto`'s `sigV4Key`/`sigV4Sign`, the one SigV4 that `gizfs/s3` also uses.
- `send(mailer, message)` delivers a `Message { to, subject, text, html, key }` and gives the provider's message
  id. `message(to, subject, text)` is plain text; `key` makes a retry the same message where the provider supports it
  (Resend's idempotency key).
- `sendWith(mailer, now, message, transport)` sends with an HTTP mailer through a stand-in transport, for tests.
- An address that could carry another header (CR, LF, `,`, `<`) is refused before anything is sent.

### `gizlang/dbus`

- The D-Bus wire protocol, little-endian: `Value`s made by `byte`, `boolean`, `int16`…`uint64`, `double`, `text`,
  `objectPath`, `typeSignature`, `array(element, items)`, `byteArray(data)`, `struct`, `variant` and `dict`; a byte
  array (`ay`) keeps its bytes whole in `data`. `marshal` and `unmarshalAll(data, at, signature)` align from the
  message's start; `lookup(dict, key)` reads an `a{sv}`.
- `call`, `signal`, `reply` and `error` make a `Message`; `encode(message, serial)` and `decode(data)` are its bytes.
- `connect(address)` opens a `unix:path=` bus address, authenticates with EXTERNAL and says Hello (`bus.name` is
  the unique name). `bus.request(call)` waits for the call's return and throws an error reply as `NAME: TEXT`;
  `bus.next()` is the next call or signal to serve; `bus.own(name)` owns a well-known name; `bus.listen(rule)` adds a
  match rule; `bus.send(message)` sends without waiting.

### `gizai/onnx/*`

- `encode(model, version)` is the ONNX file (IR 8, opset 17, ai.onnx.ml 3) of a `gizai/ml/*` model: linear models,
  summed or averaged tree ensembles, PCA and k-means. Other estimators are an error.
- `decode(data)` is the model of an ONNX file with one ai.onnx.ml LinearRegressor, LinearClassifier,
  TreeEnsembleRegressor or TreeEnsembleClassifier. Its tree tests give the branch that ONNX Runtime gives after it
  rounds the input to f32.
- `portsOf(model)` gives the graph's inputs and outputs (`Port`: name, element type, dimensions; -1 is the row count).

### `gizlang/compress`

- DEFLATE, `gzip(data)`, IEEE `crc32(data)` and Castagnoli `crc32c(data)`. The checksums use the CPU's CRC or
  carry-less multiply instructions when it has them, chosen at run time.
- `newCrc32c()` supports `update(bytes)` and `digest()`, without assembly of input chunks.
- CRC-32C and the CRC-32 of gzip are different checksums.
- `newDeflater(framing, level)` is the streaming encoder: `write(input)`, `flush(kind)` with `NO_FLUSH`,
  `SYNC_FLUSH` (ends on the empty stored block `00 00 ff ff`), `FULL_FLUSH` or `FINISH`, then `read()` takes the
  output made so far. `setLevel` applies from the next block. It pairs with `inflater(framing)`.
- `newBrotliEncoder()` and `newBrotliDecoder()` stream Brotli (RFC 7932), written in Gizlang. The encoder's
  `write(input, op)` takes `BROTLI_PROCESS`, `BROTLI_FLUSH` or `BROTLI_FINISH`, and `read()` gives the output. It finds
  repeats in a hash chain over the window (deeper at a higher quality) and writes one prefix code for each alphabet in a
  meta-block. The decoder reads the whole format, the static dictionary and context modeling included. Its
  `write(input)` fails with libbrotli's error name (`errorCode()` is the code), and `done()` says the stream ended.
  `setParameter(param, value)` takes the BROTLI_PARAM_* and BROTLI_DECODER_PARAM_* numbers; the encoder uses the
  quality and the window, and takes the others with no effect.
- DEFLATE uses a 32 KB hash-chain window. Inputs below 512 bytes use greedy matching.
  Larger inputs use lazy matching. The chain limit is 4 below 512 bytes, 16 below 16384
  bytes, and 32 otherwise. It writes one block in dynamic or fixed Huffman codes, the
  shorter of the two.
- `adler32(data)` and `xxh64(data, seed)` give the checksums of zlib and zstd. `newXxh64(seed)`
  supports `update(data, from, to)` and `digest()`.

Decoders. Two streaming decoders read DEFLATE (RFC 1951, 1950 and 1952) and zstd (RFC 8878).

- `newInflater(framing, limit)` reads `RAW`, `ZLIB` or `GZIP` input. `newZstdDecoder(limit,
  windowLimit)` reads zstd frames. Give `ZSTD_WINDOW_LIMIT` (128 MiB) as the window limit to
  read all frames that the zstd tool writes, `--long=27` included.
- Push API: `zstdDecoder()` and `inflater(framing)` make decoders with no output limit. Give
  each piece of input to `feed(bytes)`, and call `finish()` after the last piece. Each call
  gives `bytes`, or throws `string`: the output that is ready, or the error message with its
  input offset. `finish()` returns an error if the stream or frame did not end.
- Pull API: put input in with `write(bytes)`. Call `close()` after the last input. `read()`
  gives the next output, at most 256 KiB (inflate) or 1 MiB (zstd). It gives 0 bytes when the
  decoder needs more input, or a `DecodeError`. Stop when `done()` is true. Use this API to
  keep the output in memory small: `feed` returns all the output of its input at once.
- `inflate(data, framing, limit)`, `gunzip(data, limit)`, `unzstd(data, limit)` and
  `unzstdWith(data, dictionary, limit)` decode all of the data in one call.
- `lz4(data)` gives one LZ4 block (the block format, no frame) and `unlz4(block, limit)` decodes one. The
  encoder is fast, not small (about 300 MB/s on text, more on data that does not compress); decode is about
  700 MB/s.
- `limit` is the maximum number of output bytes. More output is the error `TOO_LARGE`. A zstd
  frame with a window larger than `windowLimit` is also `TOO_LARGE`.
- Errors have a `code`, the input `offset` and a `message`. The codes are `CORRUPT`,
  `TRUNCATED`, `TOO_LARGE`, `CHECKSUM`, `UNSUPPORTED` and `NEEDS_DICTIONARY`. Bad input gives
  an error, not a fault.
- gzip reads all members of a file. Bytes after the last member are `CORRUPT`. Raw and zlib
  input stops at the end of the stream and does not read more bytes.
- zstd reads raw, RLE and compressed blocks, Huffman and FSE tables, repeat offsets, content
  checksums, skippable frames and the frames that follow. `useDictionary(dictionary)` sets a
  raw-content or formatted dictionary (`zstd --train`) before the first `write`. The
  decoders refuse the inputs that zstd 1.5.7 refuses in tests/golden-decompression-errors.
- Memory: inflate keeps a buffer of 288 KiB. zstd keeps the frame window plus as much again
  (at least 1 MiB, and not more than the content size of the frame). Streamed from a file,
  the 212 MB Silesia corpus decodes in 5 MiB (gzip -6), 22 MiB (zstd -19) and
  208 MiB (zstd --ultra -22 --long=27, a 128 MiB window).
- tests/sdk/compress/decode/ decodes the zstd golden files and reference streams whole and in
  pieces of 1, 7 and 4096 bytes, decodes 400 MiB in flat memory, and decodes mutated streams
  (a fuzz loop). All 12 Silesia files and the 4 zstd golden-compression files agree byte for
  byte after gzip -1, -6 and -9, and zstd --fast=5, -1, -3, -9, -19, -3 --no-check and
  --ultra -22 --long=27 (160 streams).

Decode speed of the 212 MB Silesia corpus (`bench/sdk/compress/run.giz 7 FILE...`, 2026-10-13, a
shared 16-CPU host). The reference is zstd 1.5.7, and zlib 1.3.2 in `zstd --format=gzip`.
Values are MB/s of output, the median of 7 alternating rounds, with the range.

| Input | gizlang/compress | Reference | Ratio |
| --- | --- | --- | --- |
| zstd -3 | 585 (570–609) | 1442 (1367–1536) | 41% |
| zstd -19 | 496 (421–533) | 1121 (726–1254) | 44% |
| zstd --ultra -22 --long=27 | 353 (274–399) | 851 (578–946) | 41% |
| gzip -6 | 327 (296–344) | 410 (322–433) | 80% |

Zip archives:

- `newZipWriter()` writes an archive in order: `file(name, modified, data, deflated)` for a whole entry, or `entry`
  and `data` for one that streams (stored); `finish()` writes the central directory. ZIP64 comes in where it is needed.
- `zipEntries(size, read, most)` lists the entries of an archive of `size` bytes, ZIP64 included. `read(at, count)`
  gives bytes of the archive, so only the end records and the central directory are read. `unzipEntry(entry, read,
  limit)` gives one entry's bytes and checks its CRC. Encrypted entries and methods other than stored and deflated
  are `UNSUPPORTED`.

### `gizlang/image`

- `Image` is `width`, `height`, `channels` (3 is RGB, 4 is RGBA) and `pixels`, rows top to bottom.
- `format(data)` is `"jpeg"`, `"png"` or `""`.
- `decode(data, least)` reads a JPEG (baseline or progressive, gray or YCbCr, 8 bits) or a PNG (every color type,
  depth and Adam7). It decodes at the smallest scale (1/2^k) whose longer side is at least `least`, and turns a JPEG
  upright by its EXIF orientation. A JPEG runs the inverse DCT on the low n × n coefficients of each block only. At
  1/8, a progressive JPEG reads only its DC scans. A PNG streams through inflate into power-of-two boxes, so a
  full-size picture is never in memory. A file that is cut short decodes as far as it goes.
- `fit(image, side)` scales down by area averaging, with the colors weighted by alpha.
- `jpeg(image, quality)` writes a baseline JPEG (Annex K tables, color at full resolution). `png(image)` writes an
  8-bit PNG with Paeth-filtered rows.
- A 12-megapixel JPEG becomes a 480-pixel thumbnail in about 130 ms (-O0). A progressive one takes about 33 ms.

### `gizlang/pdf`

- `text(data, most)` is the text of a PDF file, at most `most` bytes: its pages in order, an empty line between two
  pages. A line ends where the text moves to another line; a space comes where the text jumps right (by the font's
  glyph widths).
- It finds objects by scanning the file, so a broken cross-reference table does not matter. It reads object streams,
  FlateDecode, ASCIIHexDecode and ASCII85Decode streams, form XObjects, ToUnicode CMaps (one- and two-byte codes) and
  WinAnsi with Differences.
- An encrypted file is an error. A scanned page (a picture of text) has no text.
- `report(title, head, right)` writes a table as a PDF: landscape A4 pages of 8 pt Helvetica rows, striped, under a bold
  head row that each page repeats, with the title on the first page and a page number on each. `right` aligns the
  numeric columns right. The first 200 rows set the column widths. `row(cells)` adds a row, `take()` hands out the
  pages written so far, and `finish()` gives the rest of the file. Text outside Windows-1252 shows as `?`, since the
  standard fonts hold no other glyphs.
- A 210 KB design paper reads in about 20 ms (-O0). Its words are 99% of those of pdftotext (poppler).

### `gizlang/http`

HTTP/1.1 and HTTP/2 over any `Stream`. HTTPS is the same code over a stream that `gizlang/tls` secures.

- `serve(listener, handler)` gives the handler a complete `Request`. The handler returns
  a `Response` or a value with `plan(): ReplyPlan`. A plan selects a buffered response or
  a progressive response through a borrowed `Exchange`.
  Connections wait in a `Ready` set. Handlers run in worker tasks: `WORKERS` at the start,
  plus one more when none is idle, to a maximum of `MOST_WORKERS`.
- It supports keep-alive, pipelining (answered in one write) and chunked bodies. It limits
  heads to `MOST_HEAD` and buffered bodies to `MOST_BODY`. It refuses both framings at
  the same time, and heads that are not UTF-8.
- A handler fault ends only its connection. A connection that is idle for `IDLE_MS` is closed.
- `fetch(system, host, port, request)` and `exchange(stream, host, request)` send one plain-HTTP
  request on a new connection, with `connection: close`. `Tls.fetch(system, origin, request)` sends it
  over TLS when the origin is https, else through this `fetch`.
- `url(text)` reads an absolute http or https URL into a `Url` (secure, host, port, target).
  `Url.resolve(location)` reads a redirect against it; `Url.text()` writes it out.
- A `Pool` keeps HTTP/1.1 client connections alive and reuses them for each origin (scheme,
  host and port). `pool(system, options)` dials plain HTTP. `Tls.pool(system, options)` and
  `Tls.poolTrusting(system, options, authority)` also dial HTTPS. A reused HTTPS connection
  keeps its TLS session, thus it does no new handshake. With `options.h2` (off in `poolDefaults()`), a
  `gizlang/tls` pool offers HTTP/2 in the TLS handshake (ALPN): an https origin that chooses it gets all its
  requests as calls on one connection, and the responses read as on HTTP/1.1. The task that makes such a pool
  owns its HTTP/2 connections.
- `pool.open(origin, request)` and `pool.fetch(origin, request)` send a request on an idle
  connection of the origin, or on a new one. When the body of the response is read to its
  end, the connection goes back to the pool. `pool.dispose()` closes the idle connections and
  refuses new requests. `Url.origin()` gives the origin of a URL.
  `origin.authority()` is its Host field: the host (an IPv6 literal in brackets) and `:port`
  unless the port is the default of the scheme. Every client request sends it.
- `PoolOptions(perOrigin, total, idleMs)` sets the maximum number of idle connections for one
  origin and for all origins, and the time that a connection is kept idle.
  `poolDefaults()` is 64, 64 and 30 s. The pool closes an expired connection when it is next used.
- The pool closes a connection, and does not keep it, after an error, after `close` of a body
  that is not fully read, when the request or the response has `connection: close`, after an
  HTTP/1.0 response without `keep-alive`, and after a response body without a framing. A
  connection with more bytes after the body is also closed.
- A server can close an idle connection (a stale connection). If a reused connection ends
  before any byte of the response, the pool sends an idempotent request (GET, HEAD, OPTIONS,
  TRACE, PUT, DELETE) one more time on a new connection. It does not send other requests again.
- A pool belongs to the thread that made it. The tasks of that thread can share it.
- `serveReady(set, handler)` serves the connections that another task puts in a set.
  `Tls.serve(listener, credentials, handler)` serves HTTPS in this way. The handshake of each
  connection runs in its first read.
- To select streamed request bodies, use `serveStreamed(listener, handler, onHead)`
  (`serveReadyStreamed`, `Tls.serveStreamed` for the other two). The hook receives a `Request` with an
  empty body. Return `undefined` to use the complete-request handler. Return
  `render` to handle the request through a borrowed `Exchange`. The loop
  does not collect its body before it calls `render`.
- In that exchange, `next()` reads one body piece. `whole()` reads at most `MOST_BODY`
  bytes. `acceptBody()` sends `100 Continue` after admission. Use `respond`, `write`,
  and `finish`, or `send(response)`, to finish the response. The connection loop retains
  at most `MOST_HEAD` plus one 16 KiB read piece for a streamed request.
- After a streamed exchange, the connection stays open only if the handler reads the
  body to its end and finishes the response. An unread body closes the connection after
  the response. HTTP/1.0 and `Connection: close` also close it.
- A connection that starts with the HTTP/2 preface is served as HTTP/2 (RFC 9113): h2 that TLS
  chooses by ALPN, or h2c with prior knowledge. The same handler, hook and `Exchange` serve each
  stream in a task of its own. Replies keep the peer's flow-control windows and frame size. HPACK
  reads Huffman strings and the dynamic table (4,096 bytes); replies use no Huffman coding and no
  dynamic table. A connection has at most `H2_STREAMS` (100) open streams. There is no server push.
  `tests/sdk/http/h2/run.giz` checks the RFC 7541 C.4 requests, a body, flow control and PING.
- `gizlang/http3` serves HTTP/3 (RFC 9114) over `gizlang/quic`, the QUIC of Gizlang, with the same handler and reply plans as HTTP/2;
  see [HTTP/3](../internals/system.md#http3).
- `webSocket(request, protocol, session)` answers a WebSocket opening (RFC 6455) on HTTP/1.1 with
  101 and runs `session(socket)`; any other request gets 426. `openWebSocket(stream, host,
  path, headers)` opens one as a client. `socket.receive()` gives the next `Message` (text or
  data, fragments joined, at most `MOST_MESSAGE` bytes) and answers ping; `send`, `sendBytes`,
  `ping` and `close(code, reason)` write. A frame that breaks the protocol closes with 1002, bad
  UTF-8 text with 1007, a message too large with 1009. GizApp refuses a cross-site opening.
- `bytes.isUtf8(start, end)` tells whether a range is valid UTF-8, so `string()` of it changes nothing.
- `httpDate` writes an HTTP date. `parseHttpDate(value, nowMs)` reads it, including obsolete forms.

#### HTTP protocol policy

`gizlang/http` does what a web server does, as functions that a handler calls. Thus a site is
one typed handler, not a configuration file.

| Function | Meaning |
| --- | --- |
| `file(dir, request, path)` | Serves static files, as the nginx `root` does: index, directory redirect, media types, ETag and Last-Modified revalidation, one byte range. |
| `proxy(pool, upstream, request)` | Forwards, as `proxy_pass` with upstream `keepalive` does: on a kept connection of the `Pool` to the `Origin`. It drops hop-by-hop headers and sends the authority of the upstream as Host. A failure is 502. |
| `under(path, prefix)` | Routes by whole path segments. |
| `compressed(request, response)` | Compresses a response with gzip, as the nginx `gzip on` does. |
| `setCookie(name, value, maxAge, secure): string throws string` | Makes a cookie with `Path=/`, `HttpOnly` and `SameSite=Lax`. `maxAge` is `Option<i64>` in seconds. `none` makes a session cookie. Zero clears the value and adds `Max-Age=0`. `secure` adds `Secure`. Rejects negative ages, invalid RFC 6265 token names and values outside unquoted cookie-octets. |
| `setCookieAt(path, name, value, maxAge, secure): string throws string` | The same cookie for the pages under `path` (an absolute path without `;`); `setCookie` is it at `/`. |
| `decodeForm`, `query` | Decode forms and query parameters. See [Form decoding](#form-decoding). |
| `text(status, body)`, `json(status, body)`, `html(status, body)` | A plain text, JSON or HTML answer that no cache keeps (`no-store`). |
| `bearer(request)` | The token of `Authorization: Bearer`, or `""`. |
| `mediaType(request)` | The content's `type/subtype` in lower case, without parameters. |
| `toHttps(request, port, host)` | The 308 from plain HTTP to the same address over HTTPS. |
| `redirect`, `withHeader`, `pathOf`, `search`, `hostOf`, `encode`, `decode`, `httpDate`, `mimeType`, `logLine` | Other server tasks. |

##### Form decoding

`decodeForm(encoded): Params throws HttpError` reads `application/x-www-form-urlencoded`
text. It splits at `&` and at the first `=` in each field. A field without `=` has an empty
value. It skips empty parts. It changes `+` to a space and decodes percent escapes one time.
It keeps all names and values in input order, including duplicates and empty names.
`Params.get(name)` returns the first value. `Params.text()` writes the reverse: each name and value
percent-encoded, joined by `&`. `withQuery(path, params)` adds them to the query of a path, before its fragment.

| Limit | Value | Counts |
| --- | --- | --- |
| `MAX_FORM_FIELDS` | 1,024 | Nonempty parts, including duplicate names. |
| `MAX_FORM_BYTES` | 1,048,576 | Input bytes before decoding, including separators and escapes. |

The decoder returns `HttpError` with status 400 and code 0 for a malformed percent escape,
invalid decoded UTF-8 in a name or value, or input above a limit. It returns no partial result.

`query(request): Params throws HttpError` uses `decodeForm` on the text after `?`. A request
without `?` gives empty `Params`. Decode the query one time for each request.

Routing:

- Declare `Route<T>(method, pattern, target)` values. Compile them one time with
  `router(declarations): Router<T> throws string`.
- `routes.resolve(request)` returns a typed target and `Params`, or an HTTP error response.
  `Params` holds `{name}` segments and a final `*rest`, decoded one time (`get`, `integer`).
- The specificity of literal, capture and rest segments does not depend on the order of
  declaration. Startup rejects ambiguous bindings and invalid patterns.
- An explicit HEAD route comes before GET. Known paths return 405 with a complete `Allow`.
  Unknown paths return 404.
- `routes.href(declaration, params)` makes escaped URLs from the same registered
  declaration. It rejects missing or extra captures.
- A pattern literal does not give `Params` compile-time types. A typed route does: `Server.path<P>(method, pattern)` takes the record P of its parameters (the pattern names must be its fields), `Server.typed(path, handler)` gives the handler a P, and `Server.link(path, p)` makes the URL from a P, so a misspelled parameter is a compile error.

Middleware is a generic function of the request and the next handler, nested from the
outermost. `gzip(request, next)` is one example. Thus routes and layers stay ordinary typed calls.

The design of the web stack is in [the web internals](../internals/app.md).

### `gizlang/sql/postgres`

PostgreSQL protocol v3 over a `System` `Stream`.

- `connect(system, options)` (host, port, user, password, database) authenticates with
  trust, cleartext, MD5 or SCRAM-SHA-256 (SASLprep, with verification of the server signature).
- `query(sql, params)` uses the unnamed extended protocol with text `Option<string>`
  parameters (`none` is NULL). It returns `Rows` with `columns`, `rows` of text options,
  `command` and `affected`.
- `exec(sql)` runs a script of many statements and returns each result.
- Both give their value and throw `PgError`. `PgError` has `sqlstate`, `message`, `detail`, an
  optional `position` and the transport `code`.
- Notices are ignored. Server errors are drained through ReadyForQuery, so the connection
  can be used again.
- `connection.transaction(work, failure)` commits when the work returns, or rolls back when it throws.
  Use that connection only for that work. The work gives `T` and throws `E`. Its error reaches
  the caller unchanged. `failure` converts the `PgError` of BEGIN or COMMIT to `E`.
- `close()` ends the connection.
- `pool(options, size)` opens `size` connections that tasks share. `pool.with(work, failure)`
  lends one connection to work that gives `T` and throws `E`. `failure` converts the `PgError` of
  a failed loan to `E`. It waits while all connections are lent. When the work leaves a
  connection closed, busy or in a transaction, the next loan opens it again.
  `pool.dispose()` waits for the connections and closes them.
- Decode numbers with `parseI64` and `parseF64` of `gizlang/text`, and PostgreSQL `t`/`f`
  with `boolean(value)`.
- There is no ORM.

### `gizlang/sql/sqlite`

The same shape as `gizlang/sql/postgres`, over the system SQLite library. The program does not link it: the first call
loads `libsqlite3.so.0`, `libsqlite3.dylib` or `winsqlite3.dll`, and faults R015 when the system has none.

- `open(path)` creates the database when it is missing. Use `":memory:"` for a database in
  memory. It returns a `Database`.
- `query(sql, params)` runs one statement with `?1`-style text parameters. It returns `Rows`
  of text options with `columns` and `affected`.
- `exec(script)`, `transaction(work, failure)` and `close()`. `failure` converts the
  `SqliteError` of BEGIN or COMMIT to the error type of the work, as in `gizlang/sql/postgres`.
- A database keeps its first 64 statements prepared and uses them again by SQL text.
- Errors are `SqliteError`, with the extended `code` and the `message` of SQLite.
- Blob columns are refused. Calls block the thread of the task.

### `gizlang/collections`

Every program has `gizlang/core`, `gizlang/collections` and `gizlang/text` without an import: their
receiver functions are methods of their receiver (`v.filter(f)`), as TypeScript's built-ins are. A
callback parameter is bounded by its function type (`F extends (value: T) => bool`), so an arrow
function needs no annotation and the call is direct.

| Method | Meaning |
| --- | --- |
| `v.filter(f)`, `v.some(f)`, `v.every(f)`, `v.count(f)` | Filter, tests and count. |
| `v.find(f)`, `v.findIndex(f)` | The first match as `Option<T>`, or its index (-1 for none). |
| `v.includes(x)`, `v.indexOf(x)`, `v.at(i)` | Search by `===`, and the item at `i` (negative from the end) as an `Option`. |
| `v.reduce(f, initial)`, `v.sumBy(f)` | A fold, and the checked `i64` sum of a projection. |
| `v.concat(w)` | `v` then `w`. |
| `v.toSorted(before)` | A stable sort. `before(a, b)` puts `a` first: `items.toSorted((a, b) => a.sku < b.sku)`. |
| `v.sort(before)` | Sorts a `let` Vec in place. It is a natural merge sort: n log n, one buffer, and existing runs stay. Sorted or reversed input takes linear time. |

`Map<K, V>` and `Set<K>` keep insertion order. Keys are scalars, strings, bytes, or records
with `hash` (interface `Key`).

- `const m = new Map<string, i64>(); m.set("a", 1);` (`new X(...)` calls `newX(...)`; `new ns.X(...)` calls `ns.newX(...)`).
- `m.get(k)` (an `Option`), `m.has(k)`, `m.delete(k)`, `m.size`, `m.keys()`, `m.values()`.
- `m.merge(k, v, combine)` sets `v` for a new key, else `combine(old, v)`, in one lookup:
  `counts.merge(word, 1, (a, b) => a + b)`.
- `const s = new Set<string>(); s.add(k);`, with `has`, `delete`, `size` and `values`.

#### Hash tries

`HashTrie` maps 64-bit hashes to `i64` locations in a persistent trie of 32-way nodes; `new HashTrie()` makes an empty one.

- `put(hash, loc)` gives the old location as an `Option`; `get(hash)`, `remove(hash)`, and `count`.
- `entries()` and `ceiling(hash)` walk the hashes in ascending order.
- `relocate(moved)` gives each entry the location `moved(loc)` in one walk and returns the hashes it gave -1, whose
  entries stay for the caller to remove. `moved` must not change the trie.

#### Page directories

`PageDirectory<T>` stores indexed immutable versions behind a persistent 32-way radix directory:

```typescript gizlang
import {newPageDirectory} from "gizlang/collections";

function main(): void {
    let pages = newPageDirectory<Vec<i64>>();
    pages.append([1])!;
    console.log(`${pages.count()}`);
}
```

- Use `count()`, `capacity()`, `get(index): Option<T>`, `set(index, value): bool`,
  `append(value): i64 throws string` and `pop(): Option<T>`.
- To append or remove the tail keeps the preceding indexes. Invalid indexes leave the value
  unchanged.
- Writes replace bounded vectors of immutable payload carriers along one radix path, with
  ordinary copy-on-write of values. Unchanged entries share their buffers across captured
  versions. To read an entry returns its value with ordinary value and `Ref` semantics.
- Ordinary payloads do not use the managed `Ref` heap. Structural reservation includes each
  payload carrier. Nested payloads and retained historical versions have separate owners.
- Recursive generic values through Vec buffers are supported. Inline recursive records stay invalid.
- `pathWork()` gives the logical directory nodes and prior slots that the last successful
  change touched. It does not give allocated bytes, RSS or a measured throughput guarantee.
- Physical consumers own their page size and contents, independently of this shared directory.

`newManagedPageDirectory<T>()` returns a `ManagedPageDirectory<T>` with immutable managed
node and entry identities, for a directory inside `Ref` state.

- To load the outer state copies its root edge. A write publishes only the same bounded
  radix path and one payload.
- It uses the same traversal and the same owner of structural credit as the value directory.
- Its data uses the managed quota. Ordinary bulk data uses `newPageDirectory<T>()` and the
  ordinary allocation budget.
- Both types use the same radix algorithm. Their carriers select effects at specialization.
  Owned lookups stay pure and can run in compute workers. Managed lookups require the
  `read` effect. A dynamic choice of storage must keep that authority explicit.

## Tests

A test is vitest's `test("name", () => { ... })`, imported from `vitest`, `bun:test` or `gizlang/test`, at the top of a
file or in a `describe` group ([command line](../guides/command-line.md#test-a-program)). A test passes when it returns
without a fault and with every buffer freed. A test that needs files, the network or a clock reads `sys`, as any
function does.

`expect(actual)` and its matchers check values. A failed expectation faults inside itself. The failure says why, as
vitest does, with a diff of the two values and the line of the test:

```text
✗ app.test.giz  1 failed
  ✗ adds  R004
    gizlang: R004 thrown expected 4 to be 5 // Object.is equality

    - Expected
    + Received

    - 5
    + 4
        at adds (app.test.giz:12)
```

`expect.soft(actual)` says a failure and lets the test go on; the test fails at its end. `expect.fail(message)` fails
it at once.

### Mocks and fake timers

`vi`, imported from `vitest`, makes mocks and fakes the timers, as vitest does:

- `vi.fn((a: i64, b: i64): i64 => a + b)` is a function of the arrow's type that runs it and records each call;
  `vi.fn()` is a mock of no parameters that does nothing. A mock goes wherever its function type is expected. The
  arrow names the parameters and their types, so a mock of parameters takes its arrow. It may take at most four.
  An arrow that returns nothing has a block body (`vi.fn((x: string) => { log(x); })`): the parser picks the mock by
  it, before any type is known.
- `toHaveBeenCalled`, `toHaveBeenCalledTimes(n)`, `toHaveBeenCalledOnce`, `toHaveBeenCalledWith(...)`,
  `toHaveBeenLastCalledWith(...)` and `toHaveBeenNthCalledWith(n, ...)` check a mock's calls. Arguments compare as
  `inspect` shows them. `vi.clearAllMocks()` makes every mock forget its calls.
- `vi.useFakeTimers()` gives setTimeout and setInterval a fake clock. Only `vi.advanceTimersByTime(ms)`,
  `vi.runOnlyPendingTimers()` and `vi.runAllTimers()` move it, and they run each timer that comes due, in order.
  `vi.getTimerCount()` counts the timers left, and `vi.useRealTimers()` ends the fake.
- A method is a function of its type, not a property of an object, so `vi.spyOn` has nothing to replace. Pass a
  mock where the code takes a function.

### Property tests

`forAll(seed, runs, generate, smaller, holds, failing)` tests a property on generated inputs.
Each run has its own seed from `seed`, so a seed repeats its inputs. When `holds` rejects an
input, `forAll` shrinks the first such input to a minimal counterexample (`smallerI64`,
`smallerVec`). `failing` asserts on it.

### Test execution

- Tests run in parallel, one process for each CPU, each in its own World.
- The prints of a test show only when it fails. The runner names tests that take more than
  one second.
- `giz test FILE` runs the tests of a file. It records each pass under the meaning hash of
  the test. The meaning hash is the code without names, comments or layout. Each name that the
  code uses is replaced by the meaning hash of what it names. Thus the next run repeats only
  the tests that an edit can affect. A rename or a comment reruns no tests.

### Live programs

`giz live FILE` runs `main`. When a `.giz` file or `package.json` in that folder changes,
or a module that the program imports from a different location changes, it publishes the new
code if the code checks and its tests pass. The tests include the `X.test.giz` file beside
each source.

After a publication, each call that `main` makes to a named function runs the newest code
with the same signature. This includes calls from a closure written in `main`, for example a
task that it spawns. The call runs fully in that generation: its callees are of the same
generation, so one call never mixes old and new code. The loop of `main` keeps the code that
it started with.

## Effects and assertions

```typescript gizlang
function increment(x: i64): i64 {
    assert(x < 100);
    return x + 1;
}
```

Use `assert` for a condition that must hold. It is the only contract form: a failed `assert` is R004.

### Effects

| Effect | Meaning |
| --- | --- |
| `read` | Reads managed state. |
| `write` | Writes managed state. |
| `fail` | Can fault. |
| `console` | Prints. |
| `io` | Tasks, time, files, the network and waiting. A row with `io` admits `alloc`. |
| `alloc` | Makes a heap value: builds a string, bytes or Vec, copies one before a write, or makes a `Ref` or a closure. |

- An effect row can also contain the rows of callable parameters: `effects {f, fail}`.
- A process `main` holds the console. The compiler and library calls do not. A `console.log` there
  is fault R006.
- The compiler infers effects over the call graph.
- A row without `alloc` proves that no heap value is made: `effects {fail}` suits a signal or interrupt handler and
  the inside of an allocator. A native function that gives a string, bytes, a Vec or a managed value, or appends to
  one it is lent, allocates whatever its row says.
- A declared row is an upper limit that callers depend on. The same is true for the row of
  an interface method (no row allows any effect), for a generic bound and an interface value,
  and for the row of a function type. An implementation that goes past the row is `E_PROTOCOL`.
- A call through an interface value whose method has no row costs the effects of the
  implementations of that method in the program, not every effect. Thus a `Task.thread` or
  `parallel` body can call such a method when its implementations are pure.
- A `Task.parallel` body can only fail and allocate. A body that throws makes the call throw its first failure in
  index order; the call then gives the values (`Vec<T>`). What it calls through values must declare a maximum of
  `{fail, alloc}`. A module `const` of constants (a number, a string, a Vec or a record of them) is no state, so the
  body may read it; a `let`, of the module or one that a closure captures, is state. The error names the calls that
  bring a refused effect, down to the function that has it by itself.
- A `Ref` in what a `Task.parallel` body captures, when the call starts, is R014: the workers cannot share the
  caller's heap. The check is of the values, so an `Option<Ref<T>>` field that is `undefined` then crosses.

## Not in the language

The compiler rejects these features with a compile error (`E_PARSE`). It never gives them a
different meaning silently.

- Inheritance (`extends`) and abstract classes ([Classes](#classes)).
- Runtime decorators. Annotations are only metadata.
- Type-level computation: conditional, mapped or template types.
- `using`.

[TYPESCRIPT](typescript.md) owns the differences from TypeScript and the TypeScript forms that lower onto this core.

## Diagnostics

### Compile errors

`giz check FILE` prints each error as:

```text
FILE:LINE:COLUMN: error CODE in DECLARATION: meaning
```

The output also gives the reason when it is known (expected and actual types, argument
counts, a case that a switch does not cover), the source line with a caret, and a hint for a
probable name or a TypeScript habit.

A module of a package is checked in its package. A module of the SDK (`sdk/format/html.giz`) is checked in the SDK,
as the SDK build checks it.

With `--json`, the command prints the JSON of the compiler. Each error has a code, the byte
span and a `stable_id`. The `stable_id` is the graph entity, or in source the name of the
enclosing declaration.

- Types, constants, function bodies and effect rows are checked one declaration at a time.
  When many fail, `errors` lists each (a maximum of 20) after the first in `error`.
- A function that names a failed declaration is not checked, because its errors follow from it.
- When the check passes, it runs the tests of the program and of the test files of its
  sources (`X.test.giz` beside `X.giz`), as for a live generation. It runs each test only
  when its meaning changed after its last pass. Thus an edit that breaks a fact that the tests
  hold fails the same check (`fail NAME` and the trace of the failed assertion). An unchanged
  test costs nothing.
- `--json` checks only. It does not run tests.

The codes are the stable error vocabulary of the language. `compiler/layout.giz` defines them. An editor links each code
to this table.

| Code | Meaning | How to fix it |
| --- | --- | --- |
| `E_PARSE` | This token cannot appear here. | Look at the caret and the line before it: a missing `)`, `}` or `;`, or a TypeScript form that Gizlang does not have ([TYPESCRIPT](typescript.md)). |
| `E_LEX` | Invalid UTF-8 or token. | Save the file as UTF-8 and remove the character at the caret. |
| `E_TYPE` | Type mismatch. | The message gives the expected and the actual type. Convert the value (`string(n)`, `i64(x)`) or change the declared type. |
| `E_CAST` | An invalid conversion. | Convert numbers with `i64(x)`, `u64(x)` or `f64(x)`; there is no `as` cast between unrelated types. |
| `E_FIELD` | The record has no such field. | Check the spelling, or add the field to the type. |
| `E_INFERENCE` | The type cannot be inferred here. | Annotate it: `let xs: Vec<string> = [];`. |
| `E_GENERIC` | The generic arguments do not fit. | Pass as many type arguments as the declaration has, of types that meet its bounds. |
| `E_NAME` | The name is reserved or cannot be used here. | Choose another name. |
| `E_UNBOUND` | Unknown name. | Declare or import it; the hint names a near spelling when there is one. |
| `E_DUPLICATE` | Declared twice. | Rename or remove one of the declarations. |
| `E_SHADOW` | A local reuses a name already in scope. | Rename the inner local. |
| `E_BORROW` | A view or `mut` argument is borrowed in a way the rules forbid, or a change of a copy that TypeScript would share. | Records are values. Make the copy explicit (`let b = { ...a }; b.f = 1;`), or change the original. Do not pass one value as `mut` and as another argument at once. |
| `E_LAYOUT` | A fixed native record does not meet its size or alignment contract. | Check the field storage types and padding against the external format. |
| `E_TYPESCRIPT` | A `.ts` file uses a form that Node and Bun run with another result, or that only Gizlang has. | Use the TypeScript form the hint names (`Throws<T, E>`, `Mut<T>`, `equals`), or rename the file to `.giz` ([TYPESCRIPT](typescript.md)). |
| `E_ESCAPE` | A closure captures a view or a `mut` parameter, which it cannot keep. | Copy the value into a `const` before the closure, or pass it as an argument. |
| `E_IMMUTABLE` | An assignment to a `const` or an immutable value, or one passed as `mut`. | Declare it with `let`. A `let` that a closure captures is a cell: a call that is a statement, a `const`'s value or a returned value, or the call a statement runs first (`expect(e.get(k)).toBe(1)`), takes it as `mut`; elsewhere in an expression, pass a copy as `mut` and assign it back. |
| `E_EFFECT` | The function has effects that its declared effects row does not allow, or a `Task.parallel` body does I/O. | Add the effect to the row, or move the I/O out of the parallel body (compute there, write after). |
| `E_RETURN` | A path does not return, or returns the wrong kind of value. | Return on every path, with the declared type. |
| `E_MATCH` | A `switch` does not have exactly one `case` for each kind of its union. | Add the missing case, or remove the repeated one. |
| `E_PROTOCOL` | The type does not implement the interface. | Add the receiver functions the interface lists, with its signatures. |
| `E_METHOD` | No such receiver function, or it is declared wrongly, or the file does not see it (see Modules). | Check the name and the receiver type: `export function Type.name(self: Type, ...)`; import the module the error names. |
| `E_MODULE` | Unknown module or imported name. | Check the path and the exported name; the hint names a near one. A library is imported by its name (`gizapp`, `gizlang/http`). |
| `E_PACKAGE`, `E_PACKAGE_INTEGRITY` | A manifest or pin problem. | Fix `package.json`, then run `giz pin` to write the pins again. |
| `E_LITERAL` | A literal is out of range. | Use a value that fits the type, or a wider type. |
| `E_CONSTANT` | A module constant or annotation argument is not one literal, or computed constants read each other in a cycle. | Write the value as a number, bool, string or bytes literal, or compute it in a function; break the cycle. |
| `E_LIMIT` | A compiler limit was exceeded. | Split the function or the file. The message names the limit. |
| `E_ENTRY` | An invalid entry point. | Declare `function main(): i64` (or `void`) in the file you run. |
| `E_GRAPH`, `E_MEMORY_UNSUPPORTED` | Invalid canonical graph input, or a memory operation the target does not support. | These come from tools that write the graph. Report them with the input. |
| `E_CONFLICT` | An edit request whose base is not the source it was applied to. | Read the file again and send the edit on its current text. |
| `E_SYS_PRIVATE` | A program or library imports a sys module (`gizlang/sys/AREA`), which holds what differs by host. | Import the SDK module above it (`gizlang/system`, `gizlang/math`, ...). |
| `E_EXPR` | A lambda passed as a `gizlang/expr` Expr holds a statement, a call that is not known, or another form that is no expression tree. | Write one expression of the row's fields, constants, operators, casts and the known calls; compute other values outside the lambda. |
| `E_DEAD_CATCH` | A try block in which nothing can fail: its catch never runs, and a catch takes no fault. A generic function and its instances are not checked. | Remove the try and the catch. A call that should fail there needs `throws` on its function. |
| `E_PORTABLE` | A module that `javascript` writes holds a `declare function` outside a sys module, or a memory, code-call or layout builtin. | Move the native into the package's `sys/` module, whose Node leaf takes its place, or write the code without the builtin. |
| `E_DOC` | A doc comment tag is unknown, repeated, or names no parameter. | Fix the tag, or the parameter name it gives. |
| `E_INTERNAL` | A compiler fault with no code of its own. | Report it with the source that causes it. |
| `W_DEPRECATED`, `W_UNREACHABLE`, `W_UNUSED_RESULT` | Warnings. They never cause a failure. The first is a use of a `@deprecated` declaration. The second is statements after a `return` or a failing `assert`. These statements are skipped (not checked and not run), as TypeScript allows. The third is a statement that drops the updated copy a method makes of a variable or field (the method returns the receiver's type and has no `mut` parameter and no effect but failing): `v.removeAt(i);` leaves `v` as it was. | Use the replacement the deprecation names; remove the unreachable statements; assign the result (`v = v.removeAt(i)`). |
| `W_RESULT_VALUE`, `W_CLEANUP_SKIPPED`, `W_STOREBACK_SKIPPED`, `W_STALE_STORE` | Warnings. They never cause a failure. The first is a call that throws read as its `Result` (see Errors). The second and third are a cleanup, or a store back of a loaded or taken box, in a function that throws, after a statement whose call can throw: a throw skips it. | Use try/catch, try/finally or `using`, a thunk `() => f()`, or Task.Reply; write `using x = ...` or the cleanup in a `finally`. |
| `W_EMPTY_CATCH` | A warning. It never causes a failure. A catch that reads nothing around a return or more than one statement, or with a name it does not read. | Give each fallback at its call (`f().valueOr(x)`, `f().maybe()`), handle the failure, or say why in a comment in the catch. `giz fmt` writes the fallback of one assignment. |
| `W_DEADLINE_FAULT` | A warning. A `Task.within` whose deadline nothing catches: the function does not fail with `Fault` and the call is outside a try block, so a late task is a fault (R004) of the caller. | Put the call in a try block and handle the `Fault` in its catch. |
| `W_CAPTURED_STATE` | A warning. A lambda whose captures hold state (a `Ref`, or a function that reads or writes) is given to a function type whose row has no `read`. Such a type promises a value that holds no state, and a thread may take it: add `read` to the type's row, or capture plain data and make the state where the function runs. |


### Run-time faults

A run-time fault prints `runtime RNNN` and exits with status 1 at once: tasks, threads and devices that are still open do
not delay the exit. In a test, the fault fails that test and the other tests still run. On stderr, the first line
says what failed: the fault's code and name, or what was thrown. The call path of the fault follows as a stack,
innermost first. Each frame is `at NAME (FILE:LINE)`: the declaration name, its file and the line of that file
where it failed. The innermost frame also shows a maximum of six argument values:

- Numbers and bools.
- The first 32 bytes of a string.
- A Vec of `i64`, `u64` or `f64`, by its first four items (`[1, 2]`).
- The length of bytes and of other vectors.
- Records, by their fields.

```text
gizlang: R001 index out of bounds
    at inner (main.giz:3) (xs = [1, 2, 3], i = 5)
    at outer (main.giz:8)
    at main (main.giz:11)
```

A closure shows as `f closure`. A receiver function shows as `Type.name`. The stack has a maximum of 16 frames, then
a count. A one-file program's frames name the file as `giz` was given it. An SDK frame names its module only, as in
`at Expectation.toBe (gizlang/test)`: a build reads the SDK by its interface, so it has no source line. The line is a global of
the program's data, apart from each function's code, so a live edit does not compile again the functions below
the lines it moves.

When every argument of that frame was kept exactly, a second line gives the call as a test
that repeats it. Exact arguments are numbers, bools, strings of a maximum of 32 printable
bytes, Vecs of a maximum of four numbers, and records of those.

```text
gizlang: replay: test("replay inner", () => { inner([1, 2, 3], 5); });
```

After the stack of the first memory-limit fault (R011) in a process, a census says where the memory went: the limit
and the process's resident bytes, then the lines of `Memory.census(8)` for the faulting World. It allocates nothing.

```text
gizlang: census: limit 268435456 resident 270532608
objects 1204 bytes 81664
object 1000 72000 Blob.id.data
blocks 4096 bytes 1048576 pages 2097152 empty 0 released 0
large 1000 bytes 266240000 kept 0
```

| Fault | Cause |
| --- | --- |
| R001 | Index out of bounds. |
| R002 | Division by zero. |
| R003 | Integer overflow or conversion. |
| R004 | `assert` (the report names the condition: `R004 assertion failed: n >= 0`). |
| R005 | Shift. |
| R006 | Console. |
| R009 | Stack exhausted: recursion into the last 256 KiB of the stack of a thread or task. |
| R010 | No variant matched: a `switch` reached no case, or a live call found no code for its declaration (a generation removed it). |
| R011 | Memory limit (`GIZLANG_MEMORY_LIMIT` bytes, default 80% of the machine's memory). |
| R012 | Task cancelled. |
| R013 | Deadlock: a task waits for something that nothing can cause. |
| R014 | A task, thread, channel or handle used after it ended or closed, or a reference (an object, a `Ref`) in a value that goes to another thread. |
| R015 | No library a declaration names (`from "libNAME.so.0 libNAME.dylib"`) is on the system, or none has the function. |

A fault that the runtime starts says its reason after its name: what it refused, and what to do instead. A value
refused at a thread's edge also says where its reference is, from the reference out (`the reference in field 2 in
what a function captures of what the closure given to Task.thread captures: NAME (FILE:LINE)`; fields, cases and
elements count from 0). A code under zero is one of the runtime's own errors, named by whose it is: `R-40203 a Ref's
object is taken and not stored back yet` is a `Memory.take` of a `Ref` that another task holds, and the line ends with
that task and what it waits for (`taken by task 4 (NAME (FILE:LINE)), parked in a call that names a path`). A signal
that ends the program (SIGILL, SIGSEGV, SIGBUS, SIGFPE, SIGABRT) prints `gizlang: the process ends by SIGNAL`, the
address for a bad read or write, the code it stopped in and its callers (`at NAME+OFFSET`), and the running task; a
failed check inside the C library layer prints its function and file line first. To see the stack and
the values where a fault starts, run the program with `GIZLANG_FAULT_STOP=1` under a debugger
([settings](settings.md)).
