# Compiled untyped JavaScript: the premise, and a first speed check

The measurements that compiled untyped JavaScript
asks for first. Experiment A measures the premise on the most downloaded npm packages: how often real
code uses dynamic features, and how monomorphic its inline caches are when its own tests run.
Experiment B asks whether code specialized ahead of time from that feedback beats V8 (Node) and Bun on
real package functions. Measured on 2026-10-12 and 2026-10-13.

| Setting | Value |
| --- | --- |
| Machine | a build host: AMD Ryzen 9 7945HX (16 cores, 32 threads), 62 GB, Ubuntu 24.04 |
| Node | 24.21.0 LTS (V8 13.6.233.17), official tarball |
| Bun | 1.4.3, official release zip |
| Gizlang | commit 33718af (exported with `git archive`, toolchain built on a build host), clang 18.1.3, `-march=native` |
| Isolation | the npm code ran as a separate unprivileged user (`jsbench`) without access to other homes |

## Summary

| Question | Result |
| --- | --- |
| Functions that use a feature the roadmap leaves to V8 (eval, new Function, with, Proxy, prototype writes) | 6 of 3,451 (0.2%), in 4 of 50 packages |
| Functions with any listed dynamic feature (also Reflect, arguments.callee, defineProperty on non-literals, keyed writes with a non-constant name) | 167 (4.8%); 141 functions have keyed writes `obj[k] = v` |
| Executed inline-cache sites that end monomorphic | 83.9% of sites; 67.6% weighted by execution count |
| The same, when V8 string representations, maps with the same property names and objects under construction count as one shape | 90.2% of sites; 89.3% weighted |
| Packages with types | 49 of 50: 28 bundle `.d.ts`, 21 have `@types/*`, 1 has none |
| Warm, specialized Gizlang against Node / Bun | 1.3–13x faster than Node, 1.1–10x faster than Bun on three package functions; 19–25x slower than both when the regex runs on today's `gizlang:regex` |
| Cold | process start 2.1 ms against 17.7 ms (Node) and 6.9 ms (Bun); Gizlang's first call costs what a warm call costs (0.1–0.6 ms); Node's first calls take 1.4–6.5 ms and Bun's 1.3–4.8 ms, timed in-process |

## Experiment A: the premise

### The set

- Candidates: the 200 packages of [candidates.txt](candidates.txt), well-known packages that we listed,
  ranked by their npm downloads of the last week (`api.npmjs.org`). npm has no list of the top packages, so
  this is the top of our candidate pool, not of the whole registry.
- Each was cloned at the commit of its latest release (`gitHead`, else the tag of the version).
- Kept: JavaScript source with a test suite that runs on Node 24. Excluded on the way: TypeScript source
  (lru-cache, minimatch, glob, ajv, uuid, yargs-parser, js-yaml 5, path-to-regexp 8, cookie 2, mime 4,
  rimraf, mkdirp, diff, entities and others; they ship types already), wasm (source-map), data only
  (mime-db, color-name, emoji-regex), a monorepo without a package test (eslint-visitor-keys), no tests
  (tslib), and test runners that no longer load on Node 24 (json5 and inherits use the `esm` loader).
  The 50 are the most downloaded of the rest (`packages.json` has their test commands).
- The code measured is what npm installs: the `.js`, `.cjs` and `.mjs` files of `npm pack` (without
  `*.min.js`). For acorn it is the built `acorn/dist` that its tests load.

### Method

- [premise.giz](premise.giz) runs each step. The numbers here were taken with the Node scripts it replaced
  (acorn 8 for the static scan); on the same inputs it gives their output.
