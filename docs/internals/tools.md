---
description: "How the toolchain is built and run: bin/gizlang, the command line and its caches."
---
# Tools

This page is for maintainers of the toolchain. It says how `bin/gizlang` builds the toolchain and how the command line,
the formatter, the language server and the debugger work inside. The [command-line guide](../guides/command-line.md)
and the [editors](../guides/editors.md) and [debugging](../guides/debugging.md) guides say how to use them.

All tools are Gizlang programs in `tools/`. `bin/gizlang` builds the toolchain (the compiler and the C runtime), then runs
the Gizlang command line, `tools/cli/main.giz`, for every command.

The person types one command, `giz`. Three programs answer it:

| Where | Program | Has |
| --- | --- | --- |
| `~/.giz/bin/giz` (the install script) | the native launcher of the installed toolchain; no Node.js | every command, giz.ai's (`auth`, `chat`, `generate`, …) included |
| `giz` of npm | `@gizai/cli` (`tools/cli/npm`, Node.js) | installs `~/.giz` on the first Gizlang command and hands each command to `~/.giz/bin/giz` |
| `bin/gizlang` of a checkout | builds this checkout's toolchain, then runs `tools/cli/main.giz` | every command; `bin/giz` is the npm program with `GIZ_TOOLCHAIN` set to it |

The help and the messages name the command the person typed: the launcher and the npm program pass `GIZ_COMMAND=giz`,
and `bin/gizlang` of a checkout names itself. Scripts, services and build hosts run `~/.giz/bin/giz` or `bin/gizlang`
themselves: they need no Node.js.

A step of `bin/gizlang` that takes long (the compiler, the runtime, the command line, a wait for another process that builds
one) shows from its first moment: on a terminal a line that redraws in the form of `gizlang/progress`, which leaves
`✓ built the compiler in 34 s`; in a log (a pipe, `TERM=dumb`, `GIZLANG_PROGRESS=plain`) one line for the compiler and
for a wait.

- A compiler edit starts from the build folder's last compiler, which is a fixed point of the previous sources.
- If that compiler emits the same IR, it is linked again. If not, the new IR is linked, and that compiler must compile
  its sources to the same IR (or link once more and do so).
- New syntax that the last compiler cannot compile, or no fixed point, starts from the seed (`bootstrap/compiler.ll.xz`).
  `giz bootstrap` always starts from the seed.
- A code change compiles one unit for each changed function, then links (`ir_objects`). Each function has its own
  unit with the bodies of the small functions it calls, so every unit that did not change keeps its object.
- The tools and the prebuilt SDK are keyed by the compiler's IR (`compiler_ir`), so a comment change rebuilds neither.
- IR that is compiled whole (a small tool, the runtime package) keeps its object in the units store by its bytes
  (`whole_object`), so a compiler change that leaves that IR as it was compiles none of it again. The splitter itself
  is cut by the newest splitter of an earlier build (`link_splitter`): an edit compiles only its changed units. The new
  splitter must cut its own IR into the same units; if it does not, or no earlier splitter exists, it links from its
  whole IR.

## Contents

