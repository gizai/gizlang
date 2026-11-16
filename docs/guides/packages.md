---
description: "Gizlang packages: the manifest, pins, dependencies, publication to a registry, offline validation and npm packages."
---
# Packages

This guide is for developers who share code between projects. It shows how to declare a package, pin its sources, add
a dependency, publish a version and check a package offline.

A Gizlang package is a folder with a `package.json` manifest. `giz init` writes one. A source imports another
file of the folder by its relative path (`import {area} from "./shapes.giz";`), with no entry in the manifest. A pin
(the SHA-256 of a source) is optional: with pins, a build reads exactly the bytes that you reviewed.

:::status{of="packages"}
:::

## Complete a local package workflow

Create `app/vendor/geo`. The library is inside the consumer's dependency tree. Write these files; the `.giz`
snippets are files of this package layout, not independent programs:

`app/vendor/geo/shapes.giz`:

```ts
export function area(side: i64): i64 { return side * side; }
```

`app/vendor/geo/package.json`:

```json
{"name":"geo","version":"1.0.0","gizlang":{"modules":{"shapes":{"path":"shapes.giz"}}}}
```

`app/main.giz`:

```ts
import {area} from "geo/shapes";
function main(): void { console.log(string(area(3))); }
```

`app/package.json`:

```json
{"name":"app","version":"1.0.0","gizlang":{"entry":{"path":"main.giz"},"modules":{},"dependencies":{"geo":{"path":"vendor/geo"}}}}
```

From the folder containing `app`, pin the tree, validate it offline and run the consumer:

```sh
giz pin app
giz get --frozen app
giz app/package.json
```

The program prints `9`. Change `area(3)` to `area(4)`, run `giz pin app` again and verify `16`.
Pins detect edited bytes. Refresh them when you accept a source change.

Local source use needs no account. Registry publication needs credentials for the registry you choose.

## Declare the manifest

The `gizlang` section of `package.json` declares the package. The compiler reads the same contract.

```json
{
  "name": "geo",
  "version": "1.0.0",
  "gizlang": {
    "entry": { "path": "main.giz" },
    "modules": { "shapes": { "path": "shapes.giz" } }
  },
  "license": "MIT"
}
```