- **Static** (`scan`, with the VM's parser `gizvm:jsparse`): each feature is charged to the innermost
  function. The parser has no `with` statement, so a file with one counts as a parse error; no function of
  the 50 packages uses it. Features: direct `eval`, `Function(...)` and `new Function`, `with`, `Proxy`, prototype writes (`__proto__ =`,
  `Object.setPrototypeOf`, `Reflect.setPrototypeOf`), any `Reflect.*`, `arguments.callee`,
  `Object.defineProperty(ies)` on a target that is not a literal, and computed writes `o[k] = v`, `o[k]++`
  with a non-constant key. A computed write whose key is a numeric loop counter, `x.length`, `n++` or
  arithmetic is counted apart as index-like (array stores).
- **Dynamic** (`run` and `ic`): the package's own tests run once with
  `--log-ic --log-maps --no-lazy-feedback-allocation` (every executed function gets a feedback vector) and
  `NODE_V8_COVERAGE`. The flags reach child processes through a `node` wrapper on `PATH` and a preload that
  adds them to `spawn(process.execPath, ...)` ([wrap/node](wrap/node), [icflags.cjs](icflags.cjs)).
- An IC event is mapped from its code address to its script through the `code-creation` and `code-move`
  events. A site is (file, line, column, IC kind) in a published file. Its state is the last state in each
  isolate (1 and ^ monomorphic, P polymorphic, N megamorphic), the worst over the isolates.
- The weight of a site is the V8 block-coverage count of the innermost block that holds it, summed over
  the processes.
- Why a site is not monomorphic comes from the maps it saw: their instance types (`map-details`) and their
  property names, rebuilt from the `map` transition events (Transition and CopyAddDescriptor add a name;
  InitialMap starts empty; Deprecate, Normalize and generalizations keep the names).
- **Types** (`select` and `run`): bundled when the manifest has `types`/`typings` or the
  pack has a `.d.ts`; else `@types/NAME` when the registry has it.

### Per package

| # | Package | Weekly downloads (M) | Tests | Functions | V8-only features | Any listed feature | IC sites | Mono | Poly | Mega | Mono, weighted | Types |
| ---: | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | semver 7.8.5 | 877 | pass | 131 | 0 | 2 | 9035 | 97.1% | 2.5% | 0.4% | 96.0% | @types |
| 2 | ansi-styles 7.0.0 | 699 | pass | 15 | 0 | 1 | 83 | 90.4% | 6.0% | 3.6% | 53.0% | bundled |
| 3 | debug 4.4.3 | 585 | pass | 40 | 0 | 4 | 185 | 85.9% | 11.9% | 2.2% | 72.6% | @types |
| 4 | ms 2.1.3 | 559 | pass | 5 | 0 | 0 | 21 | 81.0% | 19.0% | 0.0% | 73.3% | @types |
| 5 | commander 15.0.0 | 540 | ran, exit 1 | 297 | 0 | 5 | 1485 | 68.5% | 25.3% | 6.2% | 44.8% | bundled |
| 6 | strip-ansi 7.2.0 | 532 | pass | 1 | 0 | 0 | 2 | 100.0% | 0.0% | 0.0% | 100.0% | bundled |
| 7 | string-width 8.3.0 | 530 | pass | 9 | 0 | 0 | 35 | 60.0% | 37.1% | 2.9% | 50.1% | bundled |
| 8 | picomatch 4.0.7 | 526 | pass | 73 | 0 | 2 | 728 | 64.3% | 20.7% | 15.0% | 38.6% | @types |
| 9 | ansi-regex 6.4.0 | 514 | pass | 1 | 0 | 0 | 2 | 50.0% | 50.0% | 0.0% | 50.0% | bundled |
| 10 | chalk 6.0.1 | 499 | pass | 53 | 2 | 8 | 243 | 83.1% | 9.5% | 7.4% | 51.8% | bundled |
| 11 | wrap-ansi 10.0.2 | 451 | pass | 47 | 0 | 1 | 233 | 79.4% | 11.2% | 9.4% | 79.8% | bundled |
| 12 | supports-color 11.0.0 | 407 | pass | 9 | 0 | 0 | 59 | 94.9% | 5.1% | 0.0% | 95.0% | bundled |
| 13 | which 7.0.0 | 371 | pass | 8 | 0 | 0 | 588 | 99.8% | 0.2% | 0.0% | 99.8% | @types |
| 14 | escape-string-regexp 5.0.0 | 369 | pass | 1 | 0 | 0 | 2 | 50.0% | 50.0% | 0.0% | 50.0% | bundled |
| 15 | readable-stream 4.8.0 | 364 | pass | 490 | 1 | 17 | 2349 | 77.4% | 14.1% | 8.5% | 67.7% | @types |
| 16 | json-schema-traverse 1.0.0 | 343 | pass | 26 | 0 | 1 | 306 | 86.6% | 1.3% | 12.1% | 72.5% | bundled |
| 17 | color-convert 3.1.3 | 342 | pass | 64 | 0 | 2 | 442 | 80.3% | 10.0% | 9.7% | 60.5% | bundled |
| 18 | find-up 8.0.0 | 330 | pass | 13 | 0 | 0 | 118 | 83.1% | 8.5% | 8.5% | 66.7% | bundled |
| 19 | glob-parent 6.0.2 | 329 | pass | 3 | 0 | 0 | 15 | 66.7% | 33.3% | 0.0% | 54.3% | @types |
| 20 | safe-buffer 5.2.1 | 325 | pass | 6 | 0 | 1 | 15 | 93.3% | 0.0% | 6.7% | 53.8% | bundled |
| 21 | locate-path 8.0.0 | 323 | pass | 6 | 0 | 0 | 29 | 65.5% | 0.0% | 34.5% | 61.3% | bundled |
| 22 | p-locate 7.0.0 | 321 | pass | 6 | 0 | 0 | 22 | 72.7% | 13.6% | 13.6% | 75.4% | bundled |
| 23 | path-key 4.0.0 | 320 | pass | 2 | 0 | 0 | 10 | 80.0% | 20.0% | 0.0% | 74.1% | bundled |
| 24 | has-flag 5.0.1 | 317 | pass | 1 | 0 | 0 | 3 | 100.0% | 0.0% | 0.0% | 100.0% | bundled |
| 25 | iconv-lite 0.7.3 | 311 | pass | 126 | 0 | 11 | 1081 | 87.5% | 8.0% | 4.4% | 40.5% | bundled |
| 26 | mime-types 3.0.2 | 289 | pass | 9 | 0 | 1 | 77 | 61.0% | 7.8% | 31.2% | 33.6% | @types |
| 27 | ws 8.22.0 | 288 | pass | 189 | 0 | 32 | 1902 | 74.1% | 19.7% | 6.2% | 88.2% | @types |
| 28 | p-limit 7.3.3 | 276 | pass | 22 | 0 | 2 | 46 | 95.7% | 4.3% | 0.0% | 99.7% | bundled |
| 29 | is-fullwidth-code-point 5.1.0 | 270 | pass | 1 | 0 | 0 | 2 | 100.0% | 0.0% | 0.0% | 100.0% | bundled |
| 30 | string_decoder 1.3.0 | 267 | ran, exit 2 | 18 | 0 | 0 | 127 | 91.3% | 8.7% | 0.0% | 75.9% | none |
| 31 | shebang-command 2.0.0 | 264 | pass | 1 | 0 | 0 | 10 | 90.0% | 10.0% | 0.0% | 89.5% | @types |
| 32 | shebang-regex 4.0.0 | 264 | pass | 0 | 0 | 0 | 0 | -% | -% | -% | - | bundled |
| 33 | isarray 2.0.5 | 262 | pass | 1 | 0 | 0 | 4 | 100.0% | 0.0% | 0.0% | 100.0% | @types |
| 34 | picocolors 1.1.1 | 248 | pass | 6 | 0 | 0 | 56 | 94.6% | 5.4% | 0.0% | 33.6% | bundled |
| 35 | hasown 2.0.4 | 241 | pass | 6 | 0 | 0 | 18 | 94.4% | 5.6% | 0.0% | 94.4% | bundled |
| 36 | resolve 1.22.13 | 238 | pass | 448 | 0 | 14 | 1610 | 95.4% | 1.1% | 3.5% | 74.8% | @types |
| 37 | estraverse 5.3.0 | 230 | pass | 37 | 0 | 2 | 178 | 89.3% | 5.1% | 5.6% | 90.6% | @types |
| 38 | cross-spawn 7.0.6 | 227 | pass | 16 | 0 | 0 | 52 | 92.3% | 5.8% | 1.9% | 94.0% | @types |
| 39 | punycode 2.3.1 | 222 | pass | 14 | 0 | 1 | 50 | 68.0% | 28.0% | 4.0% | 54.8% | @types |
| 40 | negotiator 1.1.0 | 219 | pass | 53 | 0 | 0 | 309 | 70.9% | 27.8% | 1.3% | 73.5% | @types |
| 41 | function-bind 1.1.2 | 218 | pass | 51 | 1 | 2 | 181 | 100.0% | 0.0% | 0.0% | 100.0% | @types |
| 42 | argparse 3.0.2 | 217 | pass | 242 | 0 | 13 | 2112 | 65.0% | 12.2% | 22.8% | 55.5% | bundled |
| 43 | graceful-fs 4.2.11 | 213 | ran, exit 1 | 105 | 2 | 9 | 254 | 75.2% | 24.8% | 0.0% | 87.7% | @types |
| 44 | acorn 8.19.0 | 207 | pass | 729 | 0 | 30 | 4556 | 75.4% | 21.4% | 3.3% | 43.6% | bundled |
| 45 | get-intrinsic 1.3.0 | 206 | pass | 46 | 0 | 3 | 278 | 95.0% | 2.2% | 2.9% | 82.2% | @types |
| 46 | es-errors 1.3.0 | 205 | pass | 1 | 0 | 0 | 17 | 100.0% | 0.0% | 0.0% | 100.0% | bundled |
| 47 | has-symbols 1.1.0 | 204 | pass | 10 | 0 | 2 | 50 | 98.0% | 2.0% | 0.0% | 98.4% | bundled |
| 48 | statuses 2.0.2 | 201 | pass | 7 | 0 | 1 | 36 | 91.7% | 2.8% | 5.6% | 74.1% | @types |
| 49 | gopd 1.2.0 | 199 | pass | 3 | 0 | 0 | 13 | 100.0% | 0.0% | 0.0% | 100.0% | bundled |
| 50 | is-glob 4.0.3 | 196 | pass | 3 | 0 | 0 | 34 | 94.1% | 0.0% | 5.9% | 99.1% | @types |

"V8-only features" and "Any listed feature" count functions; the second leaves out index-like writes.
Tests: commander fails 26 of 1,373 tests only under the instrumentation (tests that spawn Node and read
its output); graceful-fs (1 of 18, a missing-cwd case) and string_decoder (its harness rejects the
globals of Node 24) fail without it too. All three ran their tests to the end.

### Aggregate

| Measure | Value |
| --- | ---: |
| Functions (static) | 3451 |
| Functions with a V8-only feature (eval, new Function, with, Proxy, prototype writes) | 6 (0.2%) |
| Functions with any listed feature except index-like keyed writes | 167 (4.8%) |
| Functions with any listed feature, index-like keyed writes included | 197 (5.7%) |
| Median package: share of functions with a V8-only feature | 0.0% |
| Median package: share with any listed feature except index-like writes | 1.5% |
| IC sites (executed, in published files) | 29063 |
| Monomorphic / polymorphic / megamorphic sites | 83.9% / 10.9% / 5.2% |
| Same, weighted by execution count (29063 sites with a count) | 67.6% / 24.4% / 8.0% |
| Median package: monomorphic share of sites / weighted | 87.5% / 74.1% |
| Monomorphic once string representations, same-name maps and objects under construction count as one shape | 90.2% (weighted 89.3%) |
| Non-monomorphic sites with only string maps (V8 string representations: one type in a compiled program) | 552 (11.8%; weighted 12.5%) |
| Non-monomorphic sites with only array maps (elements kinds: small integer, double, any) | 305 (6.5%; weighted 5.6%) |
| Non-monomorphic sites with one map and many keys (a keyed access on one object) | 184 (3.9%; weighted 3.7%) |
| Non-monomorphic sites with several maps of one instance type with the same property names in the same order (V8 field representations, deprecation, prototypes) | 284 (6.1%; weighted 1.1%) |
| Non-monomorphic sites with several maps of one instance type whose property names are prefixes of one list (an object seen during its construction) | 979 (21.0%; weighted 53.3%) |
| Non-monomorphic sites with several object shapes of one instance type with different property names | 1774 (38.0%; weighted 15.9%) |
| Non-monomorphic sites with several maps of one instance type whose property names the log does not give | 326 (7.0%; weighted 2.9%) |
| Non-monomorphic sites with several instance types (for example string and object, or object and function) | 261 (5.6%; weighted 5.0%) |
| Packages whose own tests pass under the instrumentation | 47 of 50 |
| Types: bundled .d.ts / @types only / none | 28 / 21 / 1 |

Functions with each feature (static, of 3451):

| Feature | Functions | Share |
| --- | ---: | ---: |
| eval | 0 | 0.0% |
| newFunction | 1 | 0.0% |
| with | 0 | 0.0% |
| proxy | 0 | 0.0% |
| protoWrite | 5 | 0.1% |
| reflect | 2 | 0.1% |
| argumentsCallee | 1 | 0.0% |
| defineProperty | 22 | 0.6% |
| dynWriteKeyed | 141 | 4.1% |
| dynWriteIndex | 38 | 1.1% |

IC sites by kind (all 50 packages):

| Kind | Sites | Mono | Poly | Mega | Mono, weighted |
| --- | ---: | ---: | ---: | ---: | ---: |
| LoadIC | 16266 | 78.5% | 15.3% | 6.2% | 59.2% |
| StoreIC | 4584 | 86.0% | 10.7% | 3.2% | 84.0% |
| KeyedLoadIC | 4203 | 89.9% | 4.0% | 6.1% | 71.0% |
| KeyedStoreIC | 2893 | 96.5% | 0.5% | 2.9% | 83.2% |
| LoadGlobalIC | 799 | 100.0% | 0.0% | 0.0% | 100.0% |
| StoreInArrayLiteralIC | 318 | 99.1% | 0.9% | 0.0% | 96.1% |

- The six functions with a V8-only feature: chalk `source/index.js:52` and `:172` (setPrototypeOf on
  the chained builder), readable-stream `lib/ours/primordials.js:78`, graceful-fs `polyfills.js:98` and
  `:128` (setPrototypeOf on patched fs functions), and function-bind `implementation.js:42`
  (`Function` to make a bound function of the right arity).
- Weighted numbers pool all calls, so the busiest suites lead them: readable-stream holds 33% of the
  non-monomorphic weight, acorn 31%, argparse 11%, wrap-ansi 9%. The median package is given beside the
  pooled share.
- The hottest non-monomorphic site, readable-stream `readable.js:101` (`this.state & bit`), sees a
  `ReadableState` with only `state` set and the finished one: its getter runs inside the constructor.
  This is the "objects under construction" row: 53% of the non-monomorphic weight.
- Tests are a proxy for production feedback. They pass varied options and edge cases on purpose, so they
  likely show more polymorphism than an application does.

## Experiment B: specialized ahead of time against V8 and Bun

### The functions and inputs

Three hot, pure functions of real packages, in different styles:

| Package (weekly downloads) | Function | Style | Input (one call of the workload) |
| --- | --- | --- | --- |
| fast-deep-equal 3.1.3 (176M) | `equal(a, b)` | recursive walk of objects and arrays | two `equal` calls on two lists of 2,000 user records (8 fields, a nested address, 1–4 tags); every 50th record has a 9th field, a second shape; the second pair differs in the record compared last |
| ms 2.1.3 (559M) | `ms(string)`, `ms(number)`, `ms(number, {long: true})` | regex, number parsing and formatting | parse 1,000 duration strings (`"123"`, `"1.5h"`, `"-3s"`, `"10 minutes"`, `"7D"`), format 1,000 numbers, half long |
| cookie 0.7.2 (110M; cookie 1 and 2 are TypeScript) | `parse(header)` | string scan, `decodeURIComponent`, object with dynamic keys | parse 200 `Cookie` headers of 5–25 pairs: quoted, percent-encoded JSON, spaces, repeated names, 1 in 50 malformed `%` |

- [b/bench.mjs](b/bench.mjs) requires the packages from npm unmodified. The inputs come from LangArena's
  generator (the LCG of [helper.giz](../langarena/helper.giz)), so [b/bench.giz](b/bench.giz) builds the
  same ones. The checksums of Gizlang, Node and Bun agree (see the end of the tables).
- [b/bench.giz](b/bench.giz) is what the compiler would make mechanically from the feedback, done by hand:
  - The same steps and the same allocations. Only what the observed types prove is gone. For
    fast-deep-equal the shape guard proves the constructor, `valueOf`, `toString`, key-count and
    `hasOwnProperty` checks, and the two `Object.keys` arrays per object, which do not escape. The fields
    are compared in the reverse key order of the original loop.
  - For ms and cookie, `typeof` is decided at the call site. `cookie.parse` builds a `Map<string, string>`
    where JavaScript builds an object with dynamic keys. Strings are checked one-byte: the inputs are ASCII.
  - Each function has a generic fallback for inputs that break its guard: the other record shape, mixed
    shapes, a non-string or empty argument to `ms`, a custom `decode` and a non-string for cookie.
    `bench check` runs them.
  - The `ms` regex literal is compiled twice: by hand into the DFA an ahead-of-time regex compiler would
    emit (`ms`), and with today's `gizlang:regex`, compiled once at start (`ms-libregex`).
- `fast-deep-equal-hand` is the same specialization written in JavaScript and run on Node and Bun. It
  separates what the specialization saves from what native code saves.

### Method

[b/run.giz](b/run.giz) runs the three engines alternately, with the order rotated each round, pinned to
CPUs 30 and 31 (two physical cores) with `taskset`.

- Warm: one process per workload, which runs it 1 s untimed and then 2 s timed. 7 rounds.
- Cold: the wall time of a process that only starts and loads the packages (`start`), that also builds
  the inputs (`none`), and that also calls one workload once (`once W`). 31 rounds. The first call is
  `once W` minus `none` in the same round. Node and Bun also time the first call in-process with
  `performance.now()`.

### Results

The third run (load average 6–12 from other builds on a build host):

Warm: microseconds per workload call, median of 7 processes (min–max).

| Workload | Gizlang | Node | Bun | Node / Gizlang | Bun / Gizlang |
| --- | ---: | ---: | ---: | ---: | ---: |
| fast-deep-equal | 112.8 (107.9–123.0) | 1511.5 (1323.7–1763.7) | 1127.4 (1036.3–1242.4) | 13.39 | 9.99 |
| fast-deep-equal-hand | 112.8 (107.9–123.0) | 180.0 (152.0–200.9) | 148.6 (137.8–150.2) | 1.59 | 1.32 |
| ms | 98.5 (94.2–100.5) | 139.9 (122.1–154.7) | 163.9 (130.1–247.1) | 1.42 | 1.66 |
| ms-libregex | 3161.1 (3058.1–3187.9) | 139.9 (122.1–154.7) | 163.9 (130.1–247.1) | 0.04 | 0.05 |
| cookie | 634.1 (595.2–691.6) | 1208.7 (832.5–1658.7) | 876.6 (730.8–1249.6) | 1.91 | 1.38 |

Cold: milliseconds of wall time, median of 31 processes (min–max). First call = (once W) − (none), per round.

| Measure | Gizlang | Node | Bun |
| --- | ---: | ---: | ---: |
| Process start (load the packages, exit) | 2.06 (1.5–3.8) | 17.67 (16–33) | 6.90 (5.3–9.2) |
| Start and build the inputs | 5.36 (4.9–6.6) | 34.33 (27–56) | 12.21 (11–24) |
| First call: fast-deep-equal | 0.09 (-1.1–1.7) | 11.88 (5.0–20.7) | 3.12 (0.6–14.8) |
| First call: ms | 0.06 (-1.3–1.4) | 7.11 (-18.9–14.5) | 1.14 (-8.8–16.8) |
| First call: ms-libregex | 2.76 (1.9–3.4) | - | - |
| First call: cookie | 0.38 (-0.9–1.3) | 8.61 (-14.6–17.5) | 4.32 (-7.8–26.4) |
| First call in-process (performance.now): fast-deep-equal | - | 5.56 (4.2–13.0) | 2.78 (2.3–7.7) |
| First call in-process (performance.now): ms | - | 1.35 (1.0–6.6) | 1.27 (1.0–1.9) |
| First call in-process (performance.now): cookie | - | 6.50 (4.0–10.1) | 4.75 (3.1–12.3) |

Checksums: gizlang fast-deep-equal = 1; gizlang ms = 881737291666385.1 612493347; gizlang ms-libregex = 881737291666385.1 612493347; gizlang cookie = 2286 2967163845; node fast-deep-equal = 1; node fast-deep-equal-hand = 1; node ms = 881737291666385.1 612493347; node cookie = 2286 2967163845; bun fast-deep-equal = 1; bun fast-deep-equal-hand = 1; bun ms = 881737291666385.1 612493347; bun cookie = 2286 2967163845

The medians of the three runs (load average 4–5 in the first two):

| Workload | Run | Gizlang µs | Node µs | Bun µs | Node / Gizlang | Bun / Gizlang |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| fast-deep-equal | 1, 2, 3 | 107.8, 107.5, 112.8 | 1,263, 1,314, 1,512 | 1,017, 1,064, 1,127 | 11.7, 12.2, 13.4 | 9.4, 9.9, 10.0 |
| ms | 1, 2, 3 | 95.3, 95.1, 98.5 | 123.2, 127.0, 139.9 | 136.3, 134.2, 163.9 | 1.29, 1.34, 1.42 | 1.43, 1.41, 1.66 |
| ms-libregex | 1, 2, 3 | 3,029, 3,060, 3,161 | as ms | as ms | 0.04 | 0.04–0.05 |
| cookie | 1, 2, 3 | 595, 598, 634 | 880, 839, 1,209 | 705, 682, 877 | 1.48, 1.40, 1.91 | 1.18, 1.14, 1.38 |

Process start: Gizlang 2.19, 2.09, 2.06 ms; Node 17.91, 17.89, 17.67 ms; Bun 7.16, 6.97, 6.90 ms.

### Where each side wins, and why

- **fast-deep-equal, 9–13x.** Most of it is the specialization, not native code. The same specialization
  in JavaScript runs at 180 µs on Node and 149 µs on Bun (8.4x and 7.6x faster than the package). Gizlang is then
  1.6x faster than Node and 1.3x faster than Bun. V8 does not reach it on its own: `equal` is one generic
  function whose `a[key]` and `Object.keys` sites see every type of the tree.
- **ms, 1.3–1.7x,** with the regex compiled ahead of time. **V8 and Bun win 19–25x** when the regex runs on
  `gizlang:regex`. That library builds its lazy DFA for each search and replays the program to find the
  groups (its header says so). V8's Irregexp and Bun's JavaScriptCore compile the literal to native code
  once. A compiler of untyped JavaScript must compile regex literals ahead of time, as `ms` does here by
  hand, or it loses on regex-bound code.
- **cookie, 1.1–1.9x.** The same scans, slices and decodes. The JavaScript side builds an object with
  dynamic keys and throws and catches in `tryDecode` for each malformed value; the Gizlang side hashes
  each key into a `Map` and returns an `Option`. This run does not split the gap between them.
- **Cold.** The Gizlang program has no warm-up: its first call costs what a warm call costs, and the
  external measure of the first call is within the noise of the process times (median 0.1–0.4 ms, the
  regex library 2.8 ms). Node's first calls take 1.4–6.5 ms in-process (7.1–11.9 ms of wall time): parsing,
  bytecode, interpretation and feedback before optimized code. Bun's take 1.3–4.8 ms in-process.
- Not measured here: whether the compiler reaches these hand-written versions mechanically. The guards,
  the fallback paths and the removal of `Object.keys` are what the design says it does; the hand port shows
  what that design can reach on these functions, not what a compiler reaches today.

## Conclusion on the premise

- Dynamic features are rare in these 50 packages: 0.2% of functions use what the roadmap leaves to V8, and
  4.8% use any listed feature, mostly keyed writes that a typed program writes as a `Map` or an array.
- Monomorphic inline caches are 84% of executed sites but 68% of executed accesses in V8's terms. Two
  thirds of the non-monomorphic accesses are V8 representation details that a compiler with one string type and
  constructor-sized shapes does not have (string representations, objects under construction, maps with
  the same names). After them, 90% of sites and 89% of accesses are monomorphic.
- The remaining tenth is real polymorphism (options objects with different fields, AST nodes, mixed
  types). It needs guards with a compiled fallback, or a specialization for each call-site type.
- Types exist for 49 of 50 packages, so boundary types are available as the design assumes.
- On the three functions, specialized native code beats Node and Bun warm and cold, but only with regex
  literals compiled ahead of time.

## Reproduce

On a build host, one time: a user for the npm code, Node and Bun in its home.

```sh
sudo useradd -m -s /bin/bash jsbench && sudo chmod 755 /home/jsbench
sudo -u jsbench -H bash -c 'mkdir -p ~/tools && cd ~/tools &&
  curl -fsSLO https://nodejs.org/dist/v24.21.0/node-v24.21.0-linux-x64.tar.xz && tar xf node-v24.21.0-linux-x64.tar.xz &&
  ln -sfn node-v24.21.0-linux-x64 node &&
  curl -fsSL -o bun.zip https://github.com/oven-sh/bun/releases/download/bun-v1.4.3/bun-linux-x64.zip && unzip -oq bun.zip'
```

Copy this folder to `/home/jsbench/bench` and run as `jsbench` there (`PATH=~/tools/node/bin:$PATH`):

```sh
# Experiment A
~/bin/premise select candidates.txt > manifests.jsonl   # downloads and manifests of the day
~/bin/premise fetch manifests.jsonl ~/pkgs > repos.jsonl # clones at the released commits
~/bin/premise run ~/tools/node/bin/node ~/pkgs ~/runs     # installs (scripts off) and logged test runs
mkdir -p ~/out/ic && ls ~/runs | xargs -P 16 -I{} sh -c '~/bin/premise ic ~/runs/{} > ~/out/ic/{}.json'
~/bin/premise scan ~/runs > ~/out/scan.json
~/bin/premise report manifests.jsonl ~/runs ~/out     # the tables above

# Experiment B
npm install --prefix ~/b --ignore-scripts fast-deep-equal@3.1.3 ms@2.1.3 cookie@0.7.2
node b/bench.mjs once ~/b                                 # checksums
~/bin/run ~/bin/bench ~/tools/node/bin/node ~/tools/bun-linux-x64/bun ~/b 31 7 30,31   # the tables above
```

The Gizlang programs are built from a gizlang checkout and copied to `~jsbench/bin/bench`, `~jsbench/bin/run` and
`~jsbench/bin/premise`:

```sh
bin/giz build bench/compiler/js/b/bench.giz -o /tmp/js-bench
bin/giz build bench/compiler/js/b/run.giz -o /tmp/js-run
bin/giz build bench/compiler/js/premise.giz -o /tmp/js-premise
/tmp/js-bench check                                       # the fallback paths
```

Raw outputs (`manifests.jsonl`, `runs/`, `out/`) are not kept in git. A rerun gets other
download counts and possibly newer releases.