1. [How the toolchain fits together](#how-the-toolchain-fits-together)
2. [Commands](#commands)
3. [REPL](#repl)
4. [Formatter](#formatter)
5. [JSON codecs](#json-codecs)
6. [Language server](#language-server)
7. [Debugger](#debugger)
8. [Private native release construction](#private-native-release-construction)

## How the toolchain fits together

A source checkout and an installed release hold the same pieces. A checkout builds them on first use. A release ships
them built.

Source tools link once against their host C library. Portable static tools belong to release construction; a source
command does not relink its CLI or compiler against the Gizlang C library. Source execution prepares one fast program
and starts no detached release build. `run --release` explicitly selects the optimized path. `build --store` uses
normal build admission and prepares the cached program without copying an output file.

Program preparation captures compiler input once for its key and compilation. Its SDK archive includes the reached
SDK modules and their dependencies. Library artifacts contain position-independent objects, interfaces and relative
link metadata, keyed independently of the cache location. Missing library folders are fetched together as checked
compressed archives. Library identities include the compiler, target, code generation flags and reached sources;
changes to CLI scheduling or store transport do not invalidate them. A shared consumer links those objects locally
with relative loader references; a static consumer neither builds nor transfers the shared links.
The SDK interface and its source bundle are prepared once per compiler and SDK. ABI queries and kernel compilation
use that interface alone. A release compiles stable native parts at `-O2` and links those objects. Each part holds
the bodies of the small functions it calls from other parts, for inlining. This is the one release mode, for
programs and for the compiler itself.
The JIT host uses the system C library and does not prepare the static C runtime.
All store streams use compressed tar, including compiler and LLVM IR transfers. The bootstrap reads its protocol
scripts from the same store owner. Files and folders share one upload path: it stages immutable links, then packs
folders and transfers them in the background. Compression never holds the SDK or library build lock.
Generation emission checks and compiles live code once; preparation does not run
a separate whole-source check. Cached programs execute without taking a compilation slot.
Live builders prepare the SDK interface; the execution host owns its native SDK archive. A JIT program uses its
prepared builder rather than constructing a second one. Explicit engine selection is applied during program
preparation, after native C/C++ capability is known.
A deployment generation links the library objects that source tests already build and calls the SDK in its host.
It ships as one shared object and has no dependency on the builder's library cache.
Cold library construction requests one checked package and receives its interfaces and IR in one framed bundle.
Type-only checks request interfaces alone. The bundled outputs match the individual compiler commands byte for byte.

The preparation decisions have these owners:

| Decision | Owner |
| --- | --- |
| Source discovery and package admission | `inputs.giz`, `nodelib.giz` |
| Snapshot identity, publication and private live input refresh | `scriptinput.giz` |
| Compiler arguments, request admission, stress isolation and resident transport | `compile.giz` |
| SDK interface and selected native archives | `functions.giz` |
| Library interfaces, objects and shared links | `unitlibs.giz` |
| Native program identity and selected execution engine | `build.giz` `programSlot` |
| Split units, backend identity and compilation of cache misses | `toolchain.giz` `partObjects` |
| Generation linking, JIT manifest readiness and hosted program preparation | `units.giz` |
| Test fingerprints, observed inputs, selection and verdicts | `test.giz` |
| Build-host placement and outer command slots | `bin/gizlang` |
| Live publication, code leases, rejection and execution | `runtime/live.giz` |

Test fingerprint metadata is kept for native and JIT generations independently of runnable code. An unchanged
test file with valid passes needs neither emission nor linking. When a selected test must run, its generation
is reused or prepared through the same unit backend that live and run use. JIT cache misses keep their IR beside
their keyed objects in the unit store; a manifest never depends on a temporary split directory. A cached JIT
program is ready only while its objects or their retained IR, and its named libraries, remain available.
Native and JIT passes have distinct backend identities. Source checks run their selected tests through the same
generation path as test files. Script and package snapshots share one content-addressing owner; private live
inputs use their worker's fixed path and do not hash their source bytes for an unused cache address.
Incremental and complete emission choose their transport before compilation. A failed resident request or link is
reported once and rejects the generation; it does not trigger another whole-program emission. The last successful
generation remains active. The next generation's known-unit list is taken from its complete IR header, so deleted
or replaced units do not accumulate across edits.
Distribution construction copies the same SDK interface and checked image that source tools use. It does not
project the SDK again and compare two equivalent outputs. Bootstrap image construction remains a direct compiler
command because it creates the image that resident startup reads.

These boundaries still have separate costs. The launcher restores repository test data, selects host capabilities
and reserves the outer command before the CLI starts. Source discovery may run before snapshot construction;
captured modules are already lowered and cannot be reused as raw source overlays. A runnable test generation
starts its execution host even when its compiler artifacts are cached. Native archives, JIT objects, cross-target
objects and release bitcode remain distinct artifacts because they have different ABI and optimization contracts.

A `build -o` that a build host made is not sent again while nothing changed: the launcher records one hash of the
tree's file sizes and times, the command and its settings beside the program's own size and time (`BUILD/built`). The
same hash, the same program and every unit library it loads in the cache answer at once, with no slot and no host.

Compiler snapshots and generated cache files use the SDK's atomic publication owner with durability disabled. They
can be regenerated after a crash. User data retains durable publication by default.

| Piece | Source checkout | Installed release (`~/.giz/profiles/default`) |
| --- | --- | --- |
| Entry | `bin/gizlang`, a POSIX shell script | `bin/gizlang` (`@giz/core`, `tools/cli/host.giz`): single zero-glibc static-pie host with package/component manager, live-reload host, core runtime, TLS, and core SDK |
| Developer CLI | `tools/cli/main.giz`, built once for each compiler | `lib/gizlang/tools/libgiz_tool_dev.so` (`tools/dev/main.giz`, inside `@giz/compiler`), loaded in-process via `dlopen` |
| Compiler | `build/gizlang`, made by `bin/gizlang bootstrap` from the seed `bootstrap/compiler.ll.xz` | `libexec/gizlang/compiler` (inside `@giz/compiler`) |
| Modular tool plugins (`llm`, `db`, `lsp`, `repl`, `codec`, `storage`, `assets`, `games`, `vm`, `remote`, `ai-media`, `ai-train`) | `tools/NAME`, built at -O0 on first use (`developerTool`) | `lib/gizlang/tools/libgiz_tool_NAME.so`, loaded in-process via `dlopen` against unified `${profileRoot}/lib/` hardlinks and native relative `RPATH` |
| Domain libraries | `hw/`, `sdk/media/`, `model/`, `app/`, `browser/`, `vm/`, and external `@giz/*` domains | `lib/gizlang/domain/libgiz_*.so` (`.a` on Windows, which a program links), each in its `@giz/*` component |
| C compiler and linker | the system `clang` | `libexec/llvm` (`clang`, `ld.lld` and a few LLVM tools, inside `@giz/native`) |
| Runtime and SDK archives | built from `runtime/` and `sdk/` | `lib/gizlang/TARGET` (sysroot and runtime in `@giz/native`) |
| Reference and editor | generated from the sources | `share/gizlang` (`reference.json`, VS Code extension in `@giz/ide`) |
| Integrity | git | Ed25519-signed profiles and release manifests, pinned root public keys in `bin/gizlang`, and append-only SHA-256 `sum.log` ([Packages and components](../guides/packages.md)) |

`bin/gizlang` stores what it builds in `$GIZLANG_CACHE` (default `~/.cache/gizlang`), which every checkout on the machine
shares:

- `compilers/KEY`: a bootstrapped compiler, keyed by the compiler sources, `runtime/glibc235.c` and the clang version.
- `tools/NAME-KEY`: the command line and the developer tools.
- Units and test passes, keyed by their content.

A developer gets a release in one of two ways:

- `npm install -g @gizai/cli` installs the giz.ai command line (`tools/cli/npm`, Node.js). It holds no compiler. Its
  first Gizlang command runs the install script of gizstack.com, which installs the signed toolchain into `~/.giz`.
- The [install channels](https://github.com/gizai/gizlang/blob/main/tools/distribution/channels/README.md) (the
  install script, Homebrew, OCI images, a GitHub Action) run the same installer.

`giz upgrade` installs the newest release of the catalog (`https://gizstack.com/api/releases`). The installer checks
the release signature and the SHA-256 of each file. Then it moves the active version. It keeps the
previous version and removes older ones.

Once a day, when `giz` runs in a terminal, it reads the same catalog in a background process (one GET, with no
identifier and no data about the machine) and says on standard error when a newer release is out.
`GIZ_NO_UPDATE_CHECK=1` or `CI` turns this off.

The maintainers make each release from `main`. Each new toolchain program link runs twice before its result enters
the linked artifact cache. Different bytes, a failed link or a missing output refuse construction. Object files may
be reused. The native-module gate separately generates the SDK interface twice without an interface cache and compares
the bytes. These checks complement the compiler's seed bootstrap fixed point; they do not prove every native payload
or archive reproducible.
Windows native links omit the current PE timestamp. The repeat-link gate compares the executable bytes, including
their headers, so constructing the same program across a clock tick cannot change that field.

The tools make a candidate from the source and the pinned native
inputs (LLVM, the sysroot, and OpenSSL for the ssl module of the shipped CPython). The candidate must pass on a clean Ubuntu 22.04 with no network. Then
the release metadata is signed, an installer is bound to the signature, and the catalog lists the release. The
[private native release construction](#private-native-release-construction) section gives the construction contract.

## Commands

The command table in `tools/cli/commands.giz` is the one source of the commands. Each entry has
the name, aliases, flags, operands, summary, examples, exit codes, the JSON output schema and the
access (public, private or internal). These all come from it:

- Dispatch. `giz` runs only a command in the table. An unknown command exits with status 2.
- `giz help` lists every command by group (the repository's own only in a source checkout). `giz help COMMAND` and
  `giz COMMAND --help` show one command.
- `giz completion bash`.
- `giz capabilities` (`gizlang.capabilities.v1`).
- The `commands` of `giz doc --json`, and thus the command page of the site.

`tests/tools/doc` runs each example of the table as a test.

### Reference

`giz doc` assembles the reference of the SDK and the commands, as one versioned JSON
(`gizlang.reference.v1`). The developer site, LSP hover, `llms.txt` and MCP read it. They do not
parse sources.

| Command | Result |
| --- | --- |
| `giz doc NAME` | The docs of a module (`gizlang/json`), a declaration (`Json.get`) or a command (`check`), as text. |
| `giz doc --json` | The whole reference. |
| `giz doc --json --package FILE` | The reference of one package (`package.json`) or file, not of the SDK. |
| `giz doc --check` | Diagnostics `PATH:LINE: KIND: MESSAGE` for each problem, and exit status 1 if there is one. |
| `--previous FILE --release VERSION` | `since` of each declaration from the reference of the previous release. New declarations get VERSION. The ids that went away are in `removed`. |

The compiler owns the facts. The outline gives each public declaration, its types, its effects and
its doc comment. `giz doc` adds:

- The signature, from the declared source span, without the body, `export` or the native binding.
  A record with a hidden field (`_name`) shows only its name. A `_` name is not in the reference.
- `refs`: each `[Name]` in a doc text, and each `@see` name, resolved to a declaration id
  (`gizlang/json#Json.get`). A Markdown link, a code span, a fenced block and an index
  (`v[i]`) are not references.
- The checks of `--check`:

| Kind | Problem |
| --- | --- |
| `undocumented` | A public declaration has no doc comment. |
| `reference` | A `[Name]` or `@see` name resolves to no public declaration. |
| `example` | A Gizlang block of an `@example` is a whole program. It does not build, or exits with a status that is not 0. |

`tests/tools/doc` holds the coverage ratchet of the SDK. Raise its numbers when you add docs. A
release carries the reference as `share/gizlang/reference.json`, so an installed `giz doc`
needs no SDK sources. Packages and registries are in the [package guide](../guides/packages.md).

## REPL

`giz repl` (`tools/repl/main.giz`) keeps one program for the session. Each entry is checked and run as part of it.
Statements run in `main()`, after the earlier statements of the session. The earlier statements run again
with their output hidden, so their bindings stay visible. The [command-line guide](../guides/command-line.md#the-repl)
has its commands.

## Catalogs of messages

`giz i18n DIR [--add TAG]... [--check]` brings the catalogs `locales/TAG.json` of the `.ghtml` files under DIR up to date: each
new message is added with an empty translation, a key no file shows is removed, and each catalog prints how much of it is translated.
`--check` writes nothing and fails on a catalog that is behind or a translation that does not fit
([localization](localization.md)).

## Formatter

`giz fmt [--check | --bytes | --catches | --layouts] FILE...` lays out each line by its bracket depth: 4 spaces for each
level, and one more level for a continued statement. It puts spaces between tokens by rule:

- after `,` `;` `:`;
- around binary operators and `=>`;
- before `{`;
- between keywords and `(`.

It keeps the lines of the author, the comments, the inside of braces, and the spacing of `<`
and `>`.

Before the layout, `fmt` rewrites old spellings to the modern ones (tools/cli/modern.giz). The rules are code of the
tool: they read the compiler's facts of the program ([COMPILER](compiler.md#facts)) and the tokens of the file, so a
rule changes with no new compiler. Each round asks the facts, makes the rewrites the rules find, and checks the
rewritten files before it writes them: a declaration whose rewrite fails the check keeps its text (fmt says why), and
a rewrite that must reach the same declaration (`v.filter(f)` for `filter(v, f)`, `new X()` for `newX()`) is kept
only where the check finds that it does. A rewrite inside another waits for the next round; fmt makes up to 6.

| Old | Modern | Where |
| --- | --- | --- |
| `Option.some(x)` | `x` (`({ ... })` after `=>`) | an `Option` is expected, outside a generic function (its T may be an Option); an object literal with no `kind` |
| `Option.none()` | `undefined` | an `Option` is expected |
| `let o = Option.none<T>()` | `let o: T \| undefined = undefined` | a local with no written type |
| `join(v, ",")`, `Text.trim(s)` | `v.join(",")`, `s.trim()` | a prelude function that is a method of the first argument's type |
| `newMap<K, V>()`, `ns.newX()` | `new Map<K, V>()`, `new ns.X()` | a constructor function of a type that the call site names |
| `x.unwrap()` | `x!`, or `x` where `x !== undefined` holds | `x` is an `Option` |
| `x.isSome()`, `x.isNone()`, `!x.isSome()` | `x !== undefined`, `x === undefined` | `x` is an `Option` |
| `x!` | `x` | `x` is never absent (no union and no `unwrap` of its own) |
| `return x;` after `while (true) {...}` or a return | nothing | the last statement of a function of written type |
| `try { x = f(); } catch {}`, `try { const n = f(); x = n; } catch {}` | `x = f().valueOr(x);`, or `x = f().maybe() ?? x;` for an Option `x` of the call's value | `x` is a name or a path of fields and `f()` is the one call there that throws |
| `x.kind === "some"` | `x !== undefined` | `x` is an `Option` |
| `"n=" + string(n)` | `` `n=${n}` `` | a string `+` chain on one line with text, a template or `string(x)`, and values |
| `string(n)`, `string(s)` | `` `${n}` ``, `s` | `n` a number or bool, `s` a string; `string(bytes)` (a UTF-8 decode) stays |
| `match (e) { Option.some(x) => {A} Option.none() => {B} }` | `const x = e; if (x !== undefined) {A} else {B}` | `e` is an `Option`; `if (e !== undefined)` when A does not read `x`, which no other token of the function may spell; an empty arm goes |
| `(i: Item): bool => i.ok` | `i => i.ok` | the check gives the same parameter types without the annotations (a pass of its own, last) |

An SDK import (`gizlang:...`) or a prelude name that the file no longer uses goes; a relative import stays, as other
code can need the methods of its module. A module of the SDK keeps its imports: the SDK builds its modules without the
prelude. `--check` does not rewrite. It changes only the files it is given; the files of one program share each
round's check. A file whose bytes a check with the same compiler and CLI found modern is not checked again (a mark
under the cache, `fmt/`), and the lambda pass checks only a file with an annotated lambda head. A check takes no build
slot. `--bytes` makes only one rewrite: a string's `s.length`, `s[i]`, `s.slice(a, b)`, `s.indexOf(x)` and
`s.lastIndexOf(x)` become `s.byteLength`, `s.byteAt(i)`, `s.byteSlice(a, b)`, `s.byteIndexOf(x)` and
`s.byteLastIndexOf(x)`, which always count UTF-8 bytes; it lays out nothing. `--catches` makes only the rewrite
of an empty catch around one assignment, and lays out nothing. `--layouts` makes only the rewrite of offset
constants to a layout record ([LANGUAGE](../reference/language.md), Native layouts), and lays out nothing: the
top-level integer constants of one block of constants (`TRB_STATUS`, `TRB_KIND`; only comments and other constants
between them, and offsets that rise: a lower offset starts the block's next record) at which
the files given load or store become the fields of `@Packed type Trb`, named by the words the constants share
(`State` for `S_`, and for constants that share none when every access is at `s`; for a prefix of one letter, `N_`,
by the first word of that letter in the comment above the block, `Node`; else by the file, `Thread` of
`thread.giz`), with a gap field for the bytes between two fields and each constant's line comment at its field; a
function of the record's name (`trb(at)`) views it at an address; `load32(t + TRB_STATUS)` becomes `trb(t).status` and
`store16(t + TRB_KIND, v)` becomes `trb(t).kind = (v) & 0xffffu` (a store through a view faults on a
value wider than its field, so the mask keeps the old truncation; a literal that fits takes none). A constant that
something else reads stays beside the record. The pass reads every file given before it rewrites one: a record that another
file reads (by `import {TRB_STATUS}` or `Ns.TRB_STATUS`) is exported with its function, that file's accesses go
through it, and the exported constant stays. A constant that stays takes its field's offset as its value
(`export const TRB_STATUS = offsetOf<Trb>("status");`), so the record owns the number; the pass does the same for a
constant that stands in the block after a record written before and repeats a field's offset. A group keeps its text when its fields overlap, when a constant is
accessed at two widths, or when the record's name is taken or unknown, and the pass prints each such group with its
reason (`kernel/cow.giz: cow.J_NEXT and 22 more stay: ...`). A person names such a group by its file and first
constant, `--layouts=cow.J_NEXT:Job,usb.HOST:Device`, and the pass makes those records too. Offsets written as
numbers have no names: a person says which variable is the address of which record and names the fields,
`--layouts=ext4.sb:Superblock@0=inodesCount/0x18=logBlockSize` (`FILE.FUNCTION.NAME` for the variable of one
function, `+` between the addresses of one record, `ext4.node+ext4.rebuild.root:ExtentHeader@...`), and `load32(sb + 0x18)` becomes `superblock(sb).logBlockSize`; the record stands before the file's first
function, and an offset the description leaves out stays. A constant that is not a
plain literal is not a field: a person writes those records. Neither the push gate nor a land needs
`fmt`: `fmt` is the owner's optional sweep of its paths.

The formatter writes a file only when the lexer of the compiler
 (`--tokens`) finds the same
tokens before and after. Thus it can format files that do not check yet, and it cannot change
the meaning of a file. `--check` lists the files that are not formatted and exits with 1.

## JSON codecs

`giz codec FILE TYPE...` prints JSON functions for the named record types of FILE, and for
the records that they contain (`tools/codec/main.giz`).

- For each named type: `encodeT(value): string` and `decodeT(text): T throws JsonError`.
- For all types: `writeT` and `readT`, on the writer and pull reader of `gizlang/json`.

Fields can be:

- integers (`i8` to `i64`, `u8` to `u32`), `f64`, `bool` and `string`;
- records of the file;
- `Vec` or `Option` of these.

Decode rules:

- Integers are read exactly (also above 2^53) and checked against their width.
- A missing field, a value of a different kind, and trailing text are decode errors, with their offset.
- An `Option` field can be absent or `null`.
- Unknown keys are skipped.

Decoding builds each record with a literal that names every field. Thus, when a field is added
or renamed, the old functions do not compile. Run the command again to replace them
(`tests/tools/codec/run.giz`).

## Language server

`giz lsp` runs the Gizlang language server (`tools/lsp/main.giz`) over stdin and stdout.

- The source CLI builds the server and keeps it in the cache. An installed release uses its
  admitted prebuilt helper.
- The protocol output contains only JSON-RPC framed with `Content-Length`.
- The server binary also accepts the absolute path of the compiler binary as its first argument.
- `System.exit(code)` ends the server without a print of a main result. It keeps the protocol
  framing and the exit status, and runs the cleanup of files and temporary directories.

### Supported protocol

The server implements the
[LSP 3.17 protocol](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/):

- initialize, shutdown and exit;
- incremental document sync: a change with a range edits the buffer there, one without replaces it;
- `workspace/didChangeWatchedFiles`: a file changed outside the editor checks again the documents whose program holds
  it;
- diagnostics on open and change, each in the file that holds it: an error in a file that the open document imports
  is told for that file at its line (not at the import), and is cleared when it is fixed or its importer closes. An
  open file gets only its own check's diagnostics;
- document symbols;
- hover: a declaration's signature, doc and inferred effects; a parameter, local, field or case as it is
  declared, with the type the compiler inferred for a local whose type is not written (the last inlay hints); an
  imported module by its specifier and the comment at its top;
- definition lookup and references; document highlights: the uses of the name at the cursor in its own file;
- call hierarchy: prepare a source function, then list its incoming or outgoing calls in the checked program. The
  compiler's call targets preserve import aliases, generic templates and recursion; sites to the same function are
  grouped. Function values without a known call target are not guessed. An edit invalidates old hierarchy items;
- code lenses: Run and Debug above `main` of a program file (not a test file), with the commands `gizlang.runFile` and
  `gizlang.debugFile` and the document URI as their argument;
- linked editing of a tag's name and its end tag in a `.ghtml` file; `gizlang/place` gives what a position of a
  `.ghtml` file is (`code`, `tag`, `attribute`, `text` or `style`), `gizlang/embedded` gives the file as HTML or CSS
  alone (the rest blank, each position kept) and `gizlang/endTag` gives the end tag of the start tag that ends at a
  position, so an editor needs no second scanner of the markup;
- completion: after `value.`, the fields and methods of its type ([COMPILER](compiler.md#completion)), from the
  project's resident compiler (its `complete` request, so a member list does not check the program again), also
  while the edit does not check; elsewhere, the declarations of the last outline and the keywords. In a `.ghtml` file,
  also the names its script and markup declare; at a tag name, the components it may use (Name.ghtml near it, as the
  CLI finds them, and its imports); in a tag, the directives.
- signature help: the parameters of the called function and the argument at the cursor, for a method
  from the compiler's completion of its receiver, for a function from the last outline.
- formatting: the layout of `giz fmt`, as one edit of the whole buffer, and none when the layout would
  change a token. A `.ghtml` file has no layout of its own and gets none;
- rename of a declaration and its uses, by the compiler's rename transaction on a snapshot of the
  package ([COMPILER](compiler.md#rename)). The program must check after it, or the rename is refused.
  Each changed file is one edit of the whole file; a `.ghtml` file gets an edit at each changed name, and the rename
  is refused unless the edited file makes the renamed module again. `prepareRename` gives the name at the cursor.
- semantic tokens: each name the outline binds in the file, typed by the declaration it names (`type`,
  `enum` for a union, `interface`, `function`, `method`, `variable` for a constant), with the modifier
  `declaration` at the declaration. Locals have none; the grammar colors them;
- folding ranges of brackets and block comments over more than one line; in a `.ghtml` file, of elements, comments
  and the code of its script;
- workspace symbols: the declarations of the programs of the open documents whose name contains the
  query, in any case.
- code actions: the quick fix of each error whose diagnostic has a `fix`
  ([COMPILER](compiler.md#diagnostics-and-warnings)), such as `let` for a `const` that is assigned;
- inlay hints: the type of each local whose type is not written, after its name, and `(shared cell)` after a
  `let` that a lambda names ([COMPILER](compiler.md#hints)). A local of a generic function gets none, because its
  type differs by instance.

Behavior:

- Positions use UTF-16, also for astral text.
- When a document closes, its diagnostics are cleared. Older document versions are ignored.
- A document is checked on the compiler package that `giz check` makes of its file
  (`tools/cli/nodelib.giz` `compilerInputWith`), with the open buffers as overlays: a module of a package with its
  package, any other file with what it imports. One resident compiler (`gizlang --serve`) keeps each program: a check
  moves it to the new snapshot and sends `edit FILE` for each changed file, so a changed function body is checked
  alone (the live host drives it the same way). No source file is ever changed.
- At most three resident compilers run, one for each program of the open documents most recently checked; each keeps
  its program checked (440 MB for a GizApp page, flat over 100 edits), and the oldest ends.
- A change of a buffer checks again the open documents whose program holds that file. A buffer opened or closed as
  its file is on disk checks no other document.
- The outline is made only for a symbol, hover, definition, reference or completion request, once
  for each valid buffer.
- Headers have a limit of 8 KiB. Bodies have a limit of 16 MiB.
- Range formatting is not advertised.
- The messages are framed by `tools/cli/frames.giz`, which `giz debug --dap` uses too.

### Editor buffers and the checked closure

- Full buffers become immutable overlays through the source snapshot owner of the CLI.
- Relative imports keep their original layout.
- A declared module of a package uses its declared source closure. Its pins are admitted from disk; a buffer then
  takes the place of its file. Restored dependencies must first agree with their original pins.
- Manifest, import and native grants come from disk, never from editor buffers. User sources and manifests are never
  written.
- The compiler outline gives checked file spans and resolved declaration bindings
  ([the compiler internals](compiler.md#outline)). Definitions, hover and references use those bindings across
  the checked closure. An unresolved or unsupported binding returns no result.
- A `.ghtml` file is checked as the module the CLI writes from it. The names the two share are matched line by line
  (`tools/cli/ghtml.giz` `aligned`), and the code of a hole that went to another line is found by its text; every
  place the compiler gives is shown at its name in the file, and an error the file has no name for at its line
  (`placeOf`, which `giz check` uses too).
- Open buffers invalidate the affected contexts. Their checked closure can share one outline.
- When a document closes, its overlay is discarded, and the remaining documents are read from
  disk again.
- A maximum of 128 documents can be open. Their combined buffers must fit the source capacity
  of the compiler.
- Document versions are signed LSP integers. Stale changes are ignored.
- Only local `.giz` and `.ghtml` file URIs are admitted, with percent decoding and rejection of canonical-path
  collisions.
- Checks stay synchronous. These operations are read-only, so they need no edit transaction.
- Before it handles a message, the server reads every message that has already come. A change that a newer change of
  the same document replaces, with no request between them, is applied but not checked. A request that a later
  `$/cancelRequest` names gets the error RequestCancelled (-32800).

### VS Code

The extension is in `tools/vscode`, and each toolchain release carries it as `share/gizlang/vscode/gizlang.vsix`.
To build it from a checkout:

```sh
cd tools/vscode
npm install
npm run package
code --install-extension gizlang-0.6.0.vsix
```

In a `.ghtml` file, completion and hover outside the Gizlang code also ask VS Code's HTML and CSS features, through a
virtual document that keeps that language and blanks the rest (`src/embedded.ts`). What a position is, that document's
text and the end tag that a typed `>` of a start tag adds come from the server (`gizlang/place`, `gizlang/embedded`,
`gizlang/endTag`). Emmet works.

The extension keeps no second copy of a rule of the toolchain: the Test Explorer reads `giz test --json`, the debug
adapter is `giz debug --dap`, and every reading of `.ghtml` markup is the server's. The
[editors guide](../guides/editors.md) has its use and settings and the setup of other editors.

### Test

Build the server before you run `bin/gizlang test tools/lsp`. The test starts that binary and
drives a complete framed session through pipes. The test and the launcher inherit `GIZLANG_BUILD`.

## Debugger

The [debugging guide](../guides/debugging.md) shows how to debug. This section is how it
works.

`giz build --debug FILE` builds the program at -O0 with DWARF for its Gizlang sources: line tables, a subprogram
for each function, and the arguments and locals with their types (`tools/cli/debuginfo.giz`).
The IR goes to the link with a mark that names its folder and entry (`debugMark`). The link splits it into units as it
splits any program, adds each unit's own metadata (`markedFiles`, `withDebugInfo`), and compiles and caches the units in
parallel. A gizdb debug build takes about 75 s cold and 15 s after an edit (it was over 15 minutes as one module).

`giz debug` (`tools/cli/debug.giz`) is the one debug engine of every client. It builds into the store, under a folder
named by the hash of the source's full path, so two files with one name in two folders are two programs. The engine is
gdb (`gdb -i=dap`) or lldb-dap; Gizlang owns the DWARF, not a debugger.

- `--dap` relays the Debug Adapter Protocol between the client and the debugger, in the framing of
  `tools/cli/frames.giz` that `giz lsp` uses too. It rewrites the `program` of a `launch` of a `.giz` file to its
  build. gdb 15 starts the program when it receives `launch`, before the client sends the breakpoints, so the adapter
  holds `launch` until `configurationDone`. Its relay rewrites the `variables` response of each scope of a frame
  (registers aside) with the one view of values below; its own requests take numbers above any client's
  (`ENGINE_SEQ`), so their responses stay in the adapter.
- Any other run is a session, a client of the same protocol (`session`). Its requests come from one place each: the
  `--break` and `--eval` of a scripted run, or a line of standard input (a DAP request as JSON with `--json`, a short
  command at a terminal, which becomes the same request; any other line is the debugger's own command through
  `evaluate` in the `repl` context). At each `stopped` event it asks for the stack trace, the scopes (without
  registers) and the variables of the top frame with a source; frames without a source (the runtime's entry) are left
  out. `--json` writes DAP messages; a terminal gets the same bodies as text.
- Values have one view (`shown`): a record by its fields, and a `string`, `bytes` or `Vec`, which the DWARF describes as
  `{data, length}`, by its items, read with `evaluate`. gdb 15 cannot show a DWARF array with a dynamic data location
  (DW_AT_data_location) as a field or an item, so the DWARF does not describe one. A union is `{kind, cases}` in the
  DWARF: its tag as an enumeration of the case names, and a C union of one structure for each case
  (`debuginfo.giz` `variants`, from the compiler's `; giz.union` line); the view shows the case `kind` names. Every
  client gets this view.
- Every function that leaves with a fault calls `gizlang_fault_frame` before it releases its frame
  ([compiler](compiler.md)), so a function breakpoint there stops at the fault with its locals. The failing function's
  callers call it too as the fault leaves them: a stop whose stack is the last fault stop's without its top frame goes
  on with no report. `setFunctionBreakpoints` of a client keeps this one.
- `--attach PID` debugs a running program: `attach` takes the PID, and gdb's `stopped` event of the attach is the first
  stop. gdb 15 answers `attach` before it knows, and does not report a refusal, so the session checks the process's
  `TracerPid` after `configurationDone` (`traced`) and says why (`attachFailed`). Without `--break` each thread is
  reported once, then the session detaches.
- A session ends: after 100 stops, at the end of standard input, or after `--timeout` (the debugger is killed; with
  `--attach` it is asked to detach).

`tests/tools/debug` checks the metadata, the binary's DWARF, `giz debug --json` and `--dap` (its values too) against a small adapter
(`adapter.giz`), a session for an agent under gdb: requests on standard input, a condition, Gizlang values and the
stop at a fault, and `--attach` (a stop of a program that allows its tracer, and the refusal under `ptrace_scope` 1;
skipped under 2 and 3). `tests/tools/vscode/manifest.test.giz` checks the debugger contribution.

## Private native release construction

The source-checkout entry has a private construction adapter. Its source and specifications are implemented.

### Construct a candidate

Run the adapter through the script command, with the normal source-launcher environment and a
private request file:

```sh
GIZLANG_BUILD=/absolute/private/build bin/gizlang tools/distribution/build.giz /absolute/private/request.json
```

The request uses the release metadata object of `tools/distribution/release.giz`. There is no
other release schema.

```json
{
  "operation": "construct",
  "source": "/absolute/source/gizlang",
  "output": "/absolute/private/candidate-payload",
  "metadataOutput": "/absolute/private/candidate.unsigned.json",
  "release": "INSERT_THE_EXISTING_RELEASE_METADATA_OBJECT_HERE",
  "inputs": {
    "libexec/llvm/clang": "/absolute/reviewed/clang"
  }
}
```

This excerpt shows only the placement of the fields. To make a real request:

1. Replace the `release` placeholder with the actual metadata object.
2. Put every prebuilt backend, runtime and sysroot input from its `files` in `inputs`. Each
   key is an exact payload path. Each value is an explicitly reviewed absolute source file.
3. Get the sizes and hashes from the release artifact audit. Never invent them.

Rules:

- `release.files` contain only pinned prebuilt inputs.
- Generated payload paths must not be in the input mapping.
- Every source must agree with its `File` size and SHA-256 before construction accepts it.
- The Builder owns the target layout, the generated SDK, compiler and tool artifacts, compiler
  semantics and linking.
- The request is a regular UTF-8 file, limited by `Release.MOST_METADATA`, and parsed with
  SDK `Json.parseUnique`. Input mapping, target and `File` admission stay the contracts of the
  Builder and Release owners.

Environment and output:

- `Common.environment(true)` stays the one owner of the root, build, cache, compiler and
  CLI identities.
- Construction requires `distribution.none`, an explicit source root that agrees, absolute
  tool, cache and build paths, and existing private output parents.
- The output and the metadata must not exist, and must be physically outside the source
  checkout. The metadata also stays outside the payload.
- The metadata file uses the atomic publication of the SDK that does not replace. Thus
  existing or concurrent outputs cannot be overwritten.
- A failed build can leave its private candidate for inspection. Use new output paths. Do not
  use an incomplete candidate again.

The adapter gives machine JSON with `signed:false` and `verified:false`. It writes only the
unsigned canonical `Release.metadata` to `metadataOutput`.

- The release's `evidence` digest names the candidate's build record. It is an input of the release identity.
- Signing, an installer bound to the signed envelope and public publication have their own owners.

### Construct an installer

After the signed envelope exists, the same private script accepts `operation:"installer"`:

```sh
GIZLANG_BUILD=/absolute/private/build bin/gizlang tools/distribution/build.giz /absolute/private/installer-request.json
```

```json
{
  "operation": "installer",
  "source": "/absolute/private/source-checkout",
  "output": "/absolute/private/gizlang-installer",
  "candidate": {
    "root": "/absolute/private/payload",
    "metadata": "/absolute/private/unsigned-release.json"
  },
  "envelope": "/absolute/private/signed-envelope.json",
  "binding": {
    "target": "x86_64-unknown-linux-gnu",
    "product": "toolchain",
    "origin": "https://gizstack.com/",
    "signedMetadataSha256": "<exact SHA-256 of signed-envelope bytes>",
    "trusted": [{ "id": "<reviewed release key id>", "publicKey": "<64 lowercase hex characters>" }],
    "httpsAuthority": "/absolute/reviewed/public-ca.pem"
  }
}
```

The placeholders are not admissible on purpose. Supply the actual signed envelope digest and the
public release keys.

- The candidate metadata is the unsigned `Release.metadata` of the earlier construction. It is
  not a second manifest.
- The adapter reads the candidate metadata (maximum 2 MiB), the signed envelope bytes (maximum
  4 MiB) and the public CA bytes (maximum 65,536 bytes) through `Dir.readBounded`. Then it
  gives admission and construction to their owners.
- The output must not exist. It must be outside the source and the candidate, and separate
  from all request inputs.
- Both operations use `Common.environment(true)` and the same request parser and path admission.

A successful installer output is machine JSON with `operation:"installer"`,
`status:"constructed"`, `signed:false`, `verified:false`, and
`installer:{source:<absolute output>,file:<existing Release.File JSON>}`.

- You can give its observed path, hash, size and executable pin directly to the private
  publication owner. Construction does not approve that publication.
- It never signs, makes a catalog, changes download readiness, or certifies native or OS acceptance.
- The flags refer to the installer artifact. The flags do not deny the authenticated release envelope that was an input.

### Installer trust

`Builder.constructInstaller(env, binding, candidate, signedMetadata, output)` authenticates the
exact signed envelope through `Installer.admitted`. It compares the canonical `Release.metadata`
identity with the constructed candidate.

- `Binding.httpsAuthority` contains the reviewed public PEM CA bytes. They are embedded with
  the public release keys and the immutable envelope digest.
- `Installer.httpsAuthoritySha256` identifies those exact bytes. `Release.trustedKeysSha256`
  identifies the canonical public key set.
- Arguments at run time cannot change either trust source.
- Metadata and every payload request use the same explicit HTTPS trust, independently of the
  certificate stores of the host.

### Installer link

- Installer construction copies candidate bytes through `Native.auditTo` into private pinned snapshots.
- It then uses the native link owner with the candidate backend, sysroot, startup, SDK and
  runtime, and the system libraries from `Common.sdkLibraryInputs`.
- It does no host lookup of `-lssl`, `-lcrypto`, `-lsqlite3` or a separate `-luv`.
- The final private installer output is published without replacement, through the atomic file owner.

### Installed parts

An install unpacks only the core of a release. `Native.partOf` names the part of each release file; the
publisher and the installer of one revision share it, so the signed release names no part.

| Part | Files | Fetched by |
| --- | --- | --- |
| core | the programs, shared objects and interfaces | the install |
| `native` | the LLVM programs and their libraries, a target's archives and objects, its sysroot and clang's resources | the first command that runs clang or links (`nativeRoot`) |
| `python` | CPython's library and libgizpython | the first Python program |
| `ai-media`, `ai-train` | their tool plugins in `lib/gizlang/tools` | the first `giz ai` command (`runToolPlugin`) |

- A release is published as its whole archive `DIGEST.tar.zst` and as one archive per part,
  `DIGEST.core.tar.zst` and `DIGEST.PART.tar.zst` (`Release.partArchive`). DIGEST is the SHA-256 of the signed
  envelope. Installers before parts download the whole archive.
- The install writes `source.json` in the version folder: the signed envelope, its trusted keys and the HTTPS
  origin and authority of the install.
- `Install.ensurePart` authenticates that envelope again. It fetches the part's archive over HTTPS only and
  accepts exactly the part's signed files (no other entry, no link, a bounded size). It publishes them as
  `versions/ID@PART` without replacement. The executable bit comes from the signed list.
- Every fetch holds the install lock (`Stream.lockWait`). A second fetch of a part waits and then uses the first
  one's folder; a fetch removes the stages that a crashed fetch left.
- A published part is used with no network. A failed fetch prints the part, its size and the cause, and the
  command stops.
- A candidate or a whole-archive install holds every part in its version folder. `partRoot` then returns that
  folder.
- `tools/cli/ar.giz` writes every archive that a release ships and that the CLI makes, with the index that ld64.lld
  and the COFF linker need. So no release ships llvm-ar.


### Specifications

- `tests/tools/distribution/build.test.giz` specifies strict inputs, consistency of mapping
  and pins, explicit installer authority, key and path fields, private root separation, and
  refusal in an installed environment.
- `tests/runtime/system/publication/run.giz` specifies atomic file conflicts, cleanup after a
  failed stream, unchanged ordinary replacement, and tree publication.
- These specifications have not run yet.