| Key | Meaning |
| --- | --- |
| `name`, `version` | The package identity. `giz publish` uses them. |
| `gizlang.version` | The toolchain release that runs the project; `giz` installs and runs it in the folder and below ([install](../quickstart.md#keep-the-toolchain-current)). `giz init` from a release writes it. |
| `gizlang.entry` | The executable entry source, with an optional `sha256` pin. Omit it for a module-only library. |
| `gizlang.modules` | Optional: the sources that other packages import by name (`"shapes"`), each with an optional pin. A relative import (`"./shapes.giz"`) needs no entry. |
| `gizlang.requires` | The lowest registry versions that the package needs, for example `{"geo": "1.0.0"}`. `giz get` writes it. |
| `gizlang.dependencies` | Package folders inside this package (`vendor/NAME`), each pinned by the sha256 of its `package.json`. `giz get` writes it. |
| `native` (on an entry or module) | The C libraries that the source can declare, for example `"native": ["m"]`. |

A package declares an entry or at least one public module. A module imports another module of its package by name
(`"shapes"`), or a module of a dependency as `"geo/shapes"`.

## Pin the sources

A source of your package needs no pin: the compiler reads it from your folder. A source that has a
sha256 pin must match it. When you change a pinned source, its pin becomes stale, and the package does
not compile:

```text
app/3:252: error E_PACKAGE_INTEGRITY: package manifest or pin problem
```

`giz pin DIR` refreshes the pins of `DIR/package.json`, and of the manifests in its dependency folders first. It prints
nothing and exits with status 0. Then `DIR/package.json` contains the pins:

```json
    "entry": {
      "path": "main.giz",
      "sha256": "d4f817e71aebdbbe930308588ec05fe6c5ad2cbcb4d2b47033d55681dc10a611"
    },
```

A package that you publish needs its pins, because it becomes a dependency of other packages, and every source of a
dependency is pinned.

## Choose a registry

The registry is `$GIZLANG_REGISTRY`. It is one of these:

- a local folder of `NAME/VERSION` packages;
- that folder served over HTTP or HTTPS.

When `GIZLANG_REGISTRY` is not set, the registry is `https://gizstack.com/packages`. A version
never changes after its publication.

The examples below use a local folder registry:

```sh
export GIZLANG_REGISTRY="$PWD/registry"
```

## Publish a package

`giz publish DIR` publishes the package in DIR under the `name` and `version` of its
manifest. Pin the package first (`giz pin DIR`).

```sh
giz publish geo
```

```text
geo@1.0.0
```

The optional second argument asserts the identity. A different identity fails:

```sh
giz publish geo geo@2.0.0
```

```text
gizlang: publish identity does not match package.json
```

A version that exists already fails:

```text
gizlang: geo@1.0.0 is published already or publication failed; a version never changes
```

The local registry now has `registry/geo/1.0.0/` with `package.json`, `main.giz` and
`shapes.giz`.

Publication to an HTTPS registry needs `GIZLANG_REGISTRY_TOKEN`, `GIZLANG_REGISTRY_ORG` and
`GIZLANG_REGISTRY_VISIBILITY=public` or `private`. Without them, the command stops with
"set GIZLANG_REGISTRY_TOKEN, GIZLANG_REGISTRY_ORG and GIZLANG_REGISTRY_VISIBILITY=public|private
to publish". Your [terminal token](https://gizstack.com/token) page prints the three settings after you sign in.

- A version is immutable. A yank hides it from new resolutions only.
- Public or private, source or compiled: you choose each one.
- You keep your code and choose its license. The [Gizlang license](https://gizstack.com/license) covers the
  toolchain, not your packages.

## Add a dependency

Make a package `app` that uses `geo`. `app/main.giz`:

```typescript gizlang error=E_MODULE
import {Point, distance} from "geo/shapes";
function main(): void {
    console.log(string(distance(Point(6.0, 8.0))));
}
```

`app/package.json`:

```json
{
  "name": "app",
  "private": true,
  "gizlang": {
    "entry": { "path": "main.giz", "sha256": "" },
    "modules": {}
  }
}
```

`giz get DIR NAME@VERSION` raises the requirement, puts the selected version in
`DIR/vendor/`, and refreshes the pins. It prints each selected package.

```sh
giz get app geo@1.0.0
giz app/package.json
```

```text
geo 1.0.0
10
```

The manifest now has `requires` and `dependencies`:

```json
    "requires": {
      "geo": "1.0.0"
    },
    "dependencies": {
      "geo": {
        "path": "vendor/geo",
        "sha256": "75009ea412cc175d868e6fd2280ea329ccf16084f5c063acd588a5d01d89fa4a"
      }
    }
```

- For each name, `get` selects the highest version that the requirement graph asks for
  (minimal version selection). The build changes only when a requirement changes.
- A new major version is a new name.
- Run `giz get DIR` again with no versions to restore the requirements and refresh the
  pins. This reads the registry. With the default registry, `get` stops with an error when the
  registry does not have a required package (for example
  `gizlang: package.json: registry returned HTTP 404`).

## Validate a package offline

`giz get --frozen DIR` validates the pinned package closure that is on disk. It does not
write files, select versions or use the network. Use it in CI and before a release.

```sh
giz get --frozen app
```

```text
geo 1.0.0
```

A missing or changed source fails:

```text
gizlang: vendor/geo/shapes.giz is missing or does not match its sha256
```

## Add an npm package

`giz get DIR npm:NAME@SPEC` runs `npm install --prefix DIR --save-exact --ignore-scripts` and records the package in
the npm `dependencies` of `DIR/package.json`. Installation scripts never run. [TypeScript and npm](javascript-python.md)
shows how a program uses it.

## Run a Playground project

The [Playground](https://gizstack.com/play) exports an ordinary project: `main.giz` and its pinned `package.json`.
Save both in one folder and run `giz package.json`.

## Next steps

- [Command line](command-line.md): run, test, build and deploy a package.
- [Language reference: imports](../reference/language.md): the exact import rules.
